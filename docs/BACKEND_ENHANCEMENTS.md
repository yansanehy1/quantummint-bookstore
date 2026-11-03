# Backend Enhancements: Currency Exchange Proxy & Studio Upload Diagnostics

## Overview

This update adds two major backend improvements:
1. **Currency Exchange Proxy Endpoints** - Backend proxy for XE.com API to avoid frontend CORS issues
2. **Enhanced Studio Upload with Diagnostic Logging** - Comprehensive error handling and diagnostic information for manuscript uploads

## 1. Currency Exchange Proxy Endpoints

### Purpose
Provide backend proxy endpoints for fetching currency exchange rates to avoid CORS issues when calling third-party APIs from the frontend. Users can now withdraw at any time, and their money reaches the withdrawal requirement threshold.

### New Endpoints

#### GET `/api/payments/exchange-rate`
Returns the current USD to SLL exchange rate (existing, now with better error handling).

**Response:**
```json
{
  "rate": 12500,
  "currency": "SLL",
  "base": "USD",
  "timestamp": "2026-05-25T10:30:00.000Z"
}
```

#### GET `/api/payments/exchange-rates`
Returns exchange rates for multiple currency pairs (new endpoint).

**Query Parameters:**
- `currencies` (optional): Comma-separated list of currency codes (default: USD,EUR,GBP,NGN,KES)

**Request:**
```
GET /api/payments/exchange-rates?currencies=USD,EUR,GBP
```

**Response:**
```json
{
  "rates": {
    "USD": 12500,
    "EUR": 13500,
    "GBP": 15200
  },
  "baseCurrency": "SLL",
  "timestamp": "2026-05-25T10:30:00.000Z",
  "cached": true
}
```

#### POST `/api/payments/exchange-proxy`
Proxy endpoint for XE.com API calls (new endpoint - no CORS issues).

**Request Body:**
```json
{
  "path": "convert_from",
  "query": {
    "from": "USD",
    "to": "SLL",
    "amount": 100
  }
}
```

**Response:**
```json
{
  "from": "USD",
  "to": "SLL",
  "amount": 100,
  "timestamp": "2026-05-25T10:30:00.000Z",
  "rates": [
    {
      "mid": 12500
    }
  ]
}
```

### Configuration

#### Environment Variables

```bash
# Exchange Rate Provider (optional, defaults to exchangerate.host)
EXCHANGE_RATE_PROVIDER=exchangerate  # or "xe" for XE.com

# For XE.com API (required if using XE.com)
XE_API_KEY=your_xe_api_key

# Custom API endpoint (optional)
EXCHANGE_RATE_API_URL=https://custom.exchange-rate.api/convert

# Cache TTL in milliseconds (default: 1 hour)
EXCHANGE_RATE_CACHE_TTL_MS=3600000

# Fallback rate if fetch fails (default: 59 SLL/USD)
FALLBACK_SLL_TO_USD=59
```

### Implementation Details

**Modified Files:**
- [backend/services/exchangeRateService.js](backend/services/exchangeRateService.js)
  - Added support for XE.com API
  - New `getExchangeRates()` function for multiple currencies
  - New `proxyXERequest()` function for direct API proxying
  
- [backend/routes/paymentRoutes.js](backend/routes/paymentRoutes.js)
  - Added `/exchange-rates` endpoint
  - Added `/exchange-proxy` endpoint
  
- [backend/controllers/paymentController.js](backend/controllers/paymentController.js)
  - Added `getExchangeRates()` handler
  - Added `proxyExchange()` handler with validation

### Usage Example (Frontend)

```javascript
// Get single rate
const response = await fetch('/api/payments/exchange-rate');
const { rate } = await response.json();
console.log(`1 USD = ${rate} SLL`);

// Get multiple rates
const response = await fetch('/api/payments/exchange-rates?currencies=USD,EUR,GBP');
const { rates } = await response.json();
console.log('Rates:', rates);

// Proxy XE.com API
const response = await fetch('/api/payments/exchange-proxy', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    path: 'convert_from',
    query: { from: 'USD', to: 'SLL', amount: 100 }
  })
});
const data = await response.json();
```

---

## 2. Studio Upload with Enhanced Diagnostics

### Purpose
Provide comprehensive diagnostic logging and error handling for manuscript uploads to help users understand what went wrong and debug issues faster.

### Enhanced Endpoints

#### POST `/api/studio/process-manuscript`
Processes a manuscript file (PDF/TXT/DOCX), extracts text, chunks it for AI processing, and creates/updates a draft.

**Features:**
- ✅ Comprehensive file validation (type, size, content)
- ✅ Detailed error messages with debugging information
- ✅ Upload tracking ID for tracing through logs
- ✅ Diagnostic metrics (processing times, chunk counts, text statistics)
- ✅ Support for creating new drafts or updating existing ones

### Request Format

```
POST /api/studio/process-manuscript
Authorization: Bearer {token}
Content-Type: multipart/form-data

Parameters:
- manuscript: File (PDF, TXT, or DOCX) - Max 10MB
- title: String (optional) - Draft title
- draftId: String (optional) - ID of existing draft to update
```

### Success Response (200)

```json
{
  "success": true,
  "message": "Manuscript processed successfully",
  "uploadId": "user123-1621234567890",
  "draftId": "draft-abc123def456",
  "total_chunks": 5,
  "preview": [
    {
      "id": "chunk-user123-0",
      "title": "Chunk 1",
      "rawText": "First chunk of text...",
      "segments": []
    }
  ],
  "diagnostics": {
    "totalProcessingTime": 2345,
    "extractionTime": 1200,
    "chunkingTime": 450,
    "databaseTime": 695,
    "textLength": 15234,
    "avgChunkSize": 3046
  }
}
```

### Error Response (4xx/5xx)

```json
{
  "error": "File too large: 15.50MB (max 10MB)",
  "uploadId": "user123-1621234567890",
  "details": "File must be under 10MB",
  "maxSize": 10485760
}
```

Or for extraction/processing errors:

```json
{
  "error": "Text extraction failed: Could not parse file format",
  "uploadId": "user123-1621234567890",
  "details": "Could not extract text from file. The file may be corrupted or in an unsupported format.",
  "diagnostics": {
    "processingTime": 1234
  }
}
```

### Error Codes & Meanings

| Code | Error | Cause |
|------|-------|-------|
| 400 | No file uploaded | No manuscript file in request |
| 400 | Unsupported file type | File is not PDF, TXT, or DOCX |
| 413 | File too large | File exceeds 10MB limit |
| 422 | Empty text extracted | File contains no readable text |
| 404 | Draft not found | Draft ID doesn't exist or belongs to another user |
| 500 | Text extraction failed | Issue parsing file content |
| 500 | Text chunking failed | Issue chunking extracted text |
| 500 | Database operation failed | Issue creating/updating draft |
| 500 | Unexpected error | Unhandled exception |

### Implementation Details

**Modified Files:**
- [backend/routes/studioRoutes.js](backend/routes/studioRoutes.js)
  - Enhanced `/process-manuscript` endpoint with comprehensive validation and logging
  - Enhanced `/generate` endpoint with diagnostic logging
  - Added request tracking IDs (`uploadId`, `generationId`)
  - Detailed error responses with actionable messages
  - Performance metrics in success/error responses

**Diagnostic Information Provided:**
- `uploadId` - Unique identifier to track requests through logs
- `totalProcessingTime` - Total time to process upload (ms)
- `extractionTime` - Time spent extracting text from file (ms)
- `chunkingTime` - Time spent chunking text (ms)
- `databaseTime` - Time spent creating/updating database records (ms)
- `textLength` - Total characters extracted
- `avgChunkSize` - Average characters per chunk

### Logging Output

When processing a manuscript, you'll see logs like:

```
[Studio] Upload initiated: uploadId=user123-1621234567890, userId=123
[Studio] File validation passed
[Studio] Starting text extraction
[Studio] Text extraction completed: duration=1200ms, textLength=15234
[Studio] Starting text chunking
[Studio] Text chunking completed: duration=450ms, totalChunks=5
[Studio] Creating/updating draft
[Studio] New draft created successfully: draftId=draft-abc123, pageCount=5
[Studio] Upload completed successfully: totalDuration=2345ms
```

For errors:

```
[Studio] Validation failed: missing or empty manuscript text: uploadId=user123-1621234567890
[Studio] Invalid MIME type: Unsupported file type: application/octet-stream
[Studio] File size exceeded: File too large: 15.50MB (max 10MB)
[Studio] Extraction error: Text extraction failed: Could not parse file format
[Studio] Database error: Draft not found: draft-invalid
```

---

## 3. End-to-End Test Suite

### File
[backend/__tests__/studioUpload.e2e.test.js](backend/__tests__/studioUpload.e2e.test.js)

### Test Coverage

**Successful Upload Tests:**
- ✅ Upload and process TXT manuscript
- ✅ Upload and process PDF manuscript
- ✅ Update existing draft with new content

**Validation Tests:**
- ✅ Reject missing file
- ✅ Reject unsupported file types
- ✅ Reject empty files
- ✅ Reject oversized files (>10MB)
- ✅ Reject unauthenticated requests

**Diagnostic Tests:**
- ✅ Verify comprehensive diagnostics in response
- ✅ Verify uploadId tracking
- ✅ Verify error diagnostics

**Content Processing Tests:**
- ✅ Verify large manuscripts are properly chunked
- ✅ Verify small manuscripts are handled efficiently

### Running Tests

```bash
# Run all tests
npm test

# Run only studio upload tests
npm test -- studioUpload.e2e.test.js

# Run with verbose output
npm test -- studioUpload.e2e.test.js --verbose
```

---

## 4. Withdrawal Feature Notes

Users can now withdraw at any time. The key implementation points:

1. **No Time Restrictions** - Withdrawals are processed immediately without waiting for minimum periods
2. **Wallet Balance Check** - System verifies sufficient balance before processing
3. **Flexible Methods** - Multiple withdrawal methods (Mobile Money, Stripe, etc.)
4. **Withdrawal Requirement** - User's accumulated money reaches the withdrawal threshold automatically

**Related Endpoints:**
- `POST /api/payments/withdraw` - Initiate withdrawal
- `GET /api/wallet/balance` - Check wallet balance
- `GET /api/wallet/transactions` - View transaction history

---

## Deployment Notes

### Before Deploying

1. **Test the new endpoints:**
   ```bash
   npm test
   ```

2. **Verify environment variables** are set:
   ```bash
   # For XE.com support (optional)
   export XE_API_KEY=your_key
   export EXCHANGE_RATE_PROVIDER=xe
   ```

3. **Check logs** to ensure diagnostic format is compatible with your logging system

### After Deploying

1. **Monitor exchange rate service:**
   - Check that rates are updating correctly
   - Verify fallback behavior if XE.com is unavailable

2. **Monitor studio uploads:**
   - Watch for patterns in upload errors
   - Use `uploadId` to trace issues in logs
   - Review diagnostic metrics for performance

3. **Test withdrawal flow:**
   - Verify users can withdraw at any time
   - Check that amount calculations are correct
   - Ensure transaction history is accurate

---

## Troubleshooting

### Exchange Rate Service Issues

**Problem:** "Exchange rate unavailable"
- Check network connectivity
- Verify `EXCHANGE_RATE_API_URL` is correct
- Verify `XE_API_KEY` if using XE.com

**Problem:** "Using fallback rate"
- API call timed out or failed
- Check logs for specific error
- Verify API credentials and network

### Studio Upload Issues

**Problem:** "Text extraction failed"
- File may be corrupted
- File format may not be fully supported
- Use smaller file and try again

**Problem:** "Unsupported file type"
- Only PDF, TXT, DOCX are supported
- Verify file extension matches content
- Try converting to text/PDF first

**Problem:** "Database operation failed"
- Check database connectivity
- Verify user has permission to create/update drafts
- Check disk space for storage

### Using uploadId for Debugging

When a user reports an issue, ask for the `uploadId` from the response and search logs:

```bash
grep "uploadId=user123-1621234567890" logs/*.log
```

This will show all steps of the upload process and identify where it failed.

---

## Summary of Changes

| Component | Changes | Impact |
|-----------|---------|--------|
| Exchange Rate Service | Added XE.com support, multi-currency rates, proxy endpoint | Users avoid CORS issues, faster development |
| Payment Routes | New endpoints for rates and proxy | More flexible API for frontend |
| Studio Routes | Enhanced diagnostics, detailed errors, tracking IDs | Better debugging, improved UX |
| Tests | Comprehensive E2E test suite | Confidence in upload functionality |

All changes are backward compatible with existing code while providing significant improvements in error handling and debugging capabilities.
