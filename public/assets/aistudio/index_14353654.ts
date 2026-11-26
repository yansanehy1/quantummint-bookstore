import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { z } from 'zod';
import { synthesize, ENGINE_VERSION } from './engine';
import { AudioCache, cacheKey } from './cache';

const PORT = Number(process.env.PORT ?? 7001);
const STORAGE_DIR = process.env.TTS_STORAGE_DIR ?? path.resolve('media/tts');

const cache = new AudioCache(STORAGE_DIR);
await cache.init();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use('/media', express.static(STORAGE_DIR, { maxAge: '7d', immutable: true, dotfiles: 'ignore' }));
app.get('/health', (_req, res) => res.json({ ok: true, engine: ENGINE_VERSION }));

const CueSchema = z
  .object({
    type: z.enum(['visual', 'formula', 'step']),
    atMs: z.number().nonnegative(),
    payload: z.any(),
  })
  .passthrough();

const TTSRequest = z.object({
  text: z.string().trim().min(1).max(20_000),
  language: z.string().default('en'),
  voiceId: z.string().uuid().optional(),
  speed: z.number().min(0.5).max(1.5).default(1.0),
  pitch: z.number().min(-6).max(6).default(0),
  cues: z.array(CueSchema).max(1000).default([]), // echoed back for the frontend
});

app.post('/tts/synthesize', async (req, res, next) => {
  try {
    const parsed = TTSRequest.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const { text, language, voiceId, speed, pitch, cues } = parsed.data;

    if (!language.toLowerCase().startsWith('en')) {
      return res.status(422).json({ error: 'the native engine currently supports English only' });
    }
    if (voiceId) {
      return res.status(501).json({
        error: 'voice cloning needs a trained speaker model, which the native engine does not have yet',
      });
    }

    const key = cacheKey({ engine: ENGINE_VERSION, text, speed, pitch });
    let entry = await cache.get(key);
    const cached = entry !== null;
    if (!entry) {
      const result = synthesize(text, { speed, pitch });
      if (result.durationMs === 0) {
        return res.status(400).json({ error: 'nothing speakable in this text' });
      }
      entry = await cache.put(key, result.wav, result.durationMs);
    }

    res.json({
      id: key,
      audioUrl: `/api/tts/media/${entry.file}`,
      durationMs: entry.durationMs,
      cached,
      cues,
    });
  } catch (err) {
    next(err);
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('tts error:', err);
  res.status(500).json({ error: 'speech synthesis failed' });
});

app.listen(PORT, () => {
  console.log(`TTS service on :${PORT} (engine: ${ENGINE_VERSION}, storage: ${STORAGE_DIR})`);
});
