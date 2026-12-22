# Local Transcript

Local AI transcription with TXT, timed TXT and SRT exports.

Double-click **start.command** on this Mac. Keep Terminal open while working. Press Control-C there to stop the server. The app listens on http://127.0.0.1:8765.

Choose audio and click Transcribe audio. Tiny is the default. Turbo downloads a larger model the first time you select it. Language detection is automatic. Click a timestamp to play from there, edit the text, then wait for In memory before closing or exporting. Empty segments are omitted from downloads. Edits preserve segment timing.

Download your work before stopping the server. Transcripts and edits stay in memory until shutdown. Temporary audio files are removed during normal shutdown. Models are cached under ~/.cache/huggingface. The app has no login. Use it on a trusted Mac.

## Rebuild on Apple Silicon
Test environment uses Python 3.13 and Node 26.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.lock
npm ci
npm run build
./start.command
```

For a Chrome smoke test run the following in separate terminals from this folder.

```sh
PORT=18765 NO_BROWSER=1 ./start.command
```

```sh
say -o /tmp/transcript-example.aiff "Welcome to the local transcription test. Today we are recording a short audio sample."
node smoke.mjs /tmp/transcript-example.aiff
```

Choose **TXT with timings** in the editor to download transcript-timed.txt with start and end times for each segment.
