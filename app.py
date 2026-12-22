from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
from threading import Lock
import shutil, subprocess, uuid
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


def process(key, model):
    src = root/key
    wav = root/(key+".wav")
    try:
        jobs[key]["status"] = "Preparing audio"
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v","error","-nostdin",
                        "-protocol_whitelist","file",
                        "-i",str(src),"-vn","-ar","16000","-ac","1",str(wav)], check=True)
        src.unlink()
        jobs[key]["status"] = "Loading model"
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
        jobs[key]["status"] = "Transcribing"
        result = mlx_whisper.transcribe(samples, path_or_hf_repo=path, verbose=None)
        segments = [dict(start=s["start"],end=s["end"],text=s["text"].strip())
                    for s in result["segments"]]
        jobs[key].update(segments=segments, status="Ready")
    except Exception:
        import traceback
        traceback.print_exc()
        jobs[key]["status"] = "Failed"
    finally:
        src.unlink(missing_ok=True)


@app.post("/api/jobs")
def upload(file: UploadFile, model: str="turbo"):
    if model not in models:
        raise HTTPException(400)
    key = uuid.uuid4().hex
    with (root/key).open("wb") as output:
        shutil.copyfileobj(file.file,output)
    jobs[key] = dict(id=key, name=file.filename, status="Queued", segments=[], revision=0)
    pool.submit(process,key,model)
    return key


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


app.mount("/", StaticFiles(directory="dist",html=True))
