const express = require('express');
const router = express.Router();
const multer = require('multer');
const { extractTextFromFile, chunkTextForAI } = require('../services/textChunker');
const { BookDraft, VoiceProfile, Book } = require('../models');
const { authenticateToken, isSeller, requireApprovedKYC } = require('../middleware/authMiddleware');
const { main: logger } = require('../utils/logger');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');
const { stitchAndCompressAudio, generateHLSSegments } = require('../services/audioStitcher');

// Mock Serverless GPU URL as per PRD
const GPU_SERVER_URL = process.env.GPU_SERVER_URL || 'https://yourname--quantummint-voice-clone.modal.run';
const GPU_SECRET_TOKEN = process.env.GPU_SECRET_TOKEN || 'YOUR_SECRET_GPU_TOKEN';

// Storage paths
const TEMP_DIR = path.join(process.cwd(), 'uploads');
const BOOKS_DIR = path.join(process.cwd(), 'storage', 'books');

if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });
if (!fs.existsSync(BOOKS_DIR)) fs.mkdirSync(BOOKS_DIR, { recursive: true });

const upload = multer({ 
    dest: TEMP_DIR,
    limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

/**
 * AI Audio Generation from manuscript text and voice sample
 * POST /api/studio/generate
 * 
 * Diagnostics:
 *   - Validates input parameters and file
 *   - Tracks GPU server communication
 *   - Logs audio processing steps
 *   - Captures detailed error information
 */
router.post('/generate', authenticateToken, isSeller, requireApprovedKYC, upload.single('voice_sample'), async (req, res) => {
    const startTime = Date.now();
    const userId = req.user.id;
    const generationId = `${userId}-gen-${Date.now()}`;
    
    try {
        const { manuscript_text, book_id } = req.body;
        const voiceSample = req.file;

        logger.info(`[Studio] Audio generation initiated`, {
            generationId,
            userId,
            bookId: book_id || 'new',
            manuscriptLength: manuscript_text?.length || 0,
            voiceSampleFile: voiceSample?.originalname,
            voiceSampleSize: voiceSample?.size
        });

        // ─── Input Validation ──────────────────────────────────────────────────────────
        if (!manuscript_text || !manuscript_text.trim()) {
            logger.warn(`[Studio] Validation failed: missing or empty manuscript text`, { generationId, userId });
            return res.status(400).json({ 
                error: 'Missing manuscript_text',
                generationId,
                details: 'Manuscript text is required for audio generation.'
            });
        }

        if (!voiceSample) {
            logger.warn(`[Studio] Validation failed: missing voice sample`, { generationId, userId });
            return res.status(400).json({ 
                error: 'Missing voice_sample file',
                generationId,
                details: 'A voice sample audio file is required.'
            });
        }

        // Validate voice sample file type
        const supportedAudioMimes = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/m4a'];
        if (!supportedAudioMimes.includes(voiceSample.mimetype)) {
            logger.warn(`[Studio] Invalid voice sample format: ${voiceSample.mimetype}`, { generationId });
            return res.status(400).json({ 
                error: `Unsupported voice sample format: ${voiceSample.mimetype}`,
                generationId,
                supportedFormats: supportedAudioMimes,
                details: 'Voice sample must be: MP3, WAV, OGG, FLAC, or M4A'
            });
        }

        logger.info(`[Studio] Input validation passed`, { 
            generationId, 
            textLength: manuscript_text.length,
            voiceSampleSize: voiceSample.size 
        });

        // ─── Creator Tier Check ────────────────────────────────────────────────────────
        const { User, Book } = req.app.get('models');
        const creatorCount = await User.count({ where: { role: 'seller' } });
        const isFreeMint = creatorCount <= 100;

        logger.info(`[Studio] Creator tier check`, {
            generationId,
            userId,
            isFreeMint,
            totalCreators: creatorCount
        });

        if (!isFreeMint) {
            logger.info(`[Studio] Standard minting fee applies`, { generationId, userId });
        } else {
            logger.info(`[Studio] Free Mint incentive available`, { generationId, userId });
        }

        // ─── GPU Server Request ────────────────────────────────────────────────────────
        logger.info(`[Studio] Calling GPU server for audio generation`, {
            generationId,
            gpuUrl: GPU_SERVER_URL,
            textLength: manuscript_text.length
        });

        const gpuStartTime = Date.now();
        const formData = new FormData();
        formData.append('text', manuscript_text);
        formData.append('reference_audio', fs.createReadStream(voiceSample.path));

        let gpuResponse;
        try {
            gpuResponse = await axios.post(`${GPU_SERVER_URL}/generate`, formData, {
                headers: {
                    ...formData.getHeaders(),
                    'Authorization': `Bearer ${GPU_SECRET_TOKEN}`
                },
                responseType: 'stream',
                timeout: 300000 // 5 minute timeout for generation
            });
            const gpuDuration = Date.now() - gpuStartTime;
            logger.info(`[Studio] GPU server responded successfully`, {
                generationId,
                duration: gpuDuration,
                statusCode: gpuResponse.status
            });
        } catch (gpuErr) {
            const gpuDuration = Date.now() - gpuStartTime;
            logger.error(`[Studio] GPU server request failed`, {
                generationId,
                error: gpuErr.message,
                statusCode: gpuErr.response?.status,
                responseData: gpuErr.response?.data,
                duration: gpuDuration
            });
            return res.status(503).json({
                error: 'Audio generation service unavailable',
                generationId,
                details: 'The GPU audio generation service is currently unavailable. Please try again later.'
            });
        }

        // ─── Audio Processing ──────────────────────────────────────────────────────────
        logger.info(`[Studio] Processing generated audio`, { generationId });
        const wavPath = path.join(BOOKS_DIR, `gen_${generationId}.wav`);
        const writer = fs.createWriteStream(wavPath);

        gpuResponse.data.pipe(writer);

        writer.on('finish', async () => {
            const audioStartTime = Date.now();
            try {
                logger.info(`[Studio] Audio file saved to disk`, { generationId, wavPath });

                // Clean up temp voice sample
                if (fs.existsSync(voiceSample.path)) {
                    fs.unlinkSync(voiceSample.path);
                    logger.info(`[Studio] Voice sample cleaned up`, { generationId });
                }

                // Convert to Opus and generate HLS segments
                const opusFilename = `book_${book_id || generationId}.opus`;
                const opusPath = await stitchAndCompressAudio([wavPath], opusFilename);
                logger.info(`[Studio] Audio converted to Opus`, { generationId, opusPath });

                if (book_id) {
                    await generateHLSSegments(opusPath, book_id);
                    await Book.update({ 
                        hasAudio: true, 
                        audioUrl: `/storage/hls/${book_id}/index.m3u8` 
                    }, { where: { id: book_id } });
                    logger.info(`[Studio] HLS segments generated and book updated`, {
                        generationId,
                        bookId: book_id,
                        audioUrl: `/storage/hls/${book_id}/index.m3u8`
                    });
                }

                const totalDuration = Date.now() - startTime;
                logger.info(`[Studio] Audio generation completed successfully`, {
                    generationId,
                    bookId: book_id,
                    totalDuration,
                    audioProcessingTime: Date.now() - audioStartTime
                });

                res.status(200).json({ 
                    success: true, 
                    message: "Audio generated and segmented successfully",
                    generationId,
                    audio_url: `/storage/books/${opusFilename}`,
                    diagnostics: {
                        totalTime: totalDuration,
                        textLength: manuscript_text.length
                    }
                });
            } catch (err) {
                logger.error("[Studio] Audio post-processing error", {
                    generationId,
                    error: err.message,
                    stack: err.stack,
                    wavPath
                });
                res.status(500).json({ 
                    error: "Audio post-processing failed",
                    generationId,
                    details: err.message
                });
            }
        });

        writer.on('error', (err) => {
            logger.error(`[Studio] Audio write error`, {
                generationId,
                error: err.message,
                wavPath
            });
            res.status(500).json({
                error: 'Failed to save generated audio',
                generationId,
                details: err.message
            });
        });

    } catch (error) {
        const duration = Date.now() - startTime;
        logger.error("[Studio] Unexpected error in audio generation", {
            generationId,
            userId,
            error: error.message,
            stack: error.stack,
            duration
        });
        res.status(500).json({ 
            error: "Failed to generate audio via AI",
            generationId,
            details: error.message
        });
    }
});

/**
 * Create a custom AI Voice Model
 * POST /api/studio/voice/clone
 */
router.post('/voice/clone', authenticateToken, upload.single('voice_sample'), async (req, res) => {
    try {
        const file = req.file;
        const { voice_name } = req.body;

        if (!file) {
            return res.status(400).json({ error: 'No voice sample uploaded' });
        }

        // In a real scenario, we would forward this to the GPU server
        // logger.info(`Forwarding voice sample to GPU server: ${GPU_SERVER_URL}/clone`);
        // const gpuResponse = await axios.post(`${GPU_SERVER_URL}/clone`, file.buffer, { ... });
        
        // Mocking successful creation
        const voiceProfile = await VoiceProfile.create({
            educatorId: req.user.id,
            name: voice_name || 'My Custom Voice',
            provider: 'coqui-xtts',
            providerVoiceId: `cloned-${Date.now()}`,
            status: 'active'
        });

        res.status(200).json({
            success: true,
            message: "Voice model created successfully",
            voice_model_id: voiceProfile.id
        });

    } catch (error) {
        logger.error("Voice cloning error:", error);
        res.status(500).json({ error: "Failed to clone voice" });
    }
});

/**
 * Generate Audiobook from Text
 * POST /api/studio/book/generate
 */
router.post('/book/generate', authenticateToken, async (req, res) => {
    try {
        const { manuscript_text, voice_model_id } = req.body;

        if (!manuscript_text || !voice_model_id) {
            return res.status(400).json({ error: 'Missing manuscript_text or voice_model_id' });
        }

        // Forward generation request to GPU server
        // axios.post(`${GPU_SERVER_URL}/generate`, { text: manuscript_text, voice_id: voice_model_id });

        res.status(202).json({
            success: true,
            message: "Generation started. Audio will be compressed to Opus and available shortly."
        });

    } catch (error) {
        logger.error("Audiobook generation error:", error);
        res.status(500).json({ error: "Failed to start generation" });
    }
});

/**
 * Processes a manuscript (PDF/TXT/DOCX), cleans text, and chunks it for AI voice generation.
 * POST /api/studio/process-manuscript
 * 
 * Diagnostics:
 *   - Validates file type and size
 *   - Logs text extraction metrics
 *   - Tracks chunking process
 *   - Captures detailed error information for debugging
 */
router.post('/process-manuscript', authenticateToken, upload.single('manuscript'), async (req, res) => {
    const startTime = Date.now();
    const userId = req.user.id;
    const uploadId = `${userId}-${Date.now()}`;
    
    try {
        const file = req.file;
        const { draftId, title } = req.body;
        
        // ─── Validation ────────────────────────────────────────────────────────────
        logger.info(`[Studio] Upload initiated: uploadId=${uploadId}, userId=${userId}`, {
            uploadId,
            userId,
            draftId: draftId || 'new',
            fileName: file?.originalname,
            fileSize: file?.size,
            mimeType: file?.mimetype
        });

        if (!file) {
            const errMsg = 'No manuscript file uploaded (req.file is missing)';
            logger.warn(`[Studio] Validation failed: ${errMsg}`, { uploadId });
            return res.status(400).json({ 
                error: errMsg,
                uploadId,
                details: 'Please select a PDF, TXT, or DOCX file to upload.'
            });
        }

        // Validate file type
        const supportedMimes = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        if (!supportedMimes.includes(file.mimetype)) {
            const errMsg = `Unsupported file type: ${file.mimetype}`;
            logger.warn(`[Studio] Invalid MIME type: ${errMsg}`, { uploadId, mimeType: file.mimetype });
            return res.status(400).json({ 
                error: errMsg,
                uploadId,
                supportedTypes: ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
                details: 'Supported formats: PDF, TXT, DOCX'
            });
        }

        // Validate file size (max 10MB)
        const maxSize = 10 * 1024 * 1024;
        if (file.size > maxSize) {
            const errMsg = `File too large: ${(file.size / 1024 / 1024).toFixed(2)}MB (max 10MB)`;
            logger.warn(`[Studio] File size exceeded: ${errMsg}`, { uploadId, fileSize: file.size });
            return res.status(413).json({ 
                error: errMsg,
                uploadId,
                maxSize: maxSize,
                details: 'File must be under 10MB'
            });
        }

        logger.info(`[Studio] File validation passed`, { uploadId, fileSize: file.size, mimeType: file.mimetype });

        // ─── Text Extraction ───────────────────────────────────────────────────────────
        logger.info(`[Studio] Starting text extraction`, { uploadId, filePath: file.path });
        const extractStartTime = Date.now();
        
        let rawText;
        try {
            rawText = await extractTextFromFile(file.path, file.mimetype);
        } catch (extractErr) {
            const errMsg = `Text extraction failed: ${extractErr.message}`;
            logger.error(`[Studio] Extraction error: ${errMsg}`, {
                uploadId,
                error: extractErr.message,
                stack: extractErr.stack,
                filePath: file.path,
                mimeType: file.mimetype
            });
            return res.status(500).json({ 
                error: errMsg,
                uploadId,
                details: 'Could not extract text from file. The file may be corrupted or in an unsupported format.'
            });
        }

        const extractDuration = Date.now() - extractStartTime;
        logger.info(`[Studio] Text extraction completed`, {
            uploadId,
            duration: extractDuration,
            textLength: rawText?.length || 0,
            charCount: rawText?.length || 0
        });

        // Validate extracted text
        if (!rawText || rawText.trim().length === 0) {
            const errMsg = 'Extracted text is empty';
            logger.warn(`[Studio] Empty text extracted: ${errMsg}`, { uploadId, filePath: file.path });
            return res.status(422).json({ 
                error: errMsg,
                uploadId,
                details: 'The file appears to be empty or contains no readable text.'
            });
        }

        // ─── Text Chunking ────────────────────────────────────────────────────────────
        logger.info(`[Studio] Starting text chunking`, { uploadId, textLength: rawText.length });
        const chunkStartTime = Date.now();
        
        let textChunks;
        try {
            textChunks = chunkTextForAI(rawText);
        } catch (chunkErr) {
            const errMsg = `Text chunking failed: ${chunkErr.message}`;
            logger.error(`[Studio] Chunking error: ${errMsg}`, {
                uploadId,
                error: chunkErr.message,
                stack: chunkErr.stack,
                textLength: rawText.length
            });
            return res.status(500).json({ 
                error: errMsg,
                uploadId,
                details: 'Could not chunk text for processing.'
            });
        }

        const chunkDuration = Date.now() - chunkStartTime;
        logger.info(`[Studio] Text chunking completed`, {
            uploadId,
            duration: chunkDuration,
            totalChunks: textChunks.length,
            avgChunkSize: Math.round(rawText.length / textChunks.length),
            chunkSizes: textChunks.map(c => c.length)
        });

        // ─── Draft Creation/Update ────────────────────────────────────────────────────────
        logger.info(`[Studio] Creating/updating draft`, { uploadId, draftId: draftId || 'new' });
        const draftStartTime = Date.now();
        
        const pages = textChunks.map((chunk, index) => ({
            id: `chunk-${uploadId}-${index}`,
            title: `Chunk ${index + 1}`,
            rawText: chunk,
            segments: []
        }));

        let draft;
        try {
            if (draftId) {
                draft = await BookDraft.findOne({ where: { id: draftId, userId } });
                if (!draft) {
                    const errMsg = `Draft not found: ${draftId}`;
                    logger.warn(`[Studio] Draft lookup failed: ${errMsg}`, { uploadId, draftId, userId });
                    return res.status(404).json({ 
                        error: errMsg,
                        uploadId,
                        details: 'The draft you are trying to update does not exist or belongs to another user.'
                    });
                }
                
                await draft.update({
                    pages: pages,
                    lastSavedAt: new Date()
                });
                logger.info(`[Studio] Draft updated successfully`, { uploadId, draftId, pageCount: pages.length });
            } else {
                draft = await BookDraft.create({
                    userId,
                    title: title || file.originalname.split('.')[0] || 'New Manuscript',
                    metadata: {
                        sourceFile: file.originalname,
                        processedAt: new Date().toISOString(),
                        uploadId: uploadId,
                        originalFileSize: file.size,
                        extractedTextLength: rawText.length
                    },
                    pages: pages,
                    lastSavedAt: new Date()
                });
                logger.info(`[Studio] New draft created successfully`, { uploadId, draftId: draft.id, pageCount: pages.length });
            }
        } catch (dbErr) {
            const errMsg = `Database operation failed: ${dbErr.message}`;
            logger.error(`[Studio] Database error: ${errMsg}`, {
                uploadId,
                error: dbErr.message,
                stack: dbErr.stack,
                draftId,
                userId
            });
            return res.status(500).json({ 
                error: errMsg,
                uploadId,
                details: 'Could not save the manuscript draft. Please try again.'
            });
        }

        const draftDuration = Date.now() - draftStartTime;

        // ─── Cleanup ───────────────────────────────────────────────────────────────────────
        try {
            if (req.file && fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
                logger.info(`[Studio] Temporary file cleaned up`, { uploadId, filePath: req.file.path });
            }
        } catch (cleanupErr) {
            logger.warn(`[Studio] Cleanup warning: ${cleanupErr.message}`, { uploadId, filePath: req.file.path });
        }

        // ─── Success Response ────────────────────────────────────────────────────────────
        const totalDuration = Date.now() - startTime;
        logger.info(`[Studio] Upload completed successfully`, {
            uploadId,
            draftId: draft.id,
            totalDuration,
            extractDuration,
            chunkDuration,
            draftDuration,
            totalChunks: textChunks.length,
            totalTextLength: rawText.length
        });

        res.status(200).json({
            success: true,
            message: "Manuscript processed successfully",
            uploadId,
            draftId: draft.id,
            total_chunks: textChunks.length,
            preview: textChunks.slice(0, 3),
            diagnostics: {
                totalProcessingTime: totalDuration,
                extractionTime: extractDuration,
                chunkingTime: chunkDuration,
                databaseTime: draftDuration,
                textLength: rawText.length,
                avgChunkSize: Math.round(rawText.length / textChunks.length)
            }
        });

    } catch (error) {
        const duration = Date.now() - startTime;
        logger.error(`[Studio] Unexpected error in manuscript processing`, {
            uploadId,
            error: error.message,
            stack: error.stack,
            duration,
            userId,
            draftId: req.body?.draftId
        });
        
        res.status(500).json({ 
            error: error.message || "Failed to process manuscript",
            uploadId,
            details: 'An unexpected error occurred. Please check the file and try again.',
            diagnostics: {
                processingTime: duration
            }
        });
    }
});

module.exports = router;
