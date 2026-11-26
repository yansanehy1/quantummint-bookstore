// TTS (Text-to-Speech) Service
// Handles audio synthesis for book chapters

import api, { API_BASE_URL, type StemProcessResult, type StemSyncCue } from '../utils/api';
import { WordTimestamp } from '../types';
import { buildFormulaCues, detectFormulas } from '../utils/text-analysis/formulaDetector';
import { latexToSpeech } from '../engine/tts';
import { enrollVoiceProfile, synthesizeWithNativeEngine } from './nativeServices';

export interface Voice {
    id: string;
    name: string;
    language: string;
    gender?: 'male' | 'female';
    preview?: string;
}

export interface SynthesisOptions {
    voice?: string;
    speed?: number;
    pitch?: number;
    language?: string;
}

export type { StemProcessResult, StemSyncCue };

import type { VoiceClone, VoiceUploadResponse } from '../types';

const DEFAULT_VOICES: Voice[] = [
    { id: 'alloy', name: 'Alloy (Neutral)', language: 'en' },
    { id: 'echo', name: 'Echo (Male)', language: 'en' },
    { id: 'fable', name: 'Fable (British)', language: 'en' },
    { id: 'onyx', name: 'Onyx (Deep)', language: 'en' },
    { id: 'nova', name: 'Nova (Female)', language: 'en' },
    { id: 'shimmer', name: 'Shimmer (Soft)', language: 'en' },
];

class TTSService {
    private availableVoices: Voice[] = [];

    /**
     * Check if browser-based speech synthesis is supported
     */
    isBrowserSupported(): boolean {
        return typeof window !== 'undefined' && 'speechSynthesis' in window;
    }

    /**
     * Synthesize chapter text to audio
     */
    async synthesizeChapter(
        chapterText: string,
        options: SynthesisOptions = {},
        signal?: AbortSignal
    ): Promise<{ audioUrl: string; durationMs: number; cached?: boolean; id?: string }> {
        const sanitizedText = this.sanitizeText(chapterText);
        const validation = this.validateText(sanitizedText);
        if (!validation.valid) {
            throw new Error(validation.error);
        }

        try {
            const result = await api.tts.synthesizeChapter({
                text: sanitizedText,
                voice: options.voice,
                speed: options.speed,
                pitch: options.pitch,
                language: options.language || 'en'
            }, { signal });

            if (result && result.audioUrl) {
                return result;
            }
        } catch (error: any) {
            if (error?.name === 'AbortError') {
                throw error;
            }
            console.warn('Backend TTS unavailable, falling back to native formant engine', error);
        }

        const nativeRes = synthesizeWithNativeEngine({
            text: sanitizedText,
            language: options.language || 'en',
            voiceId: options.voice,
            speed: options.speed,
            pitch: options.pitch,
        });
        return {
            id: nativeRes.id,
            audioUrl: nativeRes.audioUrl,
            durationMs: nativeRes.durationMs,
            cached: nativeRes.cached,
        };
    }

    /**
     * Sanitize text for TTS — preserves $…$ / $$…$$ STEM delimiters.
     */
    private sanitizeText(text: string): string {
        return text
            .replace(/<[^>]*>/g, '') // Strip HTML
            .replace(/[ \t]+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    /**
     * Automatic STEM Recognition + SSML + FormulaPane visual sync cues.
     * Falls back to client-side formulaDetector when the microservice is offline.
     */
    async processText(
        text: string,
        voiceMap?: Record<string, string>
    ): Promise<StemProcessResult> {
        const sanitized = this.sanitizeText(text);
        try {
            return await api.tts.processText(sanitized, voiceMap);
        } catch (error) {
            console.warn('STEM TTS analyze unavailable, using local detector', error);
            const formulas = detectFormulas(sanitized);
            const cues = buildFormulaCues(sanitized).map((c) => ({
                ...c,
                payload: c.payload,
            }));
            const segments = formulas.length
                ? this.buildLocalSegments(sanitized, formulas)
                : [{ type: 'text', content: sanitized, start: 0, end: sanitized.length }];

            return {
                segments,
                complexity: formulas.length * 2,
                ssml: `<speak>${sanitized}</speak>`,
                cues,
                visualSync: true,
            };
        }
    }

    /**
     * LaTeX / chemistry → spoken form via rules engine.
     */
    async narrateFormula(formula: string, type: string = 'math'): Promise<string> {
        try {
            const result = await api.tts.narrateFormula(formula, type);
            return result.spoken || latexToSpeech(formula);
        } catch {
            return latexToSpeech(formula);
        }
    }

    private buildLocalSegments(
        text: string,
        formulas: ReturnType<typeof detectFormulas>
    ): StemProcessResult['segments'] {
        const segments: StemProcessResult['segments'] = [];
        let last = 0;
        for (const f of formulas) {
            if (f.index > last) {
                segments.push({ type: 'text', content: text.slice(last, f.index), start: last, end: f.index });
            }
            segments.push({
                type: f.type === 'chemistry' ? 'chemistry' : f.type === 'physics' ? 'physics' : 'math',
                content: f.content,
                start: f.index,
                end: f.end,
            });
            last = f.end;
        }
        if (last < text.length) {
            segments.push({ type: 'text', content: text.slice(last), start: last, end: text.length });
        }
        return segments;
    }

    /**
     * Get available voices
     */
    async getVoices(): Promise<Voice[]> {
        try {
            if (this.availableVoices.length === 0) {
                // Try to get from API, fallback to defaults
                try {
                    const apiVoices = await api.tts.getVoices();
                    this.availableVoices = apiVoices.length > 0 ? apiVoices : DEFAULT_VOICES;
                } catch (e) {
                    console.warn('Failed to fetch voices from API, using defaults');
                    this.availableVoices = DEFAULT_VOICES;
                }
            }
            return this.availableVoices;
        } catch (error) {
            console.error('Failed to get voices:', error);
            return DEFAULT_VOICES;
        }
    }

    /**
     * Estimate synthesis duration
     */
    estimateDuration(text: string, wordsPerMinute: number = 150): number {
        const words = text.split(/\s+/).length;
        const minutes = words / wordsPerMinute;
        return Math.ceil(minutes * 60); // Return in seconds
    }

    /**
     * Calculate synthesis cost (if applicable)
     */
    calculateCost(text: string, pricePerCharacter: number = 0.000016): number {
        return text.length * pricePerCharacter;
    }

    /**
     * Batch synthesize multiple chapters with concurrency control
     */
    async synthesizeMultiple(
        chapters: Array<{ id: string; text: string }>,
        options: SynthesisOptions = {},
        onProgress?: (completed: number, total: number) => void,
        concurrency: number = 2
    ): Promise<Array<{ id: string; audioUrl: string; durationMs: number }>> {
        const results = new Array(chapters.length);
        let completed = 0;
        let currentIndex = 0;

        const processNext = async (): Promise<void> => {
            if (currentIndex >= chapters.length) return;
            
            const index = currentIndex++;
            const chapter = chapters[index];

            try {
                const result = await this.synthesizeChapter(chapter.text, options);
                results[index] = {
                    id: chapter.id,
                    ...result
                };
            } catch (error) {
                console.error(`Failed to synthesize chapter ${chapter.id}:`, error);
                results[index] = null; // Mark as failed but continue batch
            } finally {
                completed++;
                if (onProgress) {
                    onProgress(completed, chapters.length);
                }
                await processNext();
            }
        };

        // Launch workers
        const workerCount = Math.min(concurrency, chapters.length);
        const workers = Array(workerCount)
            .fill(null)
            .map(() => processNext());

        await Promise.all(workers);

        return results.filter(r => r !== null);
    }

    /**
     * Synthesize text with word-level timestamps (if supported by provider)
     */
    async synthesizeWithTimestamps(
        text: string,
        options: SynthesisOptions = {},
        signal?: AbortSignal
    ): Promise<{ 
        audioUrl: string; 
        durationMs: number;
        words: WordTimestamp[];
    }> {
        try {
            const sanitizedText = this.sanitizeText(text);
            const result = await api.tts.synthesizeChapter({
                text: sanitizedText,
                voice: options.voice,
                speed: options.speed,
                pitch: options.pitch,
                language: options.language || 'en',
                // @ts-ignore - Backend flag for proxy to forward
                returnTimestamps: true 
            }, { signal });

            return result as any;
        } catch (error) {
            console.error('TTS synthesis with timestamps failed:', error);
            throw error;
        }
    }

    /**
     * Synthesize with browser fallback if network or server fails
     */
    async synthesizeWithBrowserFallback(
        text: string,
        options: SynthesisOptions = {}
    ): Promise<{ audioUrl: string; durationMs: number; isFallback: boolean }> {
        try {
            const result = await this.synthesizeChapter(text, options);
            return { ...result, isFallback: false };
        } catch (err) {
            if (!navigator.onLine || this.isBrowserSupported()) {
                console.warn('Falling back to browser speech synthesis');
                return new Promise((resolve, reject) => {
                    const utterance = new SpeechSynthesisUtterance(this.sanitizeText(text));
                    utterance.rate = options.speed || 1.0;
                    utterance.pitch = (options.pitch || 0) / 10 + 1; // Map -5..5 to 0.5..1.5
                    
                    const voices = window.speechSynthesis.getVoices();
                    const matchedVoice = voices.find(v => v.lang.startsWith(options.language || 'en'));
                    if (matchedVoice) utterance.voice = matchedVoice;
                    
                    utterance.onend = () => {
                        resolve({
                            audioUrl: 'blob:browser-tts', // Indicator for live playback
                            durationMs: this.estimateDuration(text) * 1000,
                            isFallback: true
                        });
                    };
                    utterance.onerror = (e) => reject(new Error(`Browser TTS failed: ${e.error}`));
                    
                    window.speechSynthesis.speak(utterance);
                });
            }
            throw err;
        }
    }

    /**
     * Upload a voice clone
     */
    async uploadVoiceClone(voiceData: {
        name: string;
        description?: string;
        audioBlob: Blob;
    }): Promise<VoiceUploadResponse> {
        const enrollLocally = () => {
            const profile = enrollVoiceProfile({
                educatorId: 'current_user',
                name: voiceData.name,
                sampleCount: 1,
            });
            return {
                success: true,
                voiceId: profile.id,
                status: 'processing',
                message: 'Voice enrolled locally for training',
            } as unknown as VoiceUploadResponse;
        };

        if (!import.meta.env.VITE_API_BASE_URL) {
            return enrollLocally();
        }

        try {
            const formData = new FormData();
            formData.append('audio', voiceData.audioBlob);
            formData.append('name', voiceData.name);
            if (voiceData.description) {
                formData.append('description', voiceData.description);
            }

            const token = localStorage.getItem('auth_token');
            const response = await fetch(`${API_BASE_URL}/tts/voices/clone`, {
                method: 'POST',
                headers: {
                    ...(token && { Authorization: `Bearer ${token}` }),
                },
                body: formData
            });

            if (!response.ok) {
                const error = await response.json().catch(() => ({ message: 'Upload failed' }));
                throw new Error(error.message || `HTTP ${response.status}`);
            }

            return response.json();
        } catch {
            return enrollLocally();
        }
    }

    /**
     * Synthesize long text by chunking it
     */
    async synthesizeLongText(
        text: string,
        options: SynthesisOptions = {},
        onProgress?: (completed: number, total: number) => void
    ): Promise<{ audioUrl: string[]; totalDurationMs: number }> {
        const sanitizedText = this.sanitizeText(text);
        const chunks = this.chunkText(sanitizedText, 4500); // Slightly less than 5000 to be safe
        const results = [];
        let totalDurationMs = 0;

        for (let i = 0; i < chunks.length; i++) {
            try {
                const result = await this.synthesizeChapter(chunks[i], options);
                results.push(result.audioUrl);
                totalDurationMs += result.durationMs;

                if (onProgress) {
                    onProgress(i + 1, chunks.length);
                }
            } catch (error) {
                console.error(`Failed to synthesize chunk ${i + 1}:`, error);
                throw error;
            }
        }

        return {
            audioUrl: results,
            totalDurationMs
        };
    }

    /**
     * Chunk text into smaller pieces
     */
    private chunkText(text: string, maxLength: number): string[] {
        const chunks: string[] = [];
        let remainingText = text;

        while (remainingText.length > 0) {
            if (remainingText.length <= maxLength) {
                chunks.push(remainingText);
                break;
            }

            // Find a good breaking point (period, newline, or space)
            let breakIndex = remainingText.lastIndexOf('. ', maxLength);
            if (breakIndex === -1) breakIndex = remainingText.lastIndexOf('\n', maxLength);
            if (breakIndex === -1) breakIndex = remainingText.lastIndexOf(' ', maxLength);
            if (breakIndex === -1) breakIndex = maxLength;

            chunks.push(remainingText.substring(0, breakIndex + 1).trim());
            remainingText = remainingText.substring(breakIndex + 1).trim();
        }

        return chunks;
    }

    /**
     * Validate text for synthesis
     */
    validateText(text: string): { valid: boolean; error?: string } {
        if (!text || text.trim().length === 0) {
            return { valid: false, error: 'Text cannot be empty' };
        }

        // Native TTS service accepts up to 20,000 characters per request
        if (text.length > 20000) {
            return { valid: false, error: `Text is too long (max 20000 characters). Current length: ${text.length}` };
        }

        return { valid: true };
    }
}

export const ttsService = new TTSService();
export default ttsService;
