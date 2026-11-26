import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChapterPlayer } from '../components/player/ChapterPlayer';
import {
  DEMO_CHAPTER_TEXT,
  DEMO_CHAPTER_CUES,
  KINEMATICS_VISUAL_DATA_URI,
  addContentPage,
  createContentBook,
  createContentChapter,
  deleteEnrolledVoiceProfile,
  enrollVoiceProfile,
  extractFormulas,
  getContentChapter,
  getCueMap,
  listEnrolledVoices,
  publishContentChapter,
  resolveCatalogChapterAndCues,
  saveCueMap,
  type ContentChapter,
  type CueMapRecord,
  type EnrolledVoiceProfile,
} from '../services/nativeServices';
import { latexToSpeech, normalizeText } from '../engine/tts';
import type { Cue } from '../utils/syncEngine';
import { Sliders, Mic, Trash2, Sparkles, BookOpen } from 'lucide-react';
import { toast } from 'sonner';

const PRESET_CHAPTERS: Array<{
  id: string;
  label: string;
  text: string;
  cues: Cue[];
}> = [
  {
    id: 'kinematics',
    label: 'Kinematics (Demo)',
    text: DEMO_CHAPTER_TEXT,
    cues: DEMO_CHAPTER_CUES,
  },
  {
    id: 'quadratic',
    label: 'Quadratic Formula',
    text: 'Quadratic roots: $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$. Example steps: 1) Identify coefficients a, b, and c 2) Compute the discriminant 3) Solve for both roots.',
    cues: [
      {
        type: 'formula',
        atMs: 1200,
        payload: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
        spoken: latexToSpeech('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}'),
        formulaType: 'block',
      },
      {
        type: 'step',
        atMs: 3200,
        payload: ['Identify coefficients a, b, and c', 'Compute the discriminant', 'Solve for both roots'],
        intervalMs: 1500,
      },
    ],
  },
  {
    id: 'energy',
    label: 'Kinetic Energy',
    text: 'Kinetic energy depends on mass and velocity squared: $$E_k = \\frac{1}{2}mv^2$$. Step one: measure mass in kg. Step two: square the velocity in m/s.',
    cues: [
      {
        type: 'formula',
        atMs: 1600,
        payload: 'E_k = \\frac{1}{2} m v^2',
        spoken: latexToSpeech('E_k = \\frac{1}{2} m v^2'),
        formulaType: 'physics',
      },
      {
        type: 'visual',
        atMs: 2600,
        payload: KINEMATICS_VISUAL_DATA_URI,
      },
      {
        type: 'step',
        atMs: 3600,
        payload: ['Measure mass in kilograms', 'Square the velocity', 'Multiply by one half'],
        intervalMs: 1400,
      },
    ],
  },
];

export default function ChapterSyncDemo() {
  const { book, chapter, preview } = useMemo(() => {
    const p = new URLSearchParams(window.location.search);
    return {
      book: p.get('book'),
      chapter: p.get('chapter'),
      preview: p.get('preview') === 'true',
    };
  }, []);
  const live = Boolean(book && chapter);
  const [selectedPreset, setSelectedPreset] = useState(PRESET_CHAPTERS[0].id);
  const [showLab, setShowLab] = useState(false);

  // Custom STEM Authoring & Voice Lab state
  const [customTitle, setCustomTitle] = useState('Newton Second Law');
  const [customText, setCustomText] = useState(
    'Force equals mass times acceleration: $$F = m \\cdot a$$. Step one: measure mass in kg. Step two: multiply by acceleration in m/s^2.'
  );
  const [customStepsRaw, setCustomStepsRaw] = useState(
    'Measure mass in kg\nDetermine acceleration in m/s^2\nMultiply F = m * a'
  );
  const [customPlaying, setCustomPlaying] = useState<{ title: string; text: string; cues: Cue[] } | null>(null);
  const [voiceName, setVoiceName] = useState('Prof. Lamin Voice');
  const [enrolledVoices, setEnrolledVoices] = useState<EnrolledVoiceProfile[]>(() => listEnrolledVoices());
  const [selectedVoiceId, setSelectedVoiceId] = useState<string | undefined>(undefined);

  const chapterQuery = useQuery<ContentChapter>({
    queryKey: ['content-chapter', book, chapter, preview],
    enabled: live,
    retry: false,
    queryFn: async () => {
      const local = getContentChapter(book!, chapter!, preview);
      if (local) return local;
      const catalog = resolveCatalogChapterAndCues(book!, chapter!, preview);
      if (catalog) return catalog.chapter;
      const remoteBase = import.meta.env.VITE_CONTENT_API_URL || import.meta.env.VITE_API_BASE_URL;
      if (remoteBase) {
        const r = await fetch(`${remoteBase.replace(/\/$/, '')}/content/book/${book}/chapter/${chapter}${preview ? '?preview=true' : ''}`);
        if (r.ok) return r.json() as Promise<ContentChapter>;
      }
      throw new Error(`Chapter "${chapter}" for book "${book}" was not found in the catalog.`);
    },
  });

  const cueQuery = useQuery<CueMapRecord | null>({
    queryKey: ['sync-cues', book, chapter],
    enabled: live,
    retry: false,
    queryFn: async () => {
      const local = getCueMap(book!, chapter!);
      if (local) return local;
      const catalog = resolveCatalogChapterAndCues(book!, chapter!, preview);
      if (catalog) {
        return {
          bookId: book!,
          chapterId: chapter!,
          audioId: `catalog-${chapter}`,
          cues: catalog.cues,
        };
      }
      const remoteBase = import.meta.env.VITE_SYNC_API_URL || import.meta.env.VITE_API_BASE_URL;
      if (remoteBase) {
        const r = await fetch(`${remoteBase.replace(/\/$/, '')}/sync/cues/${book}/${chapter}`);
        if (r.ok) return r.json() as Promise<CueMapRecord>;
      }
      return null;
    },
  });

  if (live) {
    if (chapterQuery.isPending) return <p className="p-6 text-slate-600">Loading chapter…</p>;
    if (chapterQuery.isError) {
      return (
        <div className="p-8 max-w-xl mx-auto">
          <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Unable to load chapter</h2>
            <p className="text-sm text-red-600">
              {chapterQuery.error instanceof Error ? chapterQuery.error.message : 'Failed to load chapter'}
            </p>
            <div className="flex gap-3">
              <a
                href="/chapter-player"
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                Open Demo Presets
              </a>
              <a
                href="/library"
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back to Library
              </a>
            </div>
          </div>
        </div>
      );
    }

    const text = chapterQuery.data.pages.map((p) => p.text).join('\n\n');
    const cues = cueQuery.data?.cues ?? [];
    return <ChapterPlayer text={text} cues={cues} title={chapterQuery.data.title} />;
  }

  const preset = PRESET_CHAPTERS.find((p) => p.id === selectedPreset) ?? PRESET_CHAPTERS[0];
  const activeChapter = customPlaying ?? { title: preset.label, text: preset.text, cues: preset.cues };
  const detectedFormulas = extractFormulas(customText);

  const handleLoadCustomIntoPlayer = () => {
    const firstFormula = detectedFormulas[0]?.latex;
    const steps = customStepsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const cues: Cue[] = [];
    if (firstFormula) {
      cues.push({
        type: 'formula',
        atMs: 1200,
        payload: firstFormula,
        spoken: latexToSpeech(firstFormula),
        formulaType: 'block',
      });
    }
    cues.push({
      type: 'visual',
      atMs: 2200,
      payload: KINEMATICS_VISUAL_DATA_URI,
    });
    if (steps.length > 0) {
      cues.push({
        type: 'step',
        atMs: 3200,
        payload: steps,
        intervalMs: 1400,
      });
    }

    setCustomPlaying({ title: customTitle || 'Custom STEM Lesson', text: customText, cues });
    toast.success('Synthesizing custom chapter with synchronized cues');
  };

  const handlePublishCustomChapter = () => {
    const firstFormula = detectedFormulas[0]?.latex;
    const steps = customStepsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const cues: Cue[] = [
      ...(firstFormula
        ? [{ type: 'formula' as const, atMs: 1200, payload: firstFormula, spoken: latexToSpeech(firstFormula), formulaType: 'block' as const }]
        : []),
      { type: 'visual' as const, atMs: 2200, payload: KINEMATICS_VISUAL_DATA_URI },
      ...(steps.length > 0
        ? [{ type: 'step' as const, atMs: 3200, payload: steps, intervalMs: 1400 }]
        : []),
    ];

    const createdBook = createContentBook({ title: customTitle || 'Custom STEM Book', authorId: 'educator-demo' });
    const createdChapter = createContentChapter(createdBook.id, customTitle || 'Chapter 1');
    if (createdChapter) {
      addContentPage(createdBook.id, createdChapter.id, customText);
      saveCueMap({
        bookId: createdBook.id,
        chapterId: createdChapter.id,
        audioId: `native-${createdChapter.id}`,
        cues,
      });
      publishContentChapter(createdBook.id, createdChapter.id);
      toast.success(`Published chapter! Bookmark: ?book=${createdBook.id}&chapter=${createdChapter.id}`);
    }
  };

  const handleEnrollVoice = () => {
    if (!voiceName.trim()) return;
    const profile = enrollVoiceProfile({
      educatorId: 'educator-demo',
      name: voiceName.trim(),
      sampleCount: 1,
    });
    setEnrolledVoices(listEnrolledVoices());
    toast.info(`Enrolling "${voiceName.trim()}" (${profile.status})...`);
    window.setTimeout(() => {
      setEnrolledVoices(listEnrolledVoices());
      toast.success(`Voice "${voiceName.trim()}" is now ready`);
    }, 2700);
  };

  const handleDeleteVoice = (id: string) => {
    deleteEnrolledVoiceProfile(id);
    if (selectedVoiceId === id) setSelectedVoiceId(undefined);
    setEnrolledVoices(listEnrolledVoices());
    toast.success('Voice profile withdrawn and deleted');
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3">
        <div>
          <h1 className="text-base font-bold text-slate-900">Synchronized STEM Chapter Player</h1>
          <p className="text-xs text-slate-500">
            Native Klatt formant TTS engine with LaTeX normalization and millisecond visual sync
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_CHAPTERS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setCustomPlaying(null);
                setSelectedPreset(p.id);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                !customPlaying && selectedPreset === p.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowLab((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              showLab
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Sliders size={14} />
            STEM & Voice Lab
          </button>
        </div>
      </div>

      {showLab && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 border-b border-slate-200 bg-slate-100/70 p-6">
          <div className="lg:col-span-2 space-y-3 rounded-xl bg-white p-4 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookOpen size={16} className="text-teal-600" />
                Custom STEM Text & Cue Authoring
              </h2>
              <span className="text-xs text-slate-500">
                {detectedFormulas.length} LaTeX span{detectedFormulas.length === 1 ? '' : 's'} extracted
              </span>
            </div>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Chapter title"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <textarea
              rows={3}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Enter text with $$...$$ formulas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 border border-slate-200">
              <span className="font-semibold text-slate-800">Normalized Spoken Output: </span>
              {normalizeText(customText)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Solution Steps (one per line)
                </label>
                <textarea
                  rows={3}
                  value={customStepsRaw}
                  onChange={(e) => setCustomStepsRaw(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleLoadCustomIntoPlayer}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <Sparkles size={14} />
                  Synthesize & Preview
                </button>
                <button
                  type="button"
                  onClick={handlePublishCustomChapter}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Save & Publish Chapter
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl bg-white p-4 border border-slate-200 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Mic size={16} className="text-indigo-600" />
              Educator Voice Enrollment
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                placeholder="Educator voice name"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleEnrollVoice}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Enroll
              </button>
            </div>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {enrolledVoices.length === 0 ? (
                <p className="text-xs text-slate-400">No custom voice profiles enrolled yet.</p>
              ) : (
                enrolledVoices.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{v.name || v.educatorId}</p>
                      <p className="text-[11px] text-slate-500 capitalize">Status: {v.status}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteVoice(v.id)}
                      className="text-slate-400 hover:text-red-600"
                      title="Withdraw & delete voice"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ChapterPlayer
        text={activeChapter.text}
        cues={activeChapter.cues}
        title={activeChapter.title}
        voiceId={selectedVoiceId}
      />
    </div>
  );
}
