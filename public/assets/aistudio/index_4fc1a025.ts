import express from 'express';
import cors from 'cors';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT ?? 7003);

type Formula = { start: number; end: number; latex: string };
type Page = { index: number; text: string; formulas: Formula[] };
type Chapter = { id: string; title: string; published: boolean; pages: Page[] };
type Book = { id: string; title: string; authorId: string; language: string; chapters: Chapter[] };

// In-memory for now. Replace with MongoDB collections (see docs/architecture.md).
const books = new Map<string, Book>();

// One regex for all three delimiter styles, so spans never overlap.
const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;

export function extractFormulas(text: string): Formula[] {
  return [...text.matchAll(MATH)].map((m) => ({
    start: m.index!,
    end: m.index! + m[0].length,
    latex: (m[1] ?? m[2] ?? m[3] ?? '').trim(),
  }));
}

const CreateBook = z.object({
  title: z.string().trim().min(1).max(200),
  authorId: z.string().min(1).max(100),
  language: z.string().default('en'),
});
const CreateChapter = z.object({ title: z.string().trim().min(1).max(200) });
const CreatePage = z.object({ text: z.string().min(1).max(50_000) });

function findChapter(bookId: string, chapterId: string) {
  const book = books.get(bookId);
  const chapter = book?.chapters.find((c) => c.id === chapterId);
  return { book, chapter };
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.post('/content/book', (req, res) => {
  const parsed = CreateBook.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const book: Book = { id: randomUUID(), ...parsed.data, chapters: [] };
  books.set(book.id, book);
  res.status(201).json(book);
});

app.get('/content/book/:id', (req, res) => {
  const book = books.get(req.params.id);
  if (!book) return res.status(404).json({ error: 'book not found' });
  res.json(book);
});

app.post('/content/book/:id/chapter', (req, res) => {
  const book = books.get(req.params.id);
  if (!book) return res.status(404).json({ error: 'book not found' });
  const parsed = CreateChapter.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const chapter: Chapter = { id: randomUUID(), title: parsed.data.title, published: false, pages: [] };
  book.chapters.push(chapter);
  res.status(201).json(chapter);
});

// Learners see only published chapters. Educators preview with ?preview=true.
// TODO: replace the preview flag with real auth from auth-service.
app.get('/content/book/:id/chapter/:cid', (req, res) => {
  const { chapter } = findChapter(req.params.id, req.params.cid);
  if (!chapter) return res.status(404).json({ error: 'chapter not found' });
  if (!chapter.published && req.query.preview !== 'true') {
    return res.status(404).json({ error: 'chapter not found' });
  }
  res.json(chapter);
});

app.post('/content/book/:id/chapter/:cid/page', (req, res) => {
  const { chapter } = findChapter(req.params.id, req.params.cid);
  if (!chapter) return res.status(404).json({ error: 'chapter not found' });
  const parsed = CreatePage.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const page: Page = {
    index: chapter.pages.length,
    text: parsed.data.text,
    formulas: extractFormulas(parsed.data.text),
  };
  chapter.pages.push(page);
  res.status(201).json(page);
});

app.post('/content/book/:id/chapter/:cid/publish', (req, res) => {
  const { chapter } = findChapter(req.params.id, req.params.cid);
  if (!chapter) return res.status(404).json({ error: 'chapter not found' });
  if (chapter.pages.length === 0) return res.status(409).json({ error: 'chapter has no pages' });
  chapter.published = true;
  res.json({ id: chapter.id, published: true });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('content error:', err);
  res.status(500).json({ error: 'internal error' });
});

app.listen(PORT, () => console.log(`Content service on :${PORT}`));
