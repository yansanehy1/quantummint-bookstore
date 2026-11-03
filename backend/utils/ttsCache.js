const Redis = require('ioredis');
const crypto = require('crypto');

/**
 * Redis-backed TTS cache:
 * - Full passage audio URLs
 * - Per-formula audio fragments for instant STEM playback
 */
class TTSCache {
    constructor() {
        this.redis = new Redis({
            host: process.env.REDIS_HOST || 'localhost',
            port: process.env.REDIS_PORT || 6379,
            password: process.env.REDIS_PASSWORD,
            retryStrategy: (times) => Math.min(times * 50, 2000),
            lazyConnect: false,
            maxRetriesPerRequest: 1,
        });

        this.redis.on('error', (err) => {
            console.error('Redis connection error:', err.message);
        });
    }

    _hash(parts) {
        return crypto.createHash('sha256').update(parts.join(':')).digest('hex');
    }

    /**
     * Get cached audio URL by text hash
     */
    async getAudioUrl(textHash) {
        try {
            return await this.redis.get(`tts:audio:${textHash}`);
        } catch (err) {
            console.error('Failed to get TTS cache:', err.message);
            return null;
        }
    }

    /**
     * Cache synthesized audio URL
     * Default TTL: 30 days
     */
    async setAudioUrl(textHash, audioUrl, ttl = 2592000) {
        try {
            await this.redis.set(`tts:audio:${textHash}`, audioUrl, 'EX', ttl);
            return true;
        } catch (err) {
            console.error('Failed to set TTS cache:', err.message);
            return false;
        }
    }

    /**
     * Instant playback: get a Redis-cached formula audio fragment (base64 or URL).
     */
    async getFragment(formula, voiceId = 'default', speed = 1.0) {
        try {
            const key = `tts:frag:${this._hash([formula, voiceId, String(speed)])}`;
            return await this.redis.get(key);
        } catch (err) {
            console.error('Failed to get TTS fragment:', err.message);
            return null;
        }
    }

    /**
     * Cache a formula audio fragment for instant STEM replay.
     * Default TTL: 7 days
     */
    async setFragment(formula, payload, voiceId = 'default', speed = 1.0, ttl = 604800) {
        try {
            const key = `tts:frag:${this._hash([formula, voiceId, String(speed)])}`;
            await this.redis.set(key, payload, 'EX', ttl);
            return true;
        } catch (err) {
            console.error('Failed to set TTS fragment:', err.message);
            return false;
        }
    }

    /**
     * Cache visual-sync cue metadata for a passage.
     */
    async setCues(textHash, cues, ttl = 604800) {
        try {
            await this.redis.set(`tts:cues:${textHash}`, JSON.stringify(cues), 'EX', ttl);
            return true;
        } catch (err) {
            console.error('Failed to set TTS cues:', err.message);
            return false;
        }
    }

    async getCues(textHash) {
        try {
            const raw = await this.redis.get(`tts:cues:${textHash}`);
            return raw ? JSON.parse(raw) : null;
        } catch (err) {
            console.error('Failed to get TTS cues:', err.message);
            return null;
        }
    }

    /**
     * Invalidate all TTS cache for a specific book
     */
    async invalidateBookCache(bookId) {
        try {
            const patterns = [
                `tts:audio:book_${bookId}_*`,
                `tts:frag:book_${bookId}_*`,
                `tts:cues:book_${bookId}_*`,
            ];
            for (const pattern of patterns) {
                const keys = await this.redis.keys(pattern);
                if (keys.length > 0) {
                    await this.redis.del(...keys);
                }
            }
        } catch (err) {
            console.error('Failed to invalidate book TTS cache:', err.message);
        }
    }
}

module.exports = new TTSCache();
