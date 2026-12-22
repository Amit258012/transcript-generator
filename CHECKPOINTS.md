# Local transcription MVP
- [x] 1. Install dependencies and verify Apple Silicon runtime and FFmpeg
- [x] 2. Build local upload and in-memory transcription jobs
- [x] 3. Build audio review and inline editing
- [x] 4. Verify plain TXT, TXT with timings and SRT downloads after editing
- [x] 5. Run a real speech test and verify launcher
- [x] 6. Verify browser interaction end to end

Verified in headless Chrome with a 4.96-second synthesized English sample on Apple Silicon. Tiny generated two segments. Playback advanced, the first edit persisted through reload, and all three downloads contained the edit. The SRT split was 00:00:02,520.

## Follow-up testing
- [ ] Turbo model download and transcription
- [ ] Long recordings and multilingual audio
