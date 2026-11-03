
import React, { useEffect, useRef, useState } from 'react';
import { booksAPI } from '../utils/api';
import { SyncEngine, Cue } from '../utils/syncEngine';
import { FormulaPane } from '../components/panes/FormulaPane';
import { VisualPane } from '../components/panes/VisualPane';
import { StepRail } from '../components/panes/StepRail';
import { Play, Pause, SkipBack, SkipForward, ArrowLeft, Volume2, Coins, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';

interface PlayerProps {
  bookId: string;
  onBack: () => void;
}

export const Player: React.FC<PlayerProps> = ({ bookId, onBack }) => {
  const { user } = useAuth();
  const [book, setBook] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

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
          const previewData = sessionStorage.getItem('preview-book');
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
      // In a real app, we would call an API to deduct balance periodically or at the end of session
      // For now, we update local state if needed, but the backend should handle the actual deduction
    }, 1000);

    return () => clearInterval(billingInterval);
  }, [isPlaying, book, user]);

  useEffect(() => {
    if (!book || !audioRef.current) return;

    const chapter = book.chapters?.[0];
    if (!chapter) return;

    const savedProgressKey = `progress_${bookId}`;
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
          if (audioRef.current.readyState >= 1) {
            restoreTime();
          } else {
            audioRef.current.addEventListener('loadedmetadata', restoreTime, { once: true });
          }
        }
      } catch (e) {
        console.error("Failed to restore playback progress", e);
      }
    }

    const engine = new SyncEngine({
      audio: audioRef.current,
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

    const updateProgress = () => {
      if (audioRef.current) {
        const curr = audioRef.current.currentTime;
        const dur = audioRef.current.duration || 1;
        setCurrentTime(curr);
        setProgress((curr / dur) * 100);

        if (curr > 0) {
          localStorage.setItem(savedProgressKey, JSON.stringify({
            timestamp: curr,
            chapterId: chapter.id,
            updatedAt: Date.now()
          }));
        }
      }
    };

    const onEnded = () => setIsPlaying(false);

    audioRef.current.addEventListener('timeupdate', updateProgress);
    audioRef.current.addEventListener('ended', onEnded);

    return () => {
      engine.dispose();
      if (audioRef.current) {
        audioRef.current.removeEventListener('timeupdate', updateProgress);
        audioRef.current.removeEventListener('ended', onEnded);
      }
    };
  }, [book, bookId]);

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

  const chapter = book.chapters?.[0] || { title: 'No Chapters Available', audioUrl: '', cues: [] };

  const formatTime = (s: number) => {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (audioRef.current.paused) {
      audioRef.current.play().catch(() => setIsPlaying(false));
      setIsPlaying(true);
    } else {
      audioRef.current.pause();
      setIsPlaying(false);
    }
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
            Chapter 1 · {chapter.title}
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

          {/* Progress bar */}
          <div className="w-full flex items-center gap-3 group mb-4">
          <span className="text-xs text-slate-400 font-mono w-10 text-right">{formatTime(currentTime)}</span>
          <div className="flex-1 h-1.5 bg-slate-100 rounded-full cursor-pointer relative overflow-hidden group-hover:h-2 transition-all">
            <div
              className="absolute top-0 left-0 h-full bg-emerald-500 rounded-full transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-xs text-slate-400 font-mono w-10">{formatTime(chapter.durationMs / 1000)}</span>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 w-1/3">
            <button className="text-slate-400 hover:text-slate-600"><Volume2 size={18} /></button>
            <div className="w-20 h-1 bg-slate-200 rounded-full">
              <div className="w-3/4 h-full bg-slate-400 rounded-full" />
            </div>
          </div>

          <div className="flex items-center justify-center gap-6 w-1/3">
            <button className="text-slate-400 hover:text-emerald-600 transition-colors" onClick={() => { if (audioRef.current) audioRef.current.currentTime -= 10 }}>
              <SkipBack size={20} />
            </button>
            <button
              onClick={togglePlay}
              className="w-12 h-12 bg-slate-900 text-white rounded-full flex items-center justify-center hover:bg-emerald-600 hover:scale-105 transition-all shadow-lg shadow-slate-900/20"
            >
              {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-1" />}
            </button>
            <button className="text-slate-400 hover:text-emerald-600 transition-colors" onClick={() => { if (audioRef.current) audioRef.current.currentTime += 10 }}>
              <SkipForward size={20} />
            </button>
          </div>

          <div className="w-1/3 flex justify-end">
            <span className="text-xs font-medium text-slate-500 border border-slate-200 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer">1.0x Speed</span>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};




