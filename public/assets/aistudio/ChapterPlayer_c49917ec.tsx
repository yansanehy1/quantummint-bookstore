import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { SyncEngine, type ActiveCues, type Cue } from '../sync/SyncEngine';
import { FormulaPane } from '../panes/FormulaPane';
import { VisualPane } from '../panes/VisualPane';
import { StepRail } from '../panes/StepRail';

type SynthResponse = { id: string; audioUrl: string; durationMs: number; cached: boolean };

type Props = {
  text: string;
  cues: Cue[];
  language?: string;
  voiceId?: string;
};

// How many steps of a step cue should be visible at this playback time.
function revealedCount(cue: Cue | undefined, nowMs: number): number {
  if (!cue || nowMs < cue.atMs) return 0;
  const items = cue.payload as string[];
  const interval = cue.intervalMs ?? 1500;
  return Math.min(items.length, Math.floor((nowMs - cue.atMs) / interval) + 1);
}

export function ChapterPlayer({ text, cues, language = 'en', voiceId }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [active, setActive] = useState<ActiveCues>({});
  const [nowMs, setNowMs] = useState(0);

  const synth = useMutation({
    mutationFn: async (): Promise<SynthResponse> => {
      const res = await fetch('/api/tts/tts/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language, voiceId, speed: 1, pitch: 0 }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: unknown };
        throw new Error(typeof body.error === 'string' ? body.error : `Narration failed (${res.status})`);
      }
      return res.json() as Promise<SynthResponse>;
    },
  });

  // Request narration whenever the text or voice changes.
  const { mutate } = synth;
  useEffect(() => {
    mutate();
  }, [mutate, text, voiceId, language]);

  const audioUrl = synth.data?.audioUrl;

  // Wire cues to playback. Rebuild the engine when audio or cue map changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    const engine = new SyncEngine({
      audio,
      cues,
      onSeek: setActive,
      onCue: (cue) => setActive((prev) => ({ ...prev, [cue.type]: cue })),
      onTime: setNowMs,
    });
    return () => engine.dispose();
  }, [audioUrl, cues]);

  const formula = active.formula?.payload as string | undefined;
  const visual = active.visual?.payload as string | undefined;
  const steps = (active.step?.payload as string[] | undefined) ?? [];

  return (
    <div className="grid h-screen grid-cols-2 bg-gray-50">
      <section className="space-y-4 overflow-y-auto border-r p-6">
        <h1 className="text-xl font-semibold">Text and Formulas</h1>
        <p className="whitespace-pre-wrap leading-relaxed text-gray-800">{text}</p>
        <FormulaPane latex={formula ?? ''} />
        <StepRail steps={steps} revealed={revealedCount(active.step, nowMs)} />

        {synth.isPending && <p className="text-sm text-gray-500">Preparing narration…</p>}
        {synth.isError && <p className="text-sm text-red-600">{synth.error.message}</p>}
        <audio ref={audioRef} src={audioUrl} controls className="mt-4 w-full" />
      </section>
      <section className="p-6">
        <h1 className="mb-4 text-xl font-semibold">Visuals</h1>
        <div className="h-[calc(100%-3rem)]">
          <VisualPane src={visual ?? ''} />
        </div>
      </section>
    </div>
  );
}
