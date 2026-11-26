import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChapterPlayer } from './player/ChapterPlayer';
import type { Cue } from './sync/SyncEngine';

type Chapter = { id: string; title: string; pages: { text: string }[] };
type CueMap = { cues: Cue[] };

// Demo content, used when the URL has no ?book=...&chapter=... parameters.
// The image URL is a placeholder; point it at a real asset to see the visual.
const DEMO_TEXT =
  'Kinematics: $$v = u + at$$. Example steps: 1) Identify variables 2) Apply formula 3) Solve.';
const DEMO_CUES: Cue[] = [
  { type: 'formula', atMs: 1500, payload: 'v = u + a t' },
  { type: 'visual', atMs: 2500, payload: 'https://cdn.example.com/images/kinematics.png' },
  { type: 'step', atMs: 3500, payload: ['Identify variables', 'Apply formula', 'Solve'], intervalMs: 1500 },
];

export default function App() {
  const { book, chapter } = useMemo(() => {
    const p = new URLSearchParams(window.location.search);
    return { book: p.get('book'), chapter: p.get('chapter') };
  }, []);
  const live = Boolean(book && chapter);

  const chapterQuery = useQuery({
    queryKey: ['chapter', book, chapter],
    enabled: live,
    queryFn: async (): Promise<Chapter> => {
      const r = await fetch(`/api/content/content/book/${book}/chapter/${chapter}`);
      if (!r.ok) throw new Error(`Could not load chapter (${r.status})`);
      return r.json() as Promise<Chapter>;
    },
  });

  const cueQuery = useQuery({
    queryKey: ['cues', book, chapter],
    enabled: live,
    retry: false,
    queryFn: async (): Promise<CueMap> => {
      const r = await fetch(`/api/sync/sync/cues/${book}/${chapter}`);
      if (!r.ok) throw new Error(`No cue map (${r.status})`);
      return r.json() as Promise<CueMap>;
    },
  });

  if (!live) return <ChapterPlayer text={DEMO_TEXT} cues={DEMO_CUES} />;
  if (chapterQuery.isPending) return <p className="p-6">Loading chapter…</p>;
  if (chapterQuery.isError) return <p className="p-6 text-red-600">{chapterQuery.error.message}</p>;

  const text = chapterQuery.data.pages.map((p) => p.text).join('\n\n');
  // A chapter without a cue map still plays; it just has no visuals or steps.
  const cues = cueQuery.data?.cues ?? [];
  return <ChapterPlayer text={text} cues={cues} />;
}
