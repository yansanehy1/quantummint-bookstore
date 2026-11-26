import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const PORT = Number(process.env.PORT ?? 7002);
const DATA_DIR = process.env.VOICE_DATA_DIR ?? path.resolve('uploads');
const REGISTRY = path.join(DATA_DIR, 'voices.json');
const TRAINING_MS = Number(process.env.VOICE_TRAINING_MS ?? 5000);

type Status = 'training' | 'ready' | 'failed';
type VoiceProfile = {
  id: string;
  educatorId: string;
  status: Status;
  samples: string[];
  createdAt: string;
  error?: string;
};

const voices = new Map<string, VoiceProfile>();

async function loadRegistry(): Promise<void> {
  try {
    const list = JSON.parse(await readFile(REGISTRY, 'utf8')) as VoiceProfile[];
    for (const v of list) {
      // A job still "training" at startup was interrupted by a restart.
      if (v.status === 'training') {
        v.status = 'failed';
        v.error = 'interrupted by service restart';
      }
      voices.set(v.id, v);
    }
  } catch {
    // First run: no registry yet.
  }
}

async function saveRegistry(): Promise<void> {
  await writeFile(REGISTRY, JSON.stringify([...voices.values()], null, 2));
}

// Stand-in for a real cloning job. Replace with a queue worker that calls a
// cloning vendor and stores the returned provider voice id on the profile.
async function trainVoice(samples: string[]): Promise<void> {
  if (samples.length === 0) throw new Error('no samples');
  await new Promise((resolve) => setTimeout(resolve, TRAINING_MS));
}

async function runTraining(id: string): Promise<void> {
  const v = voices.get(id);
  if (!v) return;
  try {
    await trainVoice(v.samples);
    v.status = 'ready';
  } catch (err) {
    v.status = 'failed';
    v.error = (err as Error).message;
  }
  await saveRegistry();
}

function publicView(v: VoiceProfile) {
  return { id: v.id, educatorId: v.educatorId, status: v.status, createdAt: v.createdAt, error: v.error };
}

const upload = multer({
  dest: DATA_DIR,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith('audio/')),
});

const EnrollBody = z.object({ educatorId: z.string().trim().min(1).max(100) });

const app = express();
app.use(cors());

app.post('/voice/enroll', upload.array('samples', 5), async (req, res, next) => {
  const files = (req.files ?? []) as Express.Multer.File[];
  try {
    const body = EnrollBody.safeParse(req.body);
    if (!body.success) {
      await Promise.all(files.map((f) => rm(f.path, { force: true })));
      return res.status(400).json({ error: 'educatorId required' });
    }
    if (files.length === 0) {
      return res.status(400).json({ error: 'at least one audio sample is required' });
    }

    const profile: VoiceProfile = {
      id: randomUUID(),
      educatorId: body.data.educatorId,
      status: 'training',
      samples: files.map((f) => f.path),
      createdAt: new Date().toISOString(),
    };
    voices.set(profile.id, profile);
    await saveRegistry();
    runTraining(profile.id).catch((err) => console.error('training failed:', err));

    res.status(202).json({ voiceId: profile.id, status: profile.status });
  } catch (err) {
    next(err);
  }
});

app.get('/voice/:voiceId', (req, res) => {
  const v = voices.get(req.params.voiceId);
  if (!v) return res.status(404).json({ error: 'not found' });
  res.json(publicView(v));
});

// Erases the profile and its raw samples (educators can withdraw their voice).
app.delete('/voice/:voiceId', async (req, res, next) => {
  try {
    const v = voices.get(req.params.voiceId);
    if (!v) return res.status(404).json({ error: 'not found' });
    await Promise.all(v.samples.map((p) => rm(p, { force: true })));
    voices.delete(v.id);
    await saveRegistry();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.message });
  console.error('voice error:', err);
  res.status(500).json({ error: 'internal error' });
});

await mkdir(DATA_DIR, { recursive: true });
await loadRegistry();
app.listen(PORT, () => console.log(`Voice clone service on :${PORT}`));
