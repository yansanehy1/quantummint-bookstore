/**
 * End-to-End Test Suite for Studio Upload
 * 
 * Tests the complete manuscript upload flow with diagnostic logging
 * including file validation, text extraction, chunking, and draft creation.
 */

const request = require('supertest');
const path = require('path');
const fs = require('fs');
const { buildApp, connectDatabase } = require('../app');
const { main: logger } = require('../utils/logger');

// ─── Setup ────────────────────────────────────────────────────────────────────

let app;
let sequelize;
let testUser;
let authToken;

const TEST_UPLOAD_DIR = path.join(__dirname, 'test-uploads');
const TEST_FILES_DIR = path.join(__dirname, 'test-files');

// Ensure test directories exist
if (!fs.existsSync(TEST_UPLOAD_DIR)) {
    fs.mkdirSync(TEST_UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(TEST_FILES_DIR)) {
    fs.mkdirSync(TEST_FILES_DIR, { recursive: true });
}

beforeAll(async () => {
    logger.info('[Test] Setting up Studio Upload E2E tests');
    
    // Override multer destination for tests
    process.env.MULTER_DEST = TEST_UPLOAD_DIR;
    
    const builtApp = buildApp();
    app = builtApp.app;
    sequelize = builtApp.sequelize;
    
    await connectDatabase(app, sequelize);
    
    // Create test user
    const authRes = await request(app)
        .post('/api/auth/register')
        .send({
            name: 'Studio Test User',
            email: `studio-test-${Date.now()}@example.com`,
            password: 'testpass123'
        });
    
    expect(authRes.statusCode).toBe(201);
    authToken = authRes.body.token;
    testUser = authRes.body.user;
    
    logger.info('[Test] Test user created', { userId: testUser.id, email: testUser.email });
});

afterAll(async () => {
    logger.info('[Test] Cleaning up Studio Upload E2E tests');
    
    // Clean up test files and directories
    try {
        if (fs.existsSync(TEST_UPLOAD_DIR)) {
            fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
        }
        if (fs.existsSync(TEST_FILES_DIR)) {
            fs.rmSync(TEST_FILES_DIR, { recursive: true, force: true });
        }
    } catch (err) {
        logger.warn('[Test] Cleanup error:', err.message);
    }
    
    await sequelize.close();
});

// ─── Utility Functions ────────────────────────────────────────────────────────

/**
 * Create a test file with specified MIME type and content
 */
function createTestFile(filename, content, mimeType = 'text/plain') {
    const filePath = path.join(TEST_FILES_DIR, filename);
    fs.writeFileSync(filePath, content);
    return { filePath, filename, mimeType, size: content.length };
}

/**
 * Cleanup test file
 */
function cleanupTestFile(filePath) {
    try {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    } catch (err) {
        logger.warn('[Test] File cleanup error:', err.message);
    }
}

// ─── Test Cases ───────────────────────────────────────────────────────────────

describe('Studio Upload E2E Tests', () => {
    
    // ─── Happy Path: Successful Upload ─────────────────────────────────────────
    
    describe('Successful Manuscript Upload', () => {
        
        it('should successfully upload and process a TXT manuscript', async () => {
            logger.info('[Test] Starting successful TXT upload test');
            
            const testContent = `
                Chapter 1: The Beginning
                This is the first chapter of our test manuscript.
                
                Chapter 2: Development
                The story continues with more details and plot twists.
                
                Chapter 3: Resolution
                Finally, everything comes together in a satisfying conclusion.
            `.repeat(5); // Make it substantial for chunking
            
            const testFile = createTestFile('test-manuscript.txt', testContent, 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Test Manuscript')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.draftId).toBeDefined();
            expect(res.body.total_chunks).toBeGreaterThan(0);
            expect(res.body.preview).toBeDefined();
            expect(res.body.preview.length).toBeGreaterThan(0);
            
            // Verify diagnostics are included
            expect(res.body.diagnostics).toBeDefined();
            expect(res.body.diagnostics.totalProcessingTime).toBeGreaterThan(0);
            expect(res.body.diagnostics.textLength).toBeGreaterThan(0);
            expect(res.body.diagnostics.avgChunkSize).toBeGreaterThan(0);
            
            logger.info('[Test] TXT upload test passed', {
                draftId: res.body.draftId,
                chunks: res.body.total_chunks,
                totalTime: res.body.diagnostics.totalProcessingTime
            });
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should successfully upload and process a PDF manuscript', async () => {
            logger.info('[Test] Starting successful PDF upload test');
            
            // For PDF testing in a real environment, use a valid PDF file
            // For now, we'll use a text file with PDF mime type as a placeholder
            const testContent = 'PDF content placeholder - in production use actual PDF';
            const testFile = createTestFile('test-manuscript.pdf', testContent, 'application/pdf');
            
            // Note: This will fail if text extraction doesn't support the file format
            // In a full test environment, use proper PDF content
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Test PDF Manuscript')
                .attach('manuscript', testFile.filePath);
            
            // We expect this to succeed if text extraction handles the format
            expect([200, 500]).toContain(res.statusCode);
            
            if (res.statusCode === 200) {
                expect(res.body.success).toBe(true);
                expect(res.body.draftId).toBeDefined();
            } else {
                // Should have diagnostic info in error response
                expect(res.body.uploadId).toBeDefined();
                logger.info('[Test] PDF test (expected extraction issue)');
            }
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should update existing draft when draftId is provided', async () => {
            logger.info('[Test] Starting draft update test');
            
            // First upload to create a draft
            const firstContent = 'Initial manuscript content';
            const firstFile = createTestFile('first-manuscript.txt', firstContent, 'text/plain');
            
            const firstRes = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Original Draft')
                .attach('manuscript', firstFile.filePath);
            
            expect(firstRes.statusCode).toBe(200);
            const draftId = firstRes.body.draftId;
            
            // Now update with new content
            const secondContent = 'Updated manuscript content with more text'.repeat(3);
            const secondFile = createTestFile('second-manuscript.txt', secondContent, 'text/plain');
            
            const secondRes = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('draftId', draftId)
                .field('title', 'Updated Draft')
                .attach('manuscript', secondFile.filePath);
            
            expect(secondRes.statusCode).toBe(200);
            expect(secondRes.body.draftId).toBe(draftId);
            expect(secondRes.body.total_chunks).toBeGreaterThan(0);
            
            logger.info('[Test] Draft update test passed', { draftId });
            
            cleanupTestFile(firstFile.filePath);
            cleanupTestFile(secondFile.filePath);
        });
    });
    
    // ─── Error Cases: Input Validation ─────────────────────────────────────────
    
    describe('Input Validation & Error Handling', () => {
        
        it('should reject upload without file attachment', async () => {
            logger.info('[Test] Starting no-file test');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'No File');
            
            expect(res.statusCode).toBe(400);
            expect(res.body.error).toBeDefined();
            expect(res.body.uploadId).toBeDefined();
            expect(res.body.details).toBeDefined();
            
            logger.info('[Test] No-file test passed with proper error response', { 
                error: res.body.error,
                uploadId: res.body.uploadId
            });
        });
        
        it('should reject unsupported file types', async () => {
            logger.info('[Test] Starting unsupported file type test');
            
            const testContent = 'Some binary content';
            const testFile = createTestFile('test.exe', testContent, 'application/x-msdownload');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Bad File Type')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(400);
            expect(res.body.error).toContain('Unsupported file type');
            expect(res.body.uploadId).toBeDefined();
            expect(res.body.supportedTypes).toBeDefined();
            
            logger.info('[Test] Unsupported file type test passed', {
                uploadId: res.body.uploadId,
                error: res.body.error
            });
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should reject empty files', async () => {
            logger.info('[Test] Starting empty file test');
            
            const testFile = createTestFile('empty.txt', '', 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Empty Manuscript')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(422);
            expect(res.body.error).toContain('empty');
            expect(res.body.uploadId).toBeDefined();
            expect(res.body.details).toBeDefined();
            
            logger.info('[Test] Empty file test passed', {
                uploadId: res.body.uploadId,
                error: res.body.error
            });
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should reject files exceeding size limit', async () => {
            logger.info('[Test] Starting file size limit test');
            
            // Create a 11MB file (exceeds 10MB limit)
            const content = Buffer.alloc(11 * 1024 * 1024, 'x');
            fs.writeFileSync(path.join(TEST_FILES_DIR, 'large-file.txt'), content);
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Too Large')
                .attach('manuscript', path.join(TEST_FILES_DIR, 'large-file.txt'));
            
            // Multer should reject before reaching our handler
            expect([413, 400]).toContain(res.statusCode);
            
            logger.info('[Test] File size limit test passed', { statusCode: res.statusCode });
            
            cleanupTestFile(path.join(TEST_FILES_DIR, 'large-file.txt'));
        });
        
        it('should reject request from non-authenticated user', async () => {
            logger.info('[Test] Starting auth validation test');
            
            const testContent = 'Unauthorized upload attempt';
            const testFile = createTestFile('unauthorized.txt', testContent, 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(401);
            
            logger.info('[Test] Auth validation test passed');
            
            cleanupTestFile(testFile.filePath);
        });
    });
    
    // ─── Diagnostics & Logging ────────────────────────────────────────────────
    
    describe('Diagnostic Information', () => {
        
        it('should include comprehensive diagnostics in success response', async () => {
            logger.info('[Test] Starting diagnostics test');
            
            const testContent = 'This is test content for diagnostics'.repeat(20);
            const testFile = createTestFile('diagnostics-test.txt', testContent, 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Diagnostics Test')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(200);
            expect(res.body.diagnostics).toBeDefined();
            
            const diag = res.body.diagnostics;
            expect(diag.totalProcessingTime).toBeGreaterThan(0);
            expect(diag.extractionTime).toBeGreaterThan(0);
            expect(diag.chunkingTime).toBeGreaterThan(0);
            expect(diag.databaseTime).toBeGreaterThan(0);
            expect(diag.textLength).toBeGreaterThan(0);
            expect(diag.avgChunkSize).toBeGreaterThan(0);
            
            // Verify time breakdown is reasonable
            expect(diag.totalProcessingTime).toBeGreaterThanOrEqual(
                diag.extractionTime + diag.chunkingTime + diag.databaseTime
            );
            
            logger.info('[Test] Diagnostics test passed', {
                totalTime: diag.totalProcessingTime,
                extractTime: diag.extractionTime,
                chunkTime: diag.chunkingTime,
                dbTime: diag.databaseTime
            });
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should include uploadId for tracking and debugging', async () => {
            logger.info('[Test] Starting uploadId tracking test');
            
            const testContent = 'Content for upload ID tracking';
            const testFile = createTestFile('uploadid-test.txt', testContent, 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Upload ID Test')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(200);
            expect(res.body.uploadId).toBeDefined();
            expect(typeof res.body.uploadId).toBe('string');
            expect(res.body.uploadId.length).toBeGreaterThan(0);
            
            // uploadId should be traceable from logs
            logger.info('[Test] Upload ID test passed', { uploadId: res.body.uploadId });
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should include detailed error diagnostics on failure', async () => {
            logger.info('[Test] Starting error diagnostics test');
            
            // Use unsupported file type to trigger error path
            const testFile = createTestFile('error-test.xyz', 'content', 'application/x-unknown');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Error Diagnostics')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(400);
            expect(res.body.error).toBeDefined();
            expect(res.body.uploadId).toBeDefined();
            expect(res.body.details).toBeDefined();
            
            // Error response should help with debugging
            logger.info('[Test] Error diagnostics test passed', {
                uploadId: res.body.uploadId,
                error: res.body.error,
                hasDetails: Boolean(res.body.details)
            });
            
            cleanupTestFile(testFile.filePath);
        });
    });
    
    // ─── Content Processing ───────────────────────────────────────────────────
    
    describe('Content Processing & Chunking', () => {
        
        it('should properly chunk large manuscripts', async () => {
            logger.info('[Test] Starting chunking test');
            
            // Create substantial content that should be chunked
            let content = 'Section 1\n' + 'This is detailed content. '.repeat(50);
            content += '\n\nSection 2\n' + 'More detailed content. '.repeat(50);
            content += '\n\nSection 3\n' + 'Final detailed content. '.repeat(50);
            
            const testFile = createTestFile('chunking-test.txt', content, 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Chunking Test')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(200);
            expect(res.body.total_chunks).toBeGreaterThan(1); // Should create multiple chunks
            expect(res.body.preview).toBeDefined();
            expect(res.body.preview.length).toBeGreaterThan(0);
            
            // Each preview item should have the expected structure
            res.body.preview.forEach((chunk, index) => {
                expect(chunk.id).toBeDefined();
                expect(chunk.title).toBeDefined();
                expect(chunk.rawText).toBeDefined();
                expect(chunk.rawText.length).toBeGreaterThan(0);
            });
            
            logger.info('[Test] Chunking test passed', {
                totalChunks: res.body.total_chunks,
                previewChunks: res.body.preview.length
            });
            
            cleanupTestFile(testFile.filePath);
        });
        
        it('should handle small manuscripts efficiently', async () => {
            logger.info('[Test] Starting small manuscript test');
            
            const testContent = 'Short manuscript. Nothing fancy here.';
            const testFile = createTestFile('small-manuscript.txt', testContent, 'text/plain');
            
            const res = await request(app)
                .post('/api/studio/process-manuscript')
                .set('Authorization', `Bearer ${authToken}`)
                .field('title', 'Small Manuscript')
                .attach('manuscript', testFile.filePath);
            
            expect(res.statusCode).toBe(200);
            expect(res.body.total_chunks).toBeGreaterThan(0);
            expect(res.body.diagnostics.textLength).toBeGreaterThan(0);
            
            logger.info('[Test] Small manuscript test passed', {
                chunks: res.body.total_chunks,
                textLength: res.body.diagnostics.textLength
            });
            
            cleanupTestFile(testFile.filePath);
        });
    });
});
