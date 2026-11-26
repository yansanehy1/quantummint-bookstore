import { useState, useEffect, useRef, useCallback } from 'react';
import { getStoredBooks } from '../utils/mockHandler';
import { SegmentType } from '../types/types';

export interface MediaCue {
  id: number;
  book_id: string;
  page_id: number;
  cue_type: 'visual' | 'formula' | 'step' | 'highlight';
  timestamp_ms: number;
  content: string;
  metadata?: any;
  position_data?: any;
}

export interface ReadingProgress {
  user_id: string;
  book_id: string;
  page_id: number;
  current_position: number;
  completion_percentage: number;
  time_spent: number;
  last_accessed_at: string;
}

interface UseEducationalSyncReturn {
  cues: MediaCue[];
  currentCue: MediaCue | null;
  isConnected: boolean;
  progress: ReadingProgress | null;
  updateProgress: (bookId: string, pageId: number, position: number, completion: number, timeSpent: number) => Promise<void>;
  triggerCue: (cueId: number) => void;
  joinBook: (bookId: string) => void;
  leaveBook: (bookId: string) => void;
}

const PROGRESS_STORAGE_KEY = 'qm_reading_progress';

export const useEducationalSync = (token: string): UseEducationalSyncReturn => {
  const [cues, setCues] = useState<MediaCue[]>([]);
  const [currentCue, setCurrentCue] = useState<MediaCue | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);

  const progressTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const currentBookRef = useRef<string | null>(null);

  // Initialize local sync state (standalone browser replacement for socket.io media sync)
  useEffect(() => {
    if (!token) {
      setIsConnected(false);
      return;
    }
    setIsConnected(true);
    return () => {
      setIsConnected(false);
      if (progressTimeoutRef.current) {
        clearTimeout(progressTimeoutRef.current);
      }
    };
  }, [token]);

  const loadLocalCues = useCallback((bookId: string) => {
    const books = getStoredBooks();
    const book = books.find((b) => b.id === bookId);
    if (!book || !book.content) {
      setCues([]);
      return;
    }

    let runningMs = 0;
    const derivedCues: MediaCue[] = book.content.map((segment, index) => {
      const cueType: MediaCue['cue_type'] =
        segment.type === SegmentType.FORMULA
          ? 'formula'
          : segment.type === SegmentType.STEP
          ? 'step'
          : segment.type === SegmentType.IMAGE
          ? 'visual'
          : 'highlight';
      const cue: MediaCue = {
        id: index + 1,
        book_id: bookId,
        page_id: 1,
        cue_type: cueType,
        timestamp_ms: runningMs,
        content: segment.visualContent || segment.text,
        metadata: {
          explanation: segment.visualDescription || segment.text,
          complexity: segment.type === SegmentType.FORMULA ? 6 : 2,
        },
      };
      runningMs += (segment.duration || 8) * 1000;
      return cue;
    });

    setCues(derivedCues);
  }, []);

  const loadLocalProgress = useCallback((bookId: string) => {
    try {
      const raw = localStorage.getItem(`${PROGRESS_STORAGE_KEY}_${bookId}`);
      if (raw) {
        setProgress(JSON.parse(raw));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const joinBook = useCallback(
    (bookId: string) => {
      if (currentBookRef.current !== bookId) {
        currentBookRef.current = bookId;
        loadLocalCues(bookId);
        loadLocalProgress(bookId);
      }
    },
    [loadLocalCues, loadLocalProgress]
  );

  const leaveBook = useCallback((bookId: string) => {
    if (currentBookRef.current === bookId) {
      currentBookRef.current = null;
      setCues([]);
      setCurrentCue(null);
      setProgress(null);
    }
  }, []);

  const updateProgress = useCallback(
    async (
      bookId: string,
      pageId: number,
      position: number,
      completion: number,
      timeSpent: number
    ) => {
      const newProgress: ReadingProgress = {
        user_id: 'local-user',
        book_id: bookId,
        page_id: pageId,
        current_position: position,
        completion_percentage: completion,
        time_spent: timeSpent,
        last_accessed_at: new Date().toISOString(),
      };
      setProgress(newProgress);
      try {
        localStorage.setItem(`${PROGRESS_STORAGE_KEY}_${bookId}`, JSON.stringify(newProgress));
      } catch {
        // ignore storage errors
      }
    },
    []
  );

  const triggerCue = useCallback(
    (cueId: number) => {
      const cue = cues.find((c) => c.id === cueId);
      if (cue) {
        setCurrentCue(cue);
      }
    },
    [cues]
  );

  return {
    cues,
    currentCue,
    isConnected,
    progress,
    updateProgress,
    triggerCue,
    joinBook,
    leaveBook,
  };
};
