import { synthesizeCached, latexToSpeech, ENGINE_VERSION } from '../engine/tts';
import { buildFormulaCues, detectFormulas } from '../utils/text-analysis/formulaDetector';
import type { Cue } from '../utils/syncEngine';
import { INITIAL_BOOKS } from '../utils/mockData';
import type { Book } from '../types/types';
import { SegmentType } from '../types';

export interface FormulaSpan {
  start: number;
  end: number;
  latex: string;
}

export interface ContentPage {
  index: number;
  text: string;
  formulas: FormulaSpan[];
}

export interface ContentChapter {
  id: string;
  title: string;
  published: boolean;
  pages: ContentPage[];
}

export interface ContentBook {
  id: string;
  title: string;
  authorId: string;
  language: string;
  chapters: ContentChapter[];
}

export interface CueMapRecord {
  bookId: string;
  chapterId: string;
  audioId: string;
  cues: Cue[];
}

export interface EnrolledVoiceProfile {
  id: string;
  educatorId: string;
  name?: string;
  status: 'training' | 'ready' | 'failed';
  sampleCount: number;
  createdAt: string;
  error?: string;
}

// Inline SVG diagram for the Kinematics synchronized chapter demo (zero broken external CDN links)
export const KINEMATICS_VISUAL_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520" width="800" height="520">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="100%" stop-color="#ecfeff"/>
    </linearGradient>
    <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f766e"/>
    </marker>
  </defs>
  <rect width="800" height="520" rx="20" fill="url(#bg)"/>
  <text x="48" y="56" font-family="Inter, system-ui, sans-serif" font-size="24" font-weight="700" fill="#0f172a">Uniform Acceleration: Velocity vs. Time</text>
  <text x="48" y="84" font-family="Inter, system-ui, sans-serif" font-size="15" fill="#475569">Visualizing v = u + at as linear velocity growth over time t</text>
  <g stroke="#cbd5e1" stroke-width="1" stroke-dasharray="4 4">
    <line x1="110" y1="140" x2="720" y2="140"/>
    <line x1="110" y1="220" x2="720" y2="220"/>
    <line x1="110" y1="300" x2="720" y2="300"/>
    <line x1="110" y1="380" x2="720" y2="380"/>
    <line x1="260" y1="120" x2="260" y2="430"/>
    <line x1="410" y1="120" x2="410" y2="430"/>
    <line x1="560" y1="120" x2="560" y2="430"/>
    <line x1="710" y1="120" x2="710" y2="430"/>
  </g>
  <line x1="110" y1="430" x2="735" y2="430" stroke="#334155" stroke-width="2.5" marker-end="url(#arrow)"/>
  <line x1="110" y1="430" x2="110" y2="115" stroke="#334155" stroke-width="2.5" marker-end="url(#arrow)"/>
  <polygon points="110,340 660,160 660,340" fill="#14b8a6" fill-opacity="0.16"/>
  <rect x="110" y="340" width="550" height="90" fill="#6366f1" fill-opacity="0.10"/>
  <line x1="110" y1="340" x2="660" y2="160" stroke="#0d9488" stroke-width="4" stroke-linecap="round"/>
  <line x1="110" y1="340" x2="660" y2="340" stroke="#6366f1" stroke-width="2" stroke-dasharray="6 4"/>
  <circle cx="110" cy="340" r="7" fill="#4f46e5"/>
  <circle cx="660" cy="160" r="7" fill="#0d9488"/>
  <text x="68" y="345" font-family="Inter, sans-serif" font-size="16" font-weight="700" fill="#4f46e5">u</text>
  <text x="68" y="165" font-family="Inter, sans-serif" font-size="16" font-weight="700" fill="#0d9488">v</text>
  <text x="720" y="458" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#334155">Time (t)</text>
  <text x="40" y="128" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#334155">Velocity</text>
  <text x="355" y="232" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#0f766e" transform="rotate(-18 355 232)">Slope = acceleration (a)</text>
  <text x="480" y="302" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#0f766e">Gain = a · t</text>
  <text x="345" y="392" font-family="Inter, sans-serif" font-size="14" font-weight="600" fill="#4338ca">Base velocity = u</text>
  <rect x="48" y="458" width="290" height="40" rx="8" fill="#ffffff" stroke="#cbd5e1"/>
  <text x="66" y="483" font-family="ui-monospace, monospace" font-size="16" font-weight="700" fill="#0f172a">v = u + at   (m/s)</text>
</svg>`);

export const DEMO_CHAPTER_TEXT =
  'Kinematics: $$v = u + at$$. Example steps: 1) Identify variables 2) Apply formula 3) Solve.';

export const DEMO_CHAPTER_CUES: Cue[] = [
  { type: 'formula', atMs: 1500, payload: 'v = u + a t', spoken: 'v equals u plus a t', formulaType: 'physics' },
  { type: 'visual', atMs: 2500, payload: KINEMATICS_VISUAL_DATA_URI },
  { type: 'step', atMs: 3500, payload: ['Identify variables', 'Apply formula', 'Solve'], intervalMs: 1500 },
];

const MATH_REGEX = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;

export function extractFormulas(text: string): FormulaSpan[] {
  return [...text.matchAll(MATH_REGEX)].map((m) => ({
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
    latex: (m[1] ?? m[2] ?? m[3] ?? '').trim(),
  }));
}

const CONTENT_STORAGE_KEY = 'qm_content_books_v1';
const CUE_STORAGE_KEY = 'qm_cue_maps_v1';
const VOICE_STORAGE_KEY = 'qm_voice_profiles_v1';

const DEFAULT_CONTENT_BOOKS: ContentBook[] = [
  {
    id: 'kinematics-101',
    title: 'Foundations of Kinematics',
    authorId: 'elena-vance',
    language: 'en',
    chapters: [
      {
        id: 'ch-1',
        title: 'Uniform Acceleration & Velocity',
        published: true,
        pages: [
          {
            index: 0,
            text: DEMO_CHAPTER_TEXT,
            formulas: extractFormulas(DEMO_CHAPTER_TEXT),
          },
        ],
      },
    ],
  },
];

const DEFAULT_CUE_MAPS: Record<string, CueMapRecord> = {
  'kinematics-101:ch-1': {
    bookId: 'kinematics-101',
    chapterId: 'ch-1',
    audioId: 'native-kinematics-ch1',
    cues: DEMO_CHAPTER_CUES,
  },
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function listContentBooks(): ContentBook[] {
  return readStorage<ContentBook[]>(CONTENT_STORAGE_KEY, DEFAULT_CONTENT_BOOKS);
}

export function createContentBook(input: { title: string; authorId: string; language?: string }): ContentBook {
  const books = listContentBooks();
  const book: ContentBook = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `book-${Date.now()}`,
    title: input.title.trim(),
    authorId: input.authorId.trim(),
    language: input.language || 'en',
    chapters: [],
  };
  writeStorage(CONTENT_STORAGE_KEY, [book, ...books]);
  return book;
}

export function getContentBook(id: string): ContentBook | null {
  return listContentBooks().find((b) => b.id === id) ?? null;
}

export function createContentChapter(bookId: string, title: string): ContentChapter | null {
  const books = listContentBooks();
  const book = books.find((b) => b.id === bookId);
  if (!book) return null;
  const chapter: ContentChapter = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ch-${Date.now()}`,
    title: title.trim(),
    published: false,
    pages: [],
  };
  book.chapters.push(chapter);
  writeStorage(CONTENT_STORAGE_KEY, books);
  return chapter;
}

export function getContentChapter(bookId: string, chapterId: string, preview = false): ContentChapter | null {
  const book = getContentBook(bookId);
  const chapter = book?.chapters.find((c) => c.id === chapterId) ?? null;
  if (!chapter) return null;
  if (!chapter.published && !preview) return null;
  return chapter;
}

export function addContentPage(bookId: string, chapterId: string, text: string): ContentPage | null {
  const books = listContentBooks();
  const book = books.find((b) => b.id === bookId);
  const chapter = book?.chapters.find((c) => c.id === chapterId);
  if (!chapter) return null;
  const page: ContentPage = {
    index: chapter.pages.length,
    text,
    formulas: extractFormulas(text),
  };
  chapter.pages.push(page);
  writeStorage(CONTENT_STORAGE_KEY, books);
  return page;
}

export function publishContentChapter(bookId: string, chapterId: string): { id: string; published: boolean } | { error: string; status: number } {
  const books = listContentBooks();
  const book = books.find((b) => b.id === bookId);
  const chapter = book?.chapters.find((c) => c.id === chapterId);
  if (!chapter) return { error: 'chapter not found', status: 404 };
  if (chapter.pages.length === 0) return { error: 'chapter has no pages', status: 409 };
  chapter.published = true;
  writeStorage(CONTENT_STORAGE_KEY, books);
  return { id: chapter.id, published: true };
}

export function saveCueMap(map: CueMapRecord): { ok: true; key: string; cueCount: number } {
  const store = readStorage<Record<string, CueMapRecord>>(CUE_STORAGE_KEY, DEFAULT_CUE_MAPS);
  const sorted: CueMapRecord = {
    ...map,
    cues: [...map.cues].sort((a, b) => a.atMs - b.atMs),
  };
  const key = `${map.bookId}:${map.chapterId}`;
  store[key] = sorted;
  writeStorage(CUE_STORAGE_KEY, store);
  return { ok: true, key, cueCount: sorted.cues.length };
}

export function getCueMap(bookId: string, chapterId: string): CueMapRecord | null {
  const store = readStorage<Record<string, CueMapRecord>>(CUE_STORAGE_KEY, DEFAULT_CUE_MAPS);
  return store[`${bookId}:${chapterId}`] ?? null;
}

export function listEnrolledVoices(): EnrolledVoiceProfile[] {
  return readStorage<EnrolledVoiceProfile[]>(VOICE_STORAGE_KEY, []);
}

export function enrollVoiceProfile(input: { educatorId: string; name?: string; sampleCount: number }): EnrolledVoiceProfile {
  const list = listEnrolledVoices();
  const profile: EnrolledVoiceProfile = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `voice-${Date.now()}`,
    educatorId: input.educatorId,
    name: input.name,
    status: 'training',
    sampleCount: input.sampleCount,
    createdAt: new Date().toISOString(),
  };
  writeStorage(VOICE_STORAGE_KEY, [profile, ...list]);
  // Simulate async training completion matching voice-clone-service timing
  window.setTimeout(() => {
    const current = listEnrolledVoices();
    const updated = current.map((v) => (v.id === profile.id ? { ...v, status: 'ready' as const } : v));
    writeStorage(VOICE_STORAGE_KEY, updated);
  }, 2500);
  return profile;
}

export function getEnrolledVoiceProfile(voiceId: string): EnrolledVoiceProfile | null {
  return listEnrolledVoices().find((v) => v.id === voiceId) ?? null;
}

export function deleteEnrolledVoiceProfile(voiceId: string): boolean {
  const list = listEnrolledVoices();
  const next = list.filter((v) => v.id !== voiceId);
  if (next.length === list.length) return false;
  writeStorage(VOICE_STORAGE_KEY, next);
  return true;
}

const VOICE_PROSODY_MAP: Record<string, { speedMul: number; pitchOffset: number }> = {
  'elena-stem': { speedMul: 1.0, pitchOffset: 2 },
  'marcus-clear': { speedMul: 0.96, pitchOffset: -1.5 },
  'aminata-tutor': { speedMul: 0.98, pitchOffset: 1.5 },
  'kweku-narrator': { speedMul: 1.02, pitchOffset: -1 },
};

export function synthesizeWithNativeEngine(params: {
  text: string;
  language?: string;
  voiceId?: string;
  speed?: number;
  pitch?: number;
  cues?: Cue[];
}) {
  const language = params.language || 'en';
  if (!language.toLowerCase().startsWith('en')) {
    throw new Error('The native engine currently supports English only');
  }

  const preset = params.voiceId ? VOICE_PROSODY_MAP[params.voiceId] : undefined;
  const speed = Math.min(1.5, Math.max(0.5, (params.speed ?? 1.0) * (preset?.speedMul ?? 1.0)));
  const pitch = Math.min(6, Math.max(-6, (params.pitch ?? 0) + (preset?.pitchOffset ?? 0)));

  const res = synthesizeCached(params.text, { speed, pitch });
  const formulas = detectFormulas(params.text);
  const autoCues = buildFormulaCues(params.text);
  const cues = params.cues && params.cues.length > 0 ? params.cues : autoCues;

  const segments = formulas.length > 0
    ? formulas.map((f) => ({
        type: f.type === 'chemistry' ? 'chemistry' : f.type === 'physics' ? 'physics' : 'formula',
        content: f.content,
        start: f.index,
        end: f.end,
        spoken: latexToSpeech(f.content),
      }))
    : [{ type: 'text', content: params.text }];

  return {
    id: res.id,
    engine: ENGINE_VERSION,
    audioUrl: res.audioUrl,
    durationMs: res.durationMs,
    cached: res.cached,
    complexity: Number((1.2 + formulas.length * 1.1).toFixed(1)),
    cues,
    segments,
  };
}

export function resolveCatalogChapterAndCues(
  bookId: string,
  chapterId: string,
  preview = false
): { chapter: ContentChapter; cues: Cue[] } | null {
  const existing = getContentChapter(bookId, chapterId, preview);
  if (existing) {
    return {
      chapter: existing,
      cues: getCueMap(bookId, chapterId)?.cues ?? [],
    };
  }

  let catalogBooks: Book[] = INITIAL_BOOKS;
  try {
    const raw = localStorage.getItem('qm_mock_books');
    if (raw) catalogBooks = JSON.parse(raw) as Book[];
  } catch {
    // fallback to INITIAL_BOOKS
  }

  const book = catalogBooks.find((b) => b.id === bookId);
  if (!book) return null;

  const targetChapter =
    book.chapters?.find((c) => c.id === chapterId) || book.chapters?.[0];

  const rawSegments = Array.isArray(book.content) && book.content.length > 0
    ? book.content
    : [{
        id: 'seg-fallback',
        text: `${book.title}. ${book.description || ''}`.trim(),
        type: SegmentType.TEXT,
      }];

  const pageText = rawSegments.map((s) => s.text).filter(Boolean).join('\n\n');
  const cues: Cue[] = [];

  if (targetChapter && Array.isArray((targetChapter as any).cues) && (targetChapter as any).cues.length > 0) {
    cues.push(...((targetChapter as any).cues as Cue[]));
  } else {
    let cursorMs = 800;
    const steps: string[] = [];
    for (const seg of rawSegments) {
      if (seg.type === SegmentType.FORMULA && seg.visualContent) {
        cues.push({
          type: 'formula',
          atMs: cursorMs,
          payload: seg.visualContent,
          spoken: latexToSpeech(seg.visualContent),
          formulaType: 'block',
        });
      } else if (seg.type === SegmentType.IMAGE && seg.visualContent) {
        cues.push({
          type: 'visual',
          atMs: cursorMs,
          payload: seg.visualContent,
        });
      } else if (seg.type === SegmentType.STEP) {
        steps.push(seg.visualContent || seg.text);
      }
      cursorMs += Math.max(1800, Math.min(4500, (seg.text?.length || 40) * 55));
    }
    if (steps.length > 0) {
      cues.push({
        type: 'step',
        atMs: 2500,
        payload: steps,
        intervalMs: 1500,
      });
    }
    if (!cues.some((c) => c.type === 'visual')) {
      cues.push({
        type: 'visual',
        atMs: 1800,
        payload: KINEMATICS_VISUAL_DATA_URI,
      });
    }
  }

  return {
    chapter: {
      id: targetChapter?.id || chapterId || 'ch-1',
      title: targetChapter?.title || book.title,
      published: true,
      pages: [
        {
          index: 0,
          text: pageText,
          formulas: extractFormulas(pageText),
        },
      ],
    },
    cues: cues.sort((a, b) => a.atMs - b.atMs),
  };
}

