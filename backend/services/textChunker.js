const fs = require('fs');
const pdf = require('pdf-parse');
const mammoth = require('mammoth');

// The maximum characters to send to the AI at one time.
// 400-500 is the sweet spot for XTTSv2 to maintain context without crashing.
const MAX_CHUNK_LENGTH = 450;

/**
 * Extracts text from an uploaded file (PDF, TXT, or DOCX)
 * @param {string|Buffer} source - File path or buffer
 * @param {string} mimeType - MIME type of the file
 */
async function extractTextFromFile(source, mimeType) {
    try {
        let rawText = '';

        if (mimeType === 'application/pdf') {
            const dataBuffer = Buffer.isBuffer(source) ? source : fs.readFileSync(source);
            const pdfData = await pdf(dataBuffer);
            rawText = pdfData.text;
        } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
            const dataBuffer = Buffer.isBuffer(source) ? source : fs.readFileSync(source);
            const result = await mammoth.extractRawText({ buffer: dataBuffer });
            rawText = result.value;
        } else if (mimeType === 'text/plain') {
            rawText = Buffer.isBuffer(source) ? source.toString('utf8') : fs.readFileSync(source, 'utf8');
        } else {
            throw new Error('Unsupported file type. Please upload PDF, TXT or DOCX.');
        }

        return cleanExtractedText(rawText);
    } catch (error) {
        console.error("Error extracting text:", error);
        throw error;
    }
}

/**
 * Cleans up messy PDF formatting, removes excessive spaces and page numbers
 */
function cleanExtractedText(text) {
    return text
        .replace(/\r\n/g, '\n') // Normalize line breaks
        .replace(/\n{3,}/g, '\n\n') // Reduce multiple blank lines to just two
        .replace(/Page \d+/gi, '') // Remove "Page 1", "Page 2", etc.
        .replace(/[^\S\r\n]+/g, ' ') // Replace multiple spaces with a single space
        .trim();
}

/**
 * Intelligently splits text into chunks for the AI Voice API.
 * It tries to split by paragraphs first, then by sentences if a paragraph is too long.
 */
function chunkTextForAI(text) {
    const chunks = [];
    
    // 1. First, split the text into paragraphs
    const paragraphs = text.split('\n\n');

    for (let paragraph of paragraphs) {
        paragraph = paragraph.trim();
        if (!paragraph) continue;

        // 2. If the paragraph is short enough, add it as a single chunk
        if (paragraph.length <= MAX_CHUNK_LENGTH) {
            chunks.push(paragraph);
        }
        // 3. If the paragraph is too long, split it by sentences
        else {
            // Regex matches punctuation (. ! ?) followed by a space or end of string
            const sentences = paragraph.match(/[^.!?]+[.!?]+(?:\s|$)/g) || [paragraph];
            
            let currentChunk = '';

            for (let sentence of sentences) {
                sentence = sentence.trim();
                
                // If adding this sentence exceeds the limit, push the current chunk and start a new one
                if ((currentChunk.length + sentence.length + 1) > MAX_CHUNK_LENGTH) {
                    if (currentChunk) chunks.push(currentChunk.trim());
                    currentChunk = sentence;
                } else {
                    currentChunk += (currentChunk ? ' ' : '') + sentence;
                }
            }
            
            // Push any remaining text in the current chunk
            if (currentChunk) {
                chunks.push(currentChunk.trim());
            }
        }
    }

    return chunks;
}

module.exports = {
    extractTextFromFile,
    chunkTextForAI
};
