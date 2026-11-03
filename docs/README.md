# 📚 QuantumMint Bookstore

QuantumMint Bookstore is a complete integrated learning platform combining videos, audiobooks, and scientific content with AI-powered explanations.

## 🚀 Key Features

- **STEM-Aware TTS**: Real-time recognition and intelligent narration of LaTeX math and chemical formulas.
- **Visual Sync**: Dynamic formula rendering that synchronizes with the audiobook narration.
- **Multi-Service Architecture**: Scalable Docker-based services including Node.js APIs and Python microservices.
- **Flexible Data Store**: Support for PostgreSQL (primary), MySQL, and SQLite for development.
- **Creator Studio**: Backend-persistent draft saving and AI-powered book orchestration.
- **Enhanced UI**: Professional toast notifications and 100% brand-synchronized experience.

## ️ Database Strategy

- 🧪 **Development**: SQLite or MySQL (XAMPP-friendly)
- 🚀 **Production**: PostgreSQL 16+ on Hostinger VPS (required for JSONB math metadata, full-text scientific search, and TTS usage analytics)
- 🔁 **Migration**: Use `pgloader` for zero-downtime MySQL → PostgreSQL transitions

## �🛠️ Running Locally

1. **Prerequisites**: Node.js, Docker, and Python.
2. Install dependencies: `npm install`
3. Set your `GEMINI_API_KEY` in `.env.local`.
4. Start the app: `npm run dev`

## 💱 Refunds & exchange rates

- Learners: **Wallet → Refunds** tab to request refunds for completed purchases
- Admins: **/admin/refunds** to approve or reject (wallet credited on approval)
- Live USD/SLL rate: `GET /api/subscriptions/plans` — see [REFUNDS_AND_EXCHANGE_RATES.md](./REFUNDS_AND_EXCHANGE_RATES.md)

## 🌐 Production Deployment

For production deployment on Hostinger VPS at **quantummint.net**:

### Prerequisites
- Hostinger KVM 2 VPS (8GB RAM, Ubuntu 24.04) [Hostinger VPS](https://www.hostinger.com/vps-hosting)
- Domain DNS pointing to VPS IP (A record)
- `GEMINI_API_KEY` and TTS provider credentials in `.env`

### One-Command Setup
```bash
# Clone and configure
git clone https://github.com/yourorg/quantummint-bookstore.git
cd quantummint-bookstore
cp .env.example .env  # Edit with your secrets

# Deploy with Docker Compose
docker compose up -d

# Initialize database (PostgreSQL)
docker compose exec postgres psql -U quantummint -d quantummint < database/init-all-databases.sql

# Verify deployment
curl -f https://quantummint.net/health && echo "✅ Live!"
```

### Post-Deploy Checklist
- [ ] SSL certificate installed (Let's Encrypt via Certbot)
- [ ] PostgreSQL backups scheduled (`scripts/backup.sh`)
- [ ] TTS usage monitoring enabled (`pg_stat_statements` extension)
- [ ] Redis cache warmed for frequent book chapters

🔗 [Detailed Deployment Guide](C:\Users\Barrka\.gemini\antigravity\brain\41d3bad3-8a47-4393-8a7c-32359d786389\walkthrough.md#🚀-hostinger-vps-deployment-guide)

### Quick Deploy

```bash
./deploy-quantummint-bookstore.sh
```


# 🎧 Quantummint Bookstore - Sierra Books

Welcome to the Quantummint Bookstore repository! This platform is a mobile-first, AI-powered audio streaming service designed for the African market. It features a Pay-As-You-Go (PAYG) micro-billing engine, local mobile money integrations, and an AI Voice Cloning Creator Studio.

## 🏗 Architecture Overview
*   **Mobile App:** Flutter (Dart) - Android & iOS.
*   **Core Backend:** Node.js (Express) hosted on a Hostinger VPS.
*   **Database:** PostgreSQL (Strict ACID compliance for wallets).
*   **AI Engine:** Python (FastAPI + Coqui XTTSv2) hosted on Serverless GPU (Modal).
*   **Audio Processing:** FFmpeg (Opus codec + HLS DRM encryption).

## ⚙️ Prerequisites for Local Development
Before you begin, ensure you have the following installed on your machine:
*   [Node.js](https://nodejs.org/) (v20 LTS)
*   [Flutter](https://docs.flutter.dev/get-started/install) (v3.19+)
*   [PostgreSQL](https://www.postgresql.org/) (v14+)
*   [FFmpeg](https://ffmpeg.org/download.html) (Required for local audio processing)

## 📂 Repository Structure
```text
quantummint-bookstore/
├── backend/               # Node.js Express API
│   ├── controllers/       # Route logic (Auth, Wallets, Player)
│   ├── services/          # Business logic (PAYG, Escrow, AI calls)
│   ├── models/            # Sequelize / SQL models
│   └── routes/            # API Route definitions
├── scripts/               # DevOps & VPS Setup scripts
└── database/              # SQL schemas & migrations
```

## 🚀 Getting Started (Backend)
1. Navigate to the backend directory: `cd backend`
2. Install dependencies: `npm install`
3. Copy the environment file: `cp .env.example .env`
4. Update `.env` with your local PostgreSQL credentials.
5. Start the dev server: `npm run dev`

## 🧠 Core Concepts to Understand (CRITICAL)
1. **ACID Wallets:** Never use `FLOAT` for money. Use `DECIMAL(15,4)`. All wallet deductions and credits MUST be wrapped in SQL Transactions.
2. **The Heartbeat:** The Flutter app pings `/player/heartbeat` every 60 seconds of playback. This deducts the wallet and credits the creator.
3. **Offline Escrow:** When a user downloads a book, funds are moved from `availableBalance` to `escrowBalance`. When they reconnect, the app syncs actual listening time, settles the payment, and refunds the rest.
4. **Idempotency:** Mobile money webhooks will sometimes fire twice. Always check if a `transaction_id` (externalRef) exists before crediting a wallet.
5. **DRM Protection**: Audio is served via encrypted HLS segments. Keys are served dynamically via the `/api/player/keys` endpoint to authorized users only.

## 🤝 Contribution Guidelines
*   Create a feature branch: `git checkout -b feature/your-feature-name`
*   Commit your changes: `git commit -m "Add some feature"`
*   Push to the branch: `git push origin feature/your-feature-name`
*   Open a Pull Request to the `main` branch.
