# QuantumMint architecture

## Services

| Service | Port | Responsibility |
|---|---|---|
| tts-service | 7001 | Native formant speech engine (no third-party services), content-addressed audio cache |
| voice-clone-service | 7002 | Educator voice enrollment, training status, withdrawal (sample deletion) |
| content-service | 7003 | Books, chapters, pages; formula span extraction; publish gate |
| media-sync-service | 7004 | Cue maps: visuals, formulas and steps tied to millisecond timestamps |
| frontend | 5173 | Learner player: audio, sync engine, formula, visual and step panes |

Nginx on port 80 routes `/api/<service>/` to each service, with the prefix removed.

## TTS pipeline (native engine, no third-party services)

Everything lives in `services/tts-service/src/engine/`:

1. **Normalize** (`normalize.ts`): math spans become spoken formulas (via `src/latex.ts`),
   numbers and symbols become words, abbreviations expand, and the text splits into clauses at punctuation.
2. **Grapheme-to-phoneme** (`g2p.ts`, `lexicon.ts`): a pronunciation lexicon, then spelling rules.
3. **Prosody** (`prosody.ts`): phoneme durations, word gaps, phrase-final lengthening, punctuation pauses,
   declination, and question rises.
4. **Synthesis** (`renderer.ts`, `phonemes.ts`): a glottal pulse train and noise, shaped by formant resonators.
   Sounds crossfade over about 40 ms. Output is deterministic (seeded noise).
5. **Cache** (`cache.ts`): files are keyed by a hash of text, speed, pitch and `ENGINE_VERSION`.
   Identical requests return the stored WAV (`cached: true`).

The engine is intelligible but robotic. A neural acoustic model can replace stages 4 and 5 later.
Cue times are not derived from the audio. The educator sets them in the cue map after listening.

## Playback sync

`SyncEngine` runs a `requestAnimationFrame` loop while the audio plays and fires cues as
playback crosses them. On seek, it recomputes the latest visual, formula and step for the
new position, so the screen never shows stale state. `timeupdate` (about 4 Hz) drives step reveal.

## Known gaps before production

- **Voice quality:** the formant engine sounds robotic. Natural speech needs a neural model trained on
  recorded speech (dataset and GPU). Voice cloning needs a speaker-encoder model; until then the TTS
  service returns 501 for `voiceId`, and `trainVoice()` in voice-clone-service is a timer stub.
- **Persistence:** content is in memory. Voices, cue maps and audio metadata are in JSON files.
  Move them to MongoDB (content, sync) and an assets collection, per the original plan.
- **Auth:** `educatorId` is trusted from the request body, and `?preview=true` is unauthenticated.
  Build auth-service (JWT, educator and learner roles) and gate publish and voice routes on it.
- **Storage:** audio is served from the local disk volume. Move it to S3/MinIO and a CDN.
- **Long text:** TTS accepts up to 20,000 characters per request. Split chapters into page-sized
  requests and stitch the cue timeline (synthesis is CPU-bound; move it to a worker thread under load).
- **Not built yet:** auth-service, analytics-service (cue-fired and step-complete events), and the
  educator cue-map editor.
