# Local transcription MVP
- [x] 1. Install dependencies and verify Apple Silicon runtime and FFmpeg
- [x] 2. Build local upload and in-memory transcription jobs
- [x] 3. Build audio review and inline editing
- [x] 4. Verify plain TXT, TXT with timings and SRT downloads after editing
- [x] 5. Run a real speech test and verify launcher
- [x] 6. Verify browser interaction end to end

Verified in headless Chrome with a 4.96-second synthesized English sample on Apple Silicon. Tiny generated two segments. Playback advanced, the first edit persisted through reload, and all three downloads contained the edit. The SRT split was 00:00:02,520.

## Follow-up testing
- [x] Turbo model download and transcription
- [ ] Long recordings and multilingual audio

## Batch processing
- [x] Multi-file selection, drop and sequential processing
- [x] Per-file progress and queue-aware estimates
- [x] Failure isolation, reload, edits and exports
- [x] Browser and backend regression tests

Nine unit tests passed. Chrome verified both Tiny and Turbo on duplicate names, a 378-second synthesized English recording, invalid audio, queue reload, in-progress estimates, editing during processing, independent exports and all-invalid batches. The separate single-file smoke test passed with Tiny. Multilingual accuracy remains unverified.

## Appearance
- [x] System default, persistent theme toggle and light/dark browser tests across upload, queue and editor

## Download names
- [x] Suggest the audio name, validate edits, append the export extension and remember names per recording in the current tab
- [x] Verify cancellation, keyboard controls, duplicate batch names and all three downloads in Chrome

- [x] Choose a save location for all three exports. Tested simulated picker writes, cancellation and browser download fallback.

## Local MCP
- [x] Verify stdio discovery, batch processing, status, reading and all export formats
- [x] Test directory boundaries and overwrite protection
- [x] Verify local Codex and Claude Desktop configuration entries
- [ ] Confirm tool calls inside both clients after restart
