const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const FormData = require('form-data');
const { authenticateToken } = require('../middleware/authMiddleware');

const upload = multer({ storage: multer.memoryStorage() });

/**
 * TTS Service Proxy
 * Securely routes TTS requests from frontend to internal TTS service
 */
const TTS_SERVICE_URL = process.env.TTS_SERVICE_URL || 'http://localhost:8000/tts';

// Proxy synthesis request (STEM-aware: returns audio + FormulaPane cues)
router.post('/synthesize', authenticateToken, async (req, res) => {
    try {
        const { text, voiceId, speed, pitch, language, bookId } = req.body;
        const userId = req.user.id; // From authMiddleware

        // Basic validation
        if (!text || text.length > 10000) {
            return res.status(400).json({ error: 'Invalid text. Maximum 10000 characters allowed.' });
        }

        // Forward to internal TTS service (FastAPI)
        const response = await fetch(`${TTS_SERVICE_URL}/process`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ 
                text, 
                user_id: userId,
                book_id: bookId,
                voice_map: voiceId ? { narrative: voiceId } : null,
                output_format: "audio-16khz-32kbitrate-mono-mp3"
            }),
        });

        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }

        // Normalize for frontend players: audioUrl + visual sync cues
        const audioBytes = data.audio_bytes || data.audioBytes;
        let audioUrl = data.audio_url || data.audioUrl || null;
        if (!audioUrl && Array.isArray(audioBytes) && audioBytes.length > 0) {
            // Leave bytes for client; also expose duration / cues for FormulaPane
            audioUrl = null;
        }

        res.json({
            ...data,
            audioUrl,
            durationMs: Math.round((data.duration_seconds || data.durationSeconds || 0) * 1000),
            cues: data.cues || [],
            segments: data.segments || [],
            complexity: data.complexity,
            ssml: data.ssml,
            fragmentHits: data.fragment_hits || data.fragmentHits || 0,
        });
    } catch (err) {
        console.error('TTS proxy error:', err);
        res.status(500).json({ error: 'TTS synthesis service is currently unavailable.' });
    }
});

// Proxy multi-voice synthesis request
router.post('/multi', authenticateToken, async (req, res) => {
    try {
        const { segments, bookId } = req.body;
        const userId = req.user.id;

        const response = await fetch(`${TTS_SERVICE_URL}/multi`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                segments, 
                user_id: userId,
                book_id: bookId
            }),
        });

        const data = await response.json();
        if (!response.ok) return res.status(response.status).json(data);
        res.json(data);
    } catch (err) {
        console.error('TTS multi proxy error:', err);
        res.status(500).json({ error: 'Multi-voice service is currently unavailable.' });
    }
});

// Proxy streaming synthesis request
router.post('/stream', authenticateToken, async (req, res) => {
    try {
        const { text, voiceId, bookId } = req.body;
        const userId = req.user.id;

        const response = await fetch(`${TTS_SERVICE_URL}/stream`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                text, 
                user_id: userId,
                book_id: bookId,
                voice_map: voiceId ? { narrative: voiceId } : null,
                output_format: "audio-16khz-32kbitrate-mono-mp3"
            }),
        });

        if (!response.ok) {
            const error = await response.json();
            return res.status(response.status).json(error);
        }

        // Pipe the stream directly to the response
        res.setHeader('Content-Type', 'audio/mpeg');
        response.body.pipe(res);
    } catch (err) {
        console.error('TTS stream proxy error:', err);
        res.status(500).json({ error: 'Streaming service is currently unavailable.' });
    }
});

// Proxy streaming synthesis request (GET version for audio tag compatibility)
router.get('/stream-url', async (req, res) => {
    try {
        const { text, voiceId, bookId, token } = req.query;
        
        // Manual token verification for GET requests
        if (!token) return res.status(401).json({ error: 'Unauthorized' });
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const userId = decoded.id;

        const response = await fetch(`${TTS_SERVICE_URL}/stream`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                text, 
                user_id: userId,
                book_id: bookId,
                voice_map: voiceId ? { narrative: voiceId } : null,
                output_format: "audio-16khz-32kbitrate-mono-mp3"
            }),
        });

        if (!response.ok) return res.status(response.status).send('Streaming error');

        res.setHeader('Content-Type', 'audio/mpeg');
        response.body.pipe(res);
    } catch (err) {
        console.error('TTS stream GET error:', err);
        res.status(500).send('Streaming service error');
    }
});

// Proxy breakdown request
router.post('/breakdown', authenticateToken, async (req, res) => {
    try {
        const { formula } = req.body;
        const response = await fetch(`${TTS_SERVICE_URL}/breakdown`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ formula }),
        });
        const data = await response.json();
        res.json(data);
    } catch (err) {
        console.error('TTS breakdown proxy error:', err);
        res.status(500).json({ error: 'Breakdown service is currently unavailable.' });
    }
});

/**
 * STEM analyze: Automatic recognition + SSML + FormulaPane visual sync cues
 * POST /api/tts/analyze
 */
router.post('/analyze', authenticateToken, async (req, res) => {
    try {
        const { text, voice_map: voiceMap } = req.body;
        if (!text || text.length > 10000) {
            return res.status(400).json({ error: 'Invalid text. Maximum 10000 characters allowed.' });
        }

        const response = await fetch(`${TTS_SERVICE_URL}/analyze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice_map: voiceMap || null }),
        });

        const data = await response.json();
        if (!response.ok) return res.status(response.status).json(data);
        res.json(data);
    } catch (err) {
        console.error('TTS analyze proxy error:', err);
        res.status(500).json({ error: 'STEM analysis service is currently unavailable.' });
    }
});

/**
 * LaTeX-to-speech rules engine
 * POST /api/tts/narrate
 */
router.post('/narrate', authenticateToken, async (req, res) => {
    try {
        const { formula, type } = req.body;
        if (!formula) return res.status(400).json({ error: 'Formula is required.' });

        const response = await fetch(`${TTS_SERVICE_URL}/narrate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ formula, type: type || 'math' }),
        });

        const data = await response.json();
        if (!response.ok) return res.status(response.status).json(data);
        res.json(data);
    } catch (err) {
        console.error('TTS narrate proxy error:', err);
        res.status(500).json({ error: 'Formula narration service is currently unavailable.' });
    }
});

// Proxy voices list request
router.get('/voices', authenticateToken, async (req, res) => {
    try {
        const response = await fetch(`${TTS_SERVICE_URL}/voices`);
        const data = await response.json();
        
        if (!response.ok) {
            return res.status(response.status).json(data);
        }

        res.json(data);
    } catch (err) {
        console.error('TTS voices proxy error:', err);
        res.status(500).json({ error: 'Failed to fetch available voices from synthesis service.' });
    }
});

/**
 * Proxy Voice Cloning request to AI engine
 * POST /api/tts/clone
 */
router.post('/clone', authenticateToken, upload.single('reference_audio'), async (req, res) => {
    try {
        const { text, language = 'en' } = req.body;
        const file = req.file;

        if (!text || !file) {
            return res.status(400).json({ error: 'Missing text or reference audio file' });
        }

        // Prepare multipart form data for the AI engine
        const formData = new FormData();
        formData.append('text', text);
        formData.append('language', language);
        formData.append('reference_audio', file.buffer, {
            filename: file.originalname,
            contentType: file.mimetype,
        });

        // Determine if we are calling the local FastAPI or a Serverless GPU (Modal/RunPod)
        // In production, CLONE_ENGINE_URL would be your Modal/RunPod URL
        // We strip the /tts suffix from TTS_SERVICE_URL for the cloning engine base
        const baseAiUrl = TTS_SERVICE_URL.replace(/\/tts$/, '');
        const CLONE_ENGINE_URL = process.env.CLONE_ENGINE_URL || `${baseAiUrl}/api/v1/clone-voice`;

        const response = await fetch(CLONE_ENGINE_URL, {
            method: 'POST',
            body: formData,
            headers: formData.getHeaders(),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: 'AI Engine error' }));
            return res.status(response.status).json(errorData);
        }

        // The AI engine returns a WAV file
        const audioBuffer = await response.arrayBuffer();
        
        // Return the audio buffer to the frontend
        res.setHeader('Content-Type', 'audio/wav');
        res.send(Buffer.from(audioBuffer));

    } catch (err) {
        console.error('Voice cloning proxy error:', err);
        res.status(500).json({ error: 'Voice cloning service is currently unavailable.' });
    }
});

module.exports = router;
