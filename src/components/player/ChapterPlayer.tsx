import React, { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { SyncEngine, type ActiveCues, type Cue } from '../../utils/syncEngine';
import { FormulaPane } from '../panes/FormulaPane';
import { VisualPane } from '../panes/VisualPane';
import { StepRail } from '../panes/StepRail';
import ttsService from '../../services/ttsService';

type SynthResponse = {
  id?: string;
  audioUrl: string;
  durationMs: number;
  cached?: boolean;
};

type Props = {
  text: string;
  cues: Cue[];
  title?: string;
  language?: string;
  voiceId?: string;
};

// How many steps of a step cue should be visible at this playback time.
export function revealedCount(cue: Cue | undefined, nowMs: number): number {
  if (!cue || nowMs < cue.atMs) return 0;
  const items = Array.isArray(cue.payload) ? (cue.payload as string[]) : [String(cue.payload)];
  const interval = cue.intervalMs ?? 1500;
  return Math.min(items.length, Math.floor((nowMs - cue.atMs) / interval) + 1);
}

export function ChapterPlayer({ text, cues, title, language = 'en', voiceId }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [active, setActive] = useState<ActiveCues>({});
  const [nowMs, setNowMs] = useState(0);
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(0);

  const synth = useMutation({
    mutationFn: async (): Promise<SynthResponse> => {
      return ttsService.synthesizeChapter(text, {
        language,
        voice: voiceId,
        speed,
        pitch,
      });
    },
  });

  // Request narration whenever text, voice, language, speed, or pitch changes.
  const { mutate } = synth;
  useEffect(() => {
    mutate();
  }, [mutate, text, voiceId, language, speed, pitch]);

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
  const formulaSpoken = active.formula?.spoken;
  const formulaType = active.formula?.formulaType;
  const visual = active.visual?.payload as string | undefined;
  const steps = Array.isArray(active.step?.payload)
    ? (active.step.payload as string[])
    : active.step?.payload
      ? [String(active.step.payload)]
      : [];

  return (
    <div className="grid min-h-[calc(100vh-4rem)] grid-cols-1 lg:grid-cols-2 bg-slate-50">
      <section className="flex flex-col justify-between space-y-5 overflow-y-auto border-b lg:border-b-0 lg:border-r border-slate-200 p-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-900">
              {title ? `${title} · Text & Formulas` : 'Text & Formulas'}
            </h2>
            {synth.data?.cached && (
              <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                Cached WAV
              </span>
            )}
          </div>

          <p className="whitespace-pre-wrap rounded-xl bg-white p-4 leading-relaxed text-slate-800 border border-slate-200 shadow-sm">
            {text}
          </p>

          <FormulaPane
            latex={formula ?? ''}
            inline
            type={formulaType || 'block'}
            spoken={formulaSpoken}
          />

          <StepRail steps={steps} revealed={revealedCount(active.step, nowMs)} />
        </div>

        <div className="space-y-3 rounded-xl bg-white p-4 border border-slate-200 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium text-slate-600">
            <label className="flex flex-col gap-1">
              <span>Speed: {speed.toFixed(2)}x</span>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="accent-teal-600"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Pitch: {pitch > 0 ? `+${pitch}` : pitch} st</span>
              <input
                type="range"
                min={-6}
                max={6}
                step={1}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="accent-teal-600"
              />
            </label>
          </div>

          {synth.isPending && <p className="text-sm text-slate-500">Preparing native formant narration…</p>}
          {synth.isError && (
            <p className="text-sm text-red-600">
              {synth.error instanceof Error ? synth.error.message : 'Narration failed'}
            </p>
          )}
          <audio ref={audioRef} src={audioUrl} controls className="w-full" />
        </div>
      </section>

      <section className="flex flex-col p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Visuals</h2>
          <span className="text-xs font-mono text-slate-500">
            {(nowMs / 1000).toFixed(1)}s
          </span>
        </div>
        <div className="flex-1 min-h-[320px]">
          <VisualPane src={visual ?? ''} />
        </div>
      </section>
    </div>
  );
}

export default ChapterPlayer;
