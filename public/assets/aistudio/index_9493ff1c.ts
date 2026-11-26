import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';

const PORT = Number(process.env.PORT ?? 7004);
const STORE_FILE = process.env.SYNC_STORE ?? path.resolve('data/cue-maps.json');

const Id = z.string().regex(/^[\w-]{1,64}$/, 'letters, digits, _ and - only');
const Ms = z.number().int().nonnegative();

const VisualCue = z.object({
  type: z.literal('visual'),
  atMs: Ms,
  payload: z
    .string()
    .refine((s) => /^(https?:\/\/|\/)/.test(s), 'visual payload must be an http(s) URL or absolute path'),
});
const FormulaCue = z.object({
  type: z.literal('formula'),
  atMs: Ms,
  payload: z.string().min(1).max(2000), // LaTeX source
});
const StepCue = z.object({
  type: z.literal('step'),
  atMs: Ms,
  payload: z.array(z.string().min(1).max(500)).min(1).max(50),
  intervalMs: z.number().int().min(300).max(60_000).default(1500), // reveal spacing
});

const Cue = z.discriminatedUnion('type', [VisualCue, FormulaCue, StepCue]);

const CueMap = z.object({
  bookId: Id,
  chapterId: Id,
  audioId: z.string().min(1).max(64),
  cues: z.array(Cue).max(1000),
});
type CueMap = z.infer<typeof CueMap>;

const store = new Map<string, CueMap>();

async function load(): Promise<void> {
  try {
    const entries = JSON.parse(await readFile(STORE_FILE, 'utf8')) as [string, CueMap][];
    for (const [k, v] of entries) store.set(k, v);
  } catch {
    // First run.
  }
}

async function save(): Promise<void> {
  await mkdir(path.dirname(STORE_FILE), { recursive: true });
  await writeFile(STORE_FILE, JSON.stringify([...store.entries()], null, 2));
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.post('/sync/cues', async (req, res, next) => {
  try {
    const parsed = CueMap.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const map = parsed.data;
    // Playback relies on time order, so the stored map is always sorted.
    map.cues.sort((a, b) => a.atMs - b.atMs);
    const key = `${map.bookId}:${map.chapterId}`;
    store.set(key, map);
    await save();
    res.json({ ok: true, key, cueCount: map.cues.length });
  } catch (err) {
    next(err);
  }
});

app.get('/sync/cues/:bookId/:chapterId', (req, res) => {
  const ids = z.object({ bookId: Id, chapterId: Id }).safeParse(req.params);
  if (!ids.success) return res.status(400).json({ error: 'invalid id' });
  const map = store.get(`${ids.data.bookId}:${ids.data.chapterId}`);
  if (!map) return res.status(404).json({ error: 'not found' });
  res.json(map);
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('sync error:', err);
  res.status(500).json({ error: 'internal error' });
});

await load();
app.listen(PORT, () => console.log(`Media sync service on :${PORT}`));
