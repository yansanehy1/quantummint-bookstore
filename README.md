# QuantumMint Bookstore

A modular bookstore and creator platform built with a Node/Express backend and a React/Vite frontend. The repository is organized into separate `backend` and `frontend` apps, plus services, infrastructure, and documentation.

## Key folders

- `backend/` - Express API, Sequelize models, authentication, studio, payments, analytics, KYC, and service routes.
- `frontend/` - React + Vite application, creator studio UI, authentication, and API integration.
- `docs/` - architecture, deployment, feature, and integration documentation.

## Local setup

### Backend

1. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Seed the database (creates default users):
   ```bash
   node scripts/seed-db.js
   ```
3. Start the backend:
   ```bash
   npm run dev
   ```

The backend listens on `http://localhost:3000` by default and exposes the API root at `http://localhost:3000/api`.

### Frontend

1. Install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Start the frontend:
   ```bash
   npm run dev
   ```

The frontend defaults to `http://localhost:3000/api` for backend requests. You can override this with `VITE_API_BASE_URL` in your frontend environment.

## Seeded accounts

Use these credentials for local testing:

- `admin@quantummint.net` / `password123`
- `learner@quantummint.net` / `password123`
- `creator@quantummint.net` / `password123`

## Current Studio integration

The creator Studio page in `frontend/src/pages/Studio.tsx` now uses the backend endpoints for:

- draft auto-save and retrieval via `/api/drafts`
- manuscript processing via `/api/studio/process-manuscript` (with comprehensive diagnostics)
- creator analytics via `/api/creator/dashboard/summary`
- KYC uploads via `/api/kyc/upload`

## Recent enhancements

- **Studio Upload Diagnostics**: Enhanced `/api/studio/process-manuscript` with detailed error messages, upload tracking IDs, and performance metrics (extraction time, chunking time, database time)
- **Currency Exchange Proxy**: New endpoints `GET /api/payments/exchange-rates` and `POST /api/payments/exchange-proxy` to avoid frontend CORS issues
- **XE.com Integration**: Optional XE.com API support for live currency rates (set `EXCHANGE_RATE_PROVIDER=xe` and `XE_API_KEY`)
- **Studio Upload Test Suite**: Comprehensive end-to-end tests in `backend/__tests__/studioUpload.e2e.test.js`
- **Enhanced Error Handling**: All backend errors now include `uploadId`/`generationId` for debugging and detailed diagnostic information

See [BACKEND_ENHANCEMENTS.md](BACKEND_ENHANCEMENTS.md) for complete documentation.

## Notes

- Ensure the backend is running before using the Studio features.
- If the frontend cannot reach the backend, confirm `VITE_API_BASE_URL` points to `http://localhost:3000/api`.
- If using the seeded creator account, KYC file upload is required for creator features that require approval.
- For XE.com currency rates, set `EXCHANGE_RATE_PROVIDER=xe` and `XE_API_KEY` in `.env` (optional; defaults to exchangerate.host)
- Studio upload errors now include diagnostic information with `uploadId` for easy debugging via logs
