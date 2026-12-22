from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
from threading import Lock
import shutil, subprocess, uuid, wave
from time import monotonic
from progress import summaries, transcribe_with_progress
from fastapi import FastAPI, UploadFile, HTTPException, Request
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel
import imageio_ffmpeg

workspace = TemporaryDirectory(prefix="transcript-")
root = Path(workspace.name)
jobs = {}
edit_lock = Lock()
pool = ThreadPoolExecutor(1)
preparation = ThreadPoolExecutor(1)
rates = {}
app = FastAPI()
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost","127.0.0.1"])
models = {"tiny":"mlx-community/whisper-tiny-mlx",
          "turbo":"mlx-community/whisper-large-v3-turbo"}


@app.middleware("http")
async def local(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        return PlainTextResponse("Forbidden", 403)
    return await call_next(request)


def prepare(key, model):
    src = root/key
    wav = root/(key+".wav")
    try:
        jobs[key]["status"] = "Preparing audio"
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v","error","-nostdin",
                        "-protocol_whitelist","file",
                        "-i",str(src),"-vn","-ar","16000","-ac","1",str(wav)], check=True)
        with wave.open(str(wav)) as audio:
            duration = audio.getnframes() / audio.getframerate()
        if not duration:
            raise ValueError("Empty audio")
        jobs[key].update(status="Queued", duration=duration)
        pool.submit(process, key, model)
    except Exception:
        wav.unlink(missing_ok=True)
        jobs[key].update(status="Failed", error="Could not read audio. Try another file.")
    finally:
        src.unlink(missing_ok=True)


def process(key, model):
    wav = root/(key+".wav")
    item = jobs[key]
    try:
        item["status"] = "Loading model"
        from huggingface_hub import snapshot_download
        try:
            path = snapshot_download(models[model], local_files_only=True)
            if not any(Path(path).glob("weights.*")):
                raise FileNotFoundError()
        except FileNotFoundError:
            path = snapshot_download(models[model])
        import mlx_whisper, numpy as np, wave
        with wave.open(str(wav)) as audio:
            samples = np.frombuffer(audio.readframes(audio.getnframes()), dtype="<i2").astype(np.float32)/32768
        started = monotonic()
        item.update(status="Transcribing", started=started)
        result = transcribe_with_progress(
            mlx_whisper.transcribe, samples, path,
            lambda fraction: item.update(fraction=fraction))
        rates[model] = (monotonic() - started) / item["duration"]
        segments = [dict(start=s["start"],end=s["end"],text=s["text"].strip())
                    for s in result["segments"]]
        jobs[key].update(segments=segments, status="Ready")
    except Exception:
        import traceback
        traceback.print_exc()
        item.update(status="Failed", error="Transcription failed. Check model access and retry.")
        wav.unlink(missing_ok=True)


def enqueue(file, model, batch):
    key = uuid.uuid4().hex
    item = dict(id=key, name=file.filename, status="Preparing audio",
                segments=[], revision=0, model=model, batch=batch)
    try:
        with (root/key).open("wb") as output:
            shutil.copyfileobj(file.file,output)
    except OSError:
        (root/key).unlink(missing_ok=True)
        item.update(status="Failed", error="Upload failed. Check available storage.")
    with edit_lock:
        jobs[key] = item
        if item["status"] != "Failed":
            preparation.submit(prepare, key, model)
    return key


@app.post("/api/jobs")
def upload(file: UploadFile, model: str="turbo"):
    if model not in models:
        raise HTTPException(400)
    return enqueue(file, model, uuid.uuid4().hex)


@app.post("/api/batches")
def create_batch(files: list[UploadFile], model: str="tiny"):
    if model not in models:
        raise HTTPException(400)
    batch = uuid.uuid4().hex
    for file in files:
        enqueue(file, model, batch)
    return batch


@app.get("/api/batches/{batch}")
def batch_status(batch: str):
    with edit_lock:
        queue = [item.copy() for item in jobs.values()
                 if item["batch"] == batch or item["status"] not in ("Ready","Failed")]
    result = [row for row in summaries(queue, rates.copy(), monotonic())
              if jobs[row["id"]]["batch"] == batch]
    if not result:
        raise HTTPException(404)
    return result


@app.get("/api/jobs/{key}")
def job(key: str):
    if key not in jobs:
        raise HTTPException(404)
    return jobs[key]


@app.get("/api/jobs/{key}/audio")
def playback(key: str):
    if job(key)["status"] != "Ready":
        raise HTTPException(409)
    return FileResponse(root/(key+".wav"),media_type="audio/wav")


class Changes(BaseModel):
    revision: int
    texts: list[str]


@app.put("/api/jobs/{key}")
def update(key: str, changes: Changes):
    with edit_lock:
        current = job(key)
        segments = current["segments"]
        if (current["status"] != "Ready" or len(segments) != len(changes.texts)
                or changes.revision != current["revision"]):
            raise HTTPException(409)
        edited = [dict(segment, text=value) for segment, value in zip(segments, changes.texts)]
        jobs[key] = dict(current, segments=edited, revision=changes.revision+1)
        return changes.revision+1


def stamp(seconds):
    minutes,ms = divmod(round(seconds*1000),60000)
    return f"{minutes//60:02}:{minutes%60:02}:{ms//1000:02},{ms%1000:03}"


@app.get("/api/jobs/{key}/export/{fmt}")
def export(key: str, fmt: str):
    rows = [s for s in job(key)["segments"] if s["text"].strip()]
    if fmt=="txt":
        body = "\n".join(s["text"] for s in rows)
    elif fmt=="srt":
        body = "\n\n".join(f"{i}\n{stamp(s['start'])} --> {stamp(s['end'])}\n"+
                           " ".join(s["text"].split()) for i,s in enumerate(rows,1))
    else:
        raise HTTPException(404)
    return PlainTextResponse(body+"\n",headers={"Content-Disposition":f"attachment; filename=transcript.{fmt}"})


app.mount("/", StaticFiles(directory=Path(__file__).parent/"dist",html=True,check_dir=False))
