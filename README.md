# Local Transcript

Transcribe audio, review it alongside a waveform, edit the text and download plain TXT, timestamped TXT or SRT subtitles.

## Choose your setup

| Platform | What you can run |
| --- | --- |
| macOS on Apple Silicon (M-series) | Full app with local transcription |
| Windows or Linux | [Frontend preview](#frontend-preview) on your computer or [full app through a Mac](#use-the-full-app-through-a-mac) |
| macOS on Intel | Same options as Windows and Linux |

**Native transcription currently requires an Apple Silicon Mac.** The backend calls MLX Whisper and the Python lockfile includes Apple’s Metal runtime. The repository has no Windows or Linux transcription backend. If you only want to use an existing Mac server, skip installation on the client and go to [remote access](#use-the-full-app-through-a-mac).

## 1. Get the project

Install [Git](https://git-scm.com/downloads) and [Node.js with npm](https://nodejs.org/en/download). The tested setup uses Node.js 26. For the full app, also install [Python 3.13](https://www.python.org/downloads/) on the Mac.

Open PowerShell on Windows or Terminal on macOS or Linux. If you already have the repository, open its folder and skip cloning.

**Windows, macOS and Linux**

```sh
git clone https://github.com/Amit258012/transcript-generator.git
cd transcript-generator
```

## 2. Build the frontend

Run these commands from the folder containing `package.json`. Repeat after pulling frontend changes.

**Windows, macOS and Linux**

```sh
npm ci
npm run build
```

This creates `dist/`, which the Python server serves directly. For a UI-only setup, continue to [frontend preview](#frontend-preview).

## 3. Install the transcription backend

**macOS on Apple Silicon**

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m pip check
```

The virtual environment keeps dependencies inside the project. The app uses the FFmpeg executable supplied by `imageio-ffmpeg`. No database or API key is required.

## 4. Start the full app

**macOS on Apple Silicon**

```sh
./start.command
```

After setup, you can also double-click **start.command** in Finder. Keep Terminal open and visit [http://127.0.0.1:8765](http://127.0.0.1:8765) if the browser does not open automatically. On subsequent runs, only this step is needed.

### Transcribe and export

1. Drop an audio file onto the page or choose **Browse files**.
2. Choose **Tiny** for a quick first test or **Turbo** for a larger model. Click **Transcribe audio**.
3. Keep the computer online for the first download of each model. Once cached, the model can be used offline. The default model cache is under `~/.cache/huggingface/`.
4. Click a timestamp to play that segment. Edit the text and wait for **In memory**.
5. Download your work before stopping the server with **Ctrl+C**.

| Download | Contents |
| --- | --- |
| TXT | Edited transcript without timestamps |
| TXT with timings | Each segment with its start and end times, such as `[00:00:00.000 - 00:00:02.520] Welcome.` |
| SRT | Numbered subtitle cues with start and end times |

Edits preserve the original timestamps. Empty segments are omitted. Transcripts stay in server memory until shutdown. Temporary audio files are removed during normal shutdown. Closing a browser tab does not stop the server.

## Frontend preview

After step 2, run the preview from the project folder. This lets you inspect the upload screen. It does not provide the transcription API, editor jobs or downloads.

**Windows, macOS and Linux**

```sh
npx vite preview --host 127.0.0.1 --port 4173
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) or the address printed in the terminal. Press **Ctrl+C** to stop.

## Use the full app through a Mac

Run steps 1–4 on an Apple Silicon Mac you control. The client needs an SSH client and an account with SSH access to that Mac. Audio travels through the SSH tunnel to the Mac, where transcription and temporary storage happen. Use this option only if you want the audio processed on that Mac.

**Windows, macOS and Linux** — on the client, replace `username` and `mac-hostname` with the Mac account and address.

```sh
ssh -N -L 127.0.0.1:8766:127.0.0.1:8765 username@mac-hostname
```

Keep the SSH session open and visit [http://127.0.0.1:8766](http://127.0.0.1:8766) on the client. Press **Ctrl+C** to close the tunnel. Stop the server separately on the Mac. The app has no login, so keep the server bound to the loopback address.

## Troubleshooting

- **Missing dist directory** — run step 2 from the project root before launching the backend.
- **Python command missing** — install Python 3.13 and reopen Terminal. If `python3 --version` reports 3.13, you can use `python3` in place of `python3.13`.
- **Model loading or transcription fails** — check the server terminal, internet access for the first download and available disk space. Try Tiny first.
- **Port 8765 in use** — close the earlier server or choose another port.

**macOS on Apple Silicon** — alternate port

```sh
PORT=8767 ./start.command
```

## Optional end-to-end test

Install Google Chrome and complete steps 1–3. Open two terminals in the project folder.

**macOS on Apple Silicon** — terminal 1

```sh
PORT=18765 NO_BROWSER=1 ./start.command
```

**macOS on Apple Silicon** — terminal 2

```sh
say -o /tmp/transcript-example.aiff "Welcome to the local transcription test. Today we are recording a short audio sample."
node smoke.mjs /tmp/transcript-example.aiff
```

The test uses Tiny and checks playback, editing, reloading and all three downloads. Stop the test server with **Ctrl+C** in terminal 1.

## Batch transcription

Select or drop multiple recordings together. Remove any unwanted files before starting, choose one model for the batch, and click **Transcribe**. Keep the page open during upload. The queue opens when the server accepts the files.

- Audio is prepared in order. One recording transcribes at a time to limit GPU memory use.
- Each bar tracks transcription of that recording. Whisper reports audio frames in windows, so progress advances in steps. Short clips may jump straight to 100%.
- **Estimating…** means the model is loading or there is too little timing data. Remaining times use measured speed and include earlier jobs. Silence, model changes and first-run setup can make estimates less accurate.
- Open any ready transcript while others run. Use **Back to queue** to switch recordings. One unreadable file does not cancel the rest.
- Reload the queue URL to check progress while the same server is running. Export each transcript before shutdown. A single successful file opens directly in the editor.

### Batch tests

With the test server running on port 18765 as above, run the following from the project folder. The browser tests generate speech using macOS and may download the selected model.

**macOS on Apple Silicon**

```sh
.venv/bin/python -m unittest test_progress test_batch
node batch-smoke.mjs tiny
node batch-smoke.mjs turbo
```

## Name your downloads

Choose TXT, SRT or TXT with timings. Edit the suggested file name and press Enter or click **Download**. The app adds the file extension. Timed text defaults to a `-timed` suffix. Press Escape or click **Cancel** to go back. Each recording remembers your last confirmed name in this browser tab.

In desktop Chrome, click **Choose location…** to select a folder and confirm the filename. Cancelling returns you to the filename dialog. Browsers without file picker support use their normal download settings.

## Local MCP server

On an Apple Silicon Mac, install the Python dependencies from requirements.lock as in step 3. The MCP server runs over stdio without Node.js, a browser or a listening port. Run registration from the project root.

**Codex**

```sh
codex mcp add local-transcript -- "$PWD/.venv/bin/python" "$PWD/transcript_mcp.py"
```

**Claude Desktop**

In Settings → Developer → Edit Config, merge this entry into the existing mcpServers object. Replace both example paths with absolute paths. Quit and reopen Claude Desktop.

```json
{
  "mcpServers": {
    "local-transcript": {
      "command": "/absolute/path/to/transcript-generator/.venv/bin/python",
      "args": ["/absolute/path/to/transcript-generator/transcript_mcp.py"]
    }
  }
}
```

Keep the project and virtual environment at the configured paths. Each client launches its own server with a separate in-memory queue. Jobs expire when the process exits. The server uses the project's mcp-files directory by default. Set TRANSCRIPT_FOLDER in the server environment to choose another dedicated directory.

1. Copy recordings into mcp-files. Use trusted audio files. Symlinks and subdirectories are excluded.
2. Ask the client to call list_audio, then transcribe_audio with filenames and model tiny or turbo.
3. Use batch_status with the batch ID to find ready job IDs. Use read_transcript to return timestamped segments in pages of up to 100.
4. Use export_transcript with a job ID, base filename and format txt, timed or srt. Existing outputs are never overwritten.

For example, ask “Transcribe interview.mp3 with Tiny and save the subtitles as Interview.srt without returning the transcript text.”

Audio processing is local. First use downloads the model. Tool results, including filenames and any text you request, can be sent to the AI provider. Keep sensitive files outside the shared folder. Run `.venv/bin/python mcp_smoke.py` to test with synthesized speech in a temporary folder.
