const fs = require('fs');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const { spawn } = require('child_process');
const { main: logger } = require('../utils/logger');

// Strict regexes for security validation of identifiers used in filesystem paths.
const BOOK_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const STORAGE_BASE = path.resolve(process.cwd(), 'storage');
const TEMP_BASE = path.resolve(process.cwd(), 'temp');

function isInsideBase(targetPath, basePath) {
    const resolved = path.resolve(targetPath);
    return resolved === basePath || resolved.startsWith(basePath + path.sep);
}

function sanitizeOutputFilename(name) {
    // Whitelist allowed chars and collapse path separators
    const clean = String(name).replace(/[^A-Za-z0-9._-]/g, '_');
    const basename = path.basename(clean);
    // Prevent extension escape
    return basename || `output_${Date.now()}.opus`;
}

/**
 * Stitches multiple audio chunks into a single compressed Opus file.
 * @param {Array<string>} chunkPaths - Array of file paths (e.g., ['chunk1.wav', 'chunk2.wav'])
 * @param {string} outputFilename - The final book filename (e.g., 'book_abc_master.opus')
 * @param {object} [opts] - Optional context: { bookId }
 */
async function stitchAndCompressAudio(chunkPaths, outputFilename, opts = {}) {
    return new Promise((resolve, reject) => {
        // 1. Validate bookId if provided (used later for the HLS output folder names)
        if (opts.bookId !== undefined && !BOOK_ID_RE.test(String(opts.bookId))) {
            return reject(new Error('Invalid bookId identifier'));
        }

        // 2. Sanitize output filename and ensure paths stay inside storage base.
        const safeOutputFilename = sanitizeOutputFilename(outputFilename);
        const outputDir = path.join(STORAGE_BASE, 'books');
        const outputPath = path.resolve(outputDir, safeOutputFilename);
        if (!isInsideBase(outputPath, STORAGE_BASE)) {
            return reject(new Error('Output path escapes storage directory'));
        }

        // 3. Chunk paths: ensure each one is inside temp storage base (defense against path traversal)
        if (!Array.isArray(chunkPaths) || chunkPaths.length === 0) {
            return reject(new Error('chunkPaths must be a non-empty array'));
        }
        for (const p of chunkPaths) {
            if (typeof p !== 'string') return reject(new Error('Invalid chunk path type'));
            const resolved = path.resolve(p);
            if (!isInsideBase(resolved, TEMP_BASE) && !isInsideBase(resolved, STORAGE_BASE)) {
                return reject(new Error('Chunk path escapes allowed directories'));
            }
            if (!fs.existsSync(resolved)) {
                    return reject(new Error(`Chunk file not found: ${p}`));
                }
        }

        const listFilePath = path.join(TEMP_BASE, `concat_list_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`);

        // Ensure directories exist
        if (!fs.existsSync(TEMP_BASE)) {
            fs.mkdirSync(TEMP_BASE, { recursive: true });
        }
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        // 4. Create a text file listing all the chunks in order for FFmpeg concat demuxer.
        // Each line is file '...' and we escape single-quote chars in paths.
        const esc = (s) => s.replace(/'/g, "'\\''");
        const fileContent = chunkPaths.map(p => `file '${esc(path.resolve(p).replace(/\\/g, '/'))}'`).join('\n');
        fs.writeFileSync(listFilePath, fileContent, { mode: 0o600 });

        logger.info(`Stitching ${chunkPaths.length} audio chunks into ${safeOutputFilename}`);

        // 2. The FFmpeg Command using fluent-ffmpeg
        ffmpeg()
            .input(listFilePath)
            .inputOptions(['-f concat', '-safe 0'])
            .audioCodec('libopus')
            .audioBitrate('32k')
            .outputOptions(['-vbr on'])
            .on('start', (commandLine) => {
                logger.info('Spawned FFmpeg with command: ' + commandLine);
            })
            .on('error', (err) => {
                // Clean up the temporary text file
                if (fs.existsSync(listFilePath)) fs.unlinkSync(listFilePath);
                logger.error(`FFmpeg Error: ${err.message}`);
                reject(err);
            })
            .on('end', () => {
                // Clean up the temporary text file
                if (fs.existsSync(listFilePath)) fs.unlinkSync(listFilePath);

                // 3. Clean up the original uncompressed .wav chunks to save server space
                chunkPaths.forEach(chunk => {
                    if (fs.existsSync(chunk)) {
                        try {
                            fs.unlinkSync(chunk);
                        } catch (e) {
                            logger.warn(`Failed to delete chunk ${chunk}: ${e.message}`);
                        }
                    }
                });

                logger.info(`Successfully stitched and compressed to: ${outputPath}`);
                resolve(outputPath);
            })
            .save(outputPath);
    });
}

/**
 * Stitches multiple audio chunks into HLS (HTTP Live Streaming) segments with encryption.
 * Uses child_process.spawn with an argv array (NEVER shell string interpolation) to avoid command injection.
 * @param {string} inputPath - The stitched Opus/MP3 file
 * @param {string} bookId - ID of the book for pathing
 */
async function generateHLSSegments(inputPath, bookId) {
    return new Promise((resolve, reject) => {
        if (!BOOK_ID_RE.test(String(bookId))) {
            return reject(new Error('Invalid bookId identifier'));
        }

        // Resolve input and output paths and ensure they remain inside approved base directories.
        const resolvedInput = path.resolve(inputPath);
        if (!isInsideBase(resolvedInput, STORAGE_BASE) && !isInsideBase(resolvedInput, TEMP_BASE)) {
            return reject(new Error('inputPath escapes allowed directories'));
        }
        if (!fs.existsSync(resolvedInput)) {
            return reject(new Error(`HLS input file not found: ${inputPath}`));
        }

        const baseDir = path.join(STORAGE_BASE, 'hls');
        const outputDir = path.resolve(baseDir, String(bookId));
        if (!outputDir.startsWith(baseDir + path.sep)) {
            return reject(new Error('HLS output directory escapes hls storage base'));
        }

        const playlistPath = path.join(outputDir, 'index.m3u8');
        const segmentPattern = path.join(outputDir, 'seg%03d.ts');
        const keyPath = path.join(outputDir, 'enc.key');
        const keyInfoPath = path.join(outputDir, 'enc.keyinfo');

        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }

        // 1. Generate a random encryption key (16 bytes)
        const key = require('crypto').randomBytes(16);
        fs.writeFileSync(keyPath, key, { mode: 0o600 });

        // 2. Create the key info file for FFmpeg
        const keyUri = `/api/player/keys/${bookId}/enc.key`;
        fs.writeFileSync(keyInfoPath, `${keyUri}\n${keyPath}\n`, { mode: 0o600 });

        // 3. Spawn FFmpeg directly via argv array — no shell, so no shell metachar injection.
        const hlsArgs = [
            '-i', resolvedInput,
            '-c', 'copy',
            '-hls_time', '10',
            '-hls_list_size', '0',
            '-hls_segment_filename', segmentPattern,
            '-hls_key_info_file', keyInfoPath,
            playlistPath,
        ];

        logger.info(`Generating HLS segments for book ${bookId}`);

        try {
            const cp = spawn('ffmpeg', hlsArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
            const stderrChunks = [];
            cp.stderr.on('data', (c) => stderrChunks.push(c));
            cp.on('error', (err) => {
                logger.error(`[HLS] Failed to spawn ffmpeg: ${err.message}`);
                reject(err);
            });
            cp.on('close', (code) => {
                if (code !== 0) {
                    const msg = Buffer.concat(stderrChunks).toString('utf8').slice(-800);
                    logger.error(`[HLS] ffmpeg exited with code ${code}. stderr: ${msg}`);
                    return reject(new Error(`HLS generation failed (code ${code})`));
                }
                logger.info(`HLS segments generated successfully at: ${playlistPath}`);
                resolve(playlistPath);
            });
        } catch (err) {
            reject(err);
        }
    });
}

module.exports = { stitchAndCompressAudio, generateHLSSegments };
