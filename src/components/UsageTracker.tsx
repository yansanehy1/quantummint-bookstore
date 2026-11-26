import * as React from 'react';
const { useState, useEffect, useRef } = React;
import { Book, UsageSession } from '../types';
import { PRICING } from '../types';
import { API_BASE_URL } from '../utils/api';

interface UsageTrackerProps {
    book: Book;
    isSubscribed: boolean;
    onSessionEnd: (session: UsageSession) => void;
}

export function UsageTracker({ book, isSubscribed, onSessionEnd }: UsageTrackerProps) {
    const [isPlaying, setIsPlaying] = useState(false);
    const [listeningTime, setListeningTime] = useState(0); // in seconds
    const [sessionCost, setSessionCost] = useState(0);
    const sessionStartRef = useRef<Date | null>(null);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const listeningTimeRef = useRef(0);

    // Start tracking when play begins
    const startTracking = () => {
        if (!sessionStartRef.current) {
            sessionStartRef.current = new Date();
        }
        setIsPlaying(true);

        // Update every second
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
        }
        intervalRef.current = setInterval(() => {
            setListeningTime((prev) => {
                const newTime = prev + 1;
                listeningTimeRef.current = newTime;

                // Calculate cost for pay-per-use (SLL per minute)
                if (!isSubscribed) {
                    const minutes = newTime / 60;
                    const costSLL = minutes * PRICING.payPerUse.perMinuteSLL;
                    setSessionCost(costSLL);
                }

                return newTime;
            });
        }, 1000);
    };

    // Stop tracking when paused
    const stopTracking = () => {
        setIsPlaying(false);
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    };

    const persistUsageLocally = (session: UsageSession) => {
        try {
            const key = 'qm_usage_sessions_v1';
            const existing = JSON.parse(localStorage.getItem(key) || '[]');
            existing.unshift(session);
            localStorage.setItem(key, JSON.stringify(existing.slice(0, 100)));
        } catch {
            // ignore storage errors
        }
    };

    // End session and send to backend
    const endSession = () => {
        stopTracking();

        const elapsed = listeningTimeRef.current;
        if (sessionStartRef.current && elapsed > 0) {
            const finalCost = isSubscribed ? null : (elapsed / 60) * PRICING.payPerUse.perMinuteSLL;
            const session: UsageSession = {
                id: `session-${Date.now()}`,
                userId: 'current-user',
                bookId: book.id,
                startTime: sessionStartRef.current.toISOString(),
                duration: elapsed,
                cost: finalCost,
                endTime: new Date().toISOString(),
            };

            onSessionEnd(session);
            sendToBackend(session);

            // Reset for next session
            sessionStartRef.current = null;
            listeningTimeRef.current = 0;
            setListeningTime(0);
            setSessionCost(0);
        }
    };

    const sendToBackend = async (session: UsageSession) => {
        persistUsageLocally(session);
        if (!import.meta.env.VITE_API_BASE_URL) return;
        try {
            await fetch(`${API_BASE_URL}/usage-sessions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(session),
            });
        } catch {
            // already persisted locally
        }
    };

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }
            if (listeningTimeRef.current > 0) {
                endSession();
            }
        };
    }, []);

    const formatTime = (seconds: number): string => {
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;

        if (hrs > 0) {
            return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        return `${mins}:${String(secs).padStart(2, '0')}`;
    };

    return {
        startTracking,
        stopTracking,
        endSession,
        isPlaying,
        listeningTime,
        sessionCost,
        formatTime,
        displayCost: sessionCost.toFixed(2),
    };
}
