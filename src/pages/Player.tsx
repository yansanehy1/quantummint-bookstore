
import React, { useEffect, useRef, useState } from 'react';
import { booksAPI } from '../utils/api';
import { SyncEngine, Cue } from '../utils/syncEngine';
import { FormulaPane } from '../components/panes/FormulaPane';
import { VisualPane } from '../components/panes/VisualPane';
import { StepRail } from '../components/panes/StepRail';
import { Play, Pause, SkipBack, SkipForward, ArrowLeft, Volume2, VolumeX, Coins, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

interface PlayerProps {
  bookId: string;
  onBack: () => void;
}

const PLAYBACK_RATES = [1.0, 1.25, 1.5, 2.0, 0.75];

export const Player: React.FC<PlayerProps> = ({ bookId, onBack }) => {
  const { user } = useAuth();
  const [book, setBook] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeChapterIndex, setActiveChapterIndex] = useState(0);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);

  // State for synced content (FormulaPane visual sync)
  const [activeFormula, setActiveFormula] = useState<string>("");
  const [activeFormulaMeta, setActiveFormulaMeta] = useState<{
    type: 'inline' | 'block' | 'chemistry' | 'physics';
    spoken?: string;
    complexity?: number;
    durationMs?: number;
  }>({ type: 'block' });
  const [activeVisual, setActiveVisual] = useState<string>("");
  const [activeSteps, setActiveSteps] = useState<string[]>([]);

  // Billing state
  const [sessionCost, setSessionCost] = useState(0);
  const [currency, setCurrency] = useState<'SLL' | 'USD'>('SLL');

  useEffect(() => {
    const fetchBook = async () => {
      setLoading(true);
      try {
        if (bookId.startsWith('preview-')) {
          const previewData = sessionStorage.getItem('preview-book') || sessionStorage.getItem('qm_preview_book');
          if (previewData) {
            const previewBook = JSON.parse(previewData);
            const firstAudioSegment = previewBook.content?.find((seg: any) => seg.audioUrl);
            const audioUrl = firstAudioSegment?.audioUrl || '';

            setBook({
              ...previewBook,
              educationalLevel: previewBook.educationalLevel || 'JSS',
              chapters: previewBook.chapters?.length > 0 ? previewBook.chapters : [{
                id: 'preview-chapter',
                title: 'Preview Chapter',
                audioUrl: audioUrl,
                durationMs: (previewBook.content?.length || 1) * 10000,
                cues: (previewBook.content || []).map((segment: any) => ({
                  type: 'visual' as const,
                  atMs: segment.time * 1000,
                  payload: segment.text || '',
                  duration: 5000
                })),
                transcript: (previewBook.content || []).map((seg: any) => seg.text).join('\n\n')
              }]
            });
          }
        } else {
          const data = await booksAPI.getById(bookId);
          setBook(data);
        }
      } catch (error) {
        console.error('Failed to load book:', error);
        toast.error('Failed to load book content');
      } finally {
        setLoading(false);
      }
    };

    fetchBook();
  }, [bookId]);

  useEffect(() => {
    if (!book || !isPlaying) return;

    const isJSS = book.educationalLevel === 'JSS';
    const hourlyRateSLL = isJSS ? 1.0 : 1.5;
    const hourlyRateUSD = 0.081;

    const useUSD = user && user.walletBalance && user.walletBalance.sll < 100 && user.walletBalance.usd > 1;
    const currentCurrency = useUSD ? 'USD' : 'SLL';
    setCurrency(currentCurrency);

    const hourlyRate = currentCurrency === 'USD' ? hourlyRateUSD : hourlyRateSLL;
    const perSecondRate = hourlyRate / 3600;

    const billingInterval = setInterval(() => {
      setSessionCost(prev => prev + perSecondRate);
    }, 1000);

    return () => clearInterval(billingInterval);
  }, [isPlaying, book, user]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!book || !audioEl) return;

    const chapter = book.chapters?.[activeChapterIndex];
    if (!chapter) return;

    const savedProgressKey = `progress_${bookId}_${chapter.id || activeChapterIndex}`;
    const savedData = localStorage.getItem(savedProgressKey);

    if (savedData) {
      try {
        const { timestamp } = JSON.parse(savedData);
        if (typeof timestamp === 'number' && timestamp > 0) {
          const restoreTime = () => {
            if (audioRef.current) {
              audioRef.current.currentTime = timestamp;
              setCurrentTime(timestamp);
            }
          };
          if (audioEl.readyState >= 1) {
            restoreTime();
          } else {
            audioEl.addEventListener('loadedmetadata', restoreTime, { once: true });
          }
        }
      } catch (e) {
        console.error("Failed to restore playback progress", e);
      }
    }

    const engine = new SyncEngine({
      audio: audioEl,
      cues: chapter.cues || [],
      onCue: (cue: Cue) => {
        if (cue.type === 'formula') {
          setActiveFormula(typeof cue.payload === 'string' ? cue.payload : cue.payload?.latex || '');
          setActiveFormulaMeta({
            type: cue.formulaType || (cue.stemType === 'chemistry' ? 'chemistry' : 'block'),
            spoken: cue.spoken,
            complexity: cue.complexity,
            durationMs: cue.durationMs,
          });
        }
        if (cue.type === 'visual') setActiveVisual(cue.payload);
        if (cue.type === 'step') {
          setActiveSteps(Array.isArray(cue.payload) ? cue.payload : [cue.payload]);
        }
      },
      onCueEnd: (cue: Cue) => {
        if (cue.type === 'formula') {
          setActiveFormula('');
        }
      },
    });

    const onLoadedMetadata = () => {
      if (audioEl.duration && isFinite(audioEl.duration)) {
        setAudioDuration(audioEl.duration);
      }
    };

    const updateProgress = () => {
      const curr = audioEl.currentTime;
      const dur = audioEl.duration || (chapter.durationMs ? chapter.durationMs / 1000 : chapter.duration) || 1;
      setCurrentTime(curr);
      setProgress(Math.min(100, (curr / dur) * 100));

      if (curr > 0) {
        localStorage.setItem(savedProgressKey, JSON.stringify({
          timestamp: curr,
          chapterId: chapter.id,
          updatedAt: Date.now()
        }));
      }
    };

    const onEnded = () => setIsPlaying(false);

    audioEl.addEventListener('loadedmetadata', onLoadedMetadata);
    audioEl.addEventListener('timeupdate', updateProgress);
    audioEl.addEventListener('ended', onEnded);

    return () => {
      engine.dispose();
      audioEl.removeEventListener('loadedmetadata', onLoadedMetadata);
      audioEl.removeEventListener('timeupdate', updateProgress);
      audioEl.removeEventListener('ended', onEnded);
    };
  }, [book, bookId, activeChapterIndex]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-slate-50">
        <Loader2 className="w-12 h-12 animate-spin text-quantum-600 mb-4" />
        <p className="text-slate-600 font-medium">Preparing your learning experience...</p>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-slate-50">
        <p className="text-slate-600 font-medium mb-4">Book not found</p>
        <button onClick={onBack} className="text-quantum-600 hover:underline">Go back</button>
      </div>
    );
  }

  const chapters = book.chapters || [];
  const chapter = chapters[activeChapterIndex] || { title: 'No Chapters Available', audioUrl: '', cues: [], durationMs: 0 };
  const totalDurationSec = audioDuration || (chapter.durationMs ? chapter.durationMs / 1000 : chapter.duration) || 0;

  const formatTime = (s: number) => {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (!chapter.audioUrl) {
      toast.info('No pre-recorded audio attached to this chapter — open the Synced STEM Player for live speech.');
      return;
    }
    if (audioRef.current.paused) {
      audioRef.current.play().catch(() => setIsPlaying(false));
      setIsPlaying(true);
    } else {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !totalDurationSec) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * totalDurationSec;
    audioRef.current.currentTime = targetTime;
    setCurrentTime(targetTime);
    setProgress(ratio * 100);
  };

  const cyclePlaybackRate = () => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate);
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(nextRate);
  };

  return (
    <div className="h-full w-full bg-slate-50 flex flex-col">
      {/* Back / Header */}
      <div className="flex items-center gap-3 px-6 py-4 bg-white border-b border-slate-200">
        <button onClick={onBack} className="flex items-center gap-2 text-slate-600 hover:text-slate-900">
          <ArrowLeft size={18} />
          <span className="text-sm font-medium">Back</span>
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold text-slate-900 truncate">{book.title}</h1>
          <p className="text-xs text-slate-500 truncate">
            Chapter {activeChapterIndex + 1} · {chapter.title}
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          <Coins size={14} />
          <span className="text-xs font-medium tabular-nums">
            {currency === 'SLL' ? 'Le' : '$'} {currency === 'SLL'
              ? sessionCost.toFixed(0)
              : sessionCost.toFixed(3)}
          </span>
        </div>
      </div>

      {/* Main content area: synced content + player */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-4 p-6 overflow-auto">
        <div className="lg:col-span-2 space-y-4">
          <FormulaPane
            formula={activeFormula || null}
            type={activeFormulaMeta.type}
            isVisible={Boolean(activeFormula)}
            spoken={activeFormulaMeta.spoken}
            complexity={activeFormulaMeta.complexity}
            durationMs={activeFormulaMeta.durationMs}
            onHide={() => setActiveFormula('')}
          />
          <VisualPane src={activeVisual} />
          <StepRail steps={activeSteps} />
        </div>

        {/* Player card */}
        <div className="bg-white rounded-2xl shadow-lg p-5 h-fit lg:sticky lg:top-4">
          <audio ref={audioRef} src={chapter.audioUrl || ''} preload="metadata" />

          {/* Cover + chapter */}
          <div className="aspect-video rounded-xl bg-gradient-to-br from-emerald-200 via-teal-200 to-cyan-200 flex items-center justify-center mb-4 text-5xl">
            📖
          </div>
          <h2 className="font-bold text-slate-900 mb-1 truncate">{chapter.title}</h2>
          <p className="text-xs text-slate-500 mb-4 truncate">{book.title}</p>

          {chapters.length > 1 && (
            <div className="mb-4">
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Chapter</label>
              <select
                value={activeChapterIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setProgress(0);
                  setCurrentTime(0);
                  setAudioDuration(0);
                  setActiveChapterIndex(Number(e.target.value));
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
              >
                {chapters.map((ch: any, idx: number) => (
                  <option key={ch.id || idx} value={idx}>
                    {idx + 1}. {ch.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Progress bar */}
          <div className="w-full flex items-center gap-3 group mb-4">
            <span className="text-xs text-slate-400 font-mono w-10 text-right">{formatTime(currentTime)}</span>
            <div
              onClick={handleSeekClick}
              role="slider"
              aria-label="Audio seek progress"
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
              tabIndex={0}
              className="flex-1 h-1.5 bg-slate-100 rounded-full cursor-pointer relative overflow-hidden group-hover:h-2 transition-all"
            >
              <div
                className="absolute top-0 left-0 h-full bg-emerald-500 rounded-full transition-all duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-xs text-slate-400 font-mono w-10">{formatTime(totalDurationSec)}</span>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 w-1/3">
              <button
                type="button"
                onClick={() => setIsMuted(m => !m)}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="text-slate-400 hover:text-slate-600"
              >
                {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  setIsMuted(v === 0);
                }}
                aria-label="Volume"
                className="w-20 h-1 accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-center gap-6 w-1/3">
              <button
                type="button"
                className="text-slate-400 hover:text-emerald-600 transition-colors"
                onClick={() => {
                  if (audioRef.current) {
                    audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
                  }
                }}
                aria-label="Rewind 10 seconds"
              >
                <SkipBack size={20} />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-12 h-12 bg-slate-900 text-white rounded-full flex items-center justify-center hover:bg-emerald-600 hover:scale-105 transition-all shadow-lg shadow-slate-900/20"
              >
                {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-1" />}
              </button>
              <button
                type="button"
                className="text-slate-400 hover:text-emerald-600 transition-colors"
                onClick={() => {
                  if (audioRef.current) {
                    const max = audioRef.current.duration || totalDurationSec;
                    audioRef.current.currentTime = Math.min(max, audioRef.current.currentTime + 10);
                  }
                }}
                aria-label="Forward 10 seconds"
              >
                <SkipForward size={20} />
              </button>
            </div>

            <div className="w-1/3 flex justify-end">
              <button
                type="button"
                onClick={cyclePlaybackRate}
                className="text-xs font-medium text-slate-600 border border-slate-200 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer"
              >
                {playbackRate.toFixed(2).replace(/\.00$/, '.0')}x Speed
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};




