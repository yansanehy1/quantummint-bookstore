# Master Design & Development Plan: Quantummint Bookstore

This document serves as the comprehensive blueprint for the Quantummint Bookstore - Sierra Books project. It synthesizes the technical, business, and operational requirements into a single roadmap for engineering, design, and stakeholders.

## 1. Executive Summary
**Quantummint Bookstore** is a mobile-first, AI-powered audio platform tailored for the African market, launching initially in Sierra Leone. It solves high data costs, payment friction, and expensive audiobook production through:
- **Pay-As-You-Go (PAYG)**: Minute-by-minute billing to lower entry barriers.
- **Local Payment Integration**: Deep integration with Orange Money and Afrimoney.
- **AI Creator Studio**: XTTSv2-powered voice cloning to slash production costs.
- **Data Optimization**: 32kbps Opus compression and encrypted HLS streaming.

## 2. Technology Stack
| Component | Technology | Purpose |
| :--- | :--- | :--- |
| **Mobile App** | Flutter (Dart) | Cross-platform (Android/iOS) high-performance client. |
| **Backend API** | Node.js (Express) | High-concurrency server handling PAYG heartbeats and transactions. |
| **Database** | PostgreSQL | ACID-compliant double-entry ledger for wallet security. |
| **Main Hosting** | Hostinger VPS (Ubuntu) | Core API, Database, and FFmpeg processing pipeline. |
| **AI Engine** | Python (FastAPI, Coqui XTTSv2) | Text-to-Speech and Voice Cloning services. |
| **AI Hosting** | Serverless GPU (Modal/RunPod) | Cost-efficient, on-demand GPU infrastructure. |
| **Audio Processing** | FFmpeg (Opus + HLS) | Multi-stage compression and AES-128 encryption. |

## 3. Core System Architecture

### A. The Wallet & Payment Engine
- **Unified Ledger**: Digital wallet in SLE with 4-decimal precision for micro-billing.
- **Mobile Money**: USSD Push and Webhook confirmation for Orange Money & Afrimoney.
- **Referral Loop**: Dual-reward system triggering bonuses upon first user top-up.

### B. The Streaming & Metering Engine (PAYG)
- **Online Heartbeat**: 60-second pings from mobile app to backend for real-time balance deduction and creator payout (70/30 split).
- **Offline Escrow**: Transactional fund locking for secure DRM-protected downloads. Synchronizes actual listening time upon reconnection.

### C. AI Creator Studio
- **Intelligent Text Chunker**: Paragraph/Sentence boundary splitting (<450 chars) for natural AI speech rhythm.
- **Voice Cloning**: 10-second reference audio for custom model generation.
- **Hybrid Generation**: Secure communication between Hostinger (orchestrator) and Serverless GPU (worker).

### D. B2B & Close User Groups (CUG)
- **Bulk Licensing**: NGO/School portals for upfront seat purchasing.
- **PAYG Bypass**: Automated identification of CUG members to allow free streaming under corporate licenses.

## 4. Database Design (PostgreSQL)
The database uses a strictly ACID-compliant schema defined in `database/vps-deployment-schema.sql`.
- **Users**: Multi-role support (learner, creator, admin, org_admin).
- **Wallets & Transactions**: Real-time ledger tracking every cent of movement.
- **Books**: Ownership, pricing-per-minute, and HLS metadata.
- **Awards**: Gamification system tracking listening milestones and creator achievements.

## 5. UI/UX Design Blueprint
| Module | Key Features |
| :--- | :--- |
| **Home/Discover** | Trending books, CUG content, and user award cabinet. |
| **Audio Player** | HLS stream handling, speed controls, and PAYG cost ticker. |
| **Wallet Dashboard** | Real-time balance, top-up portal, and transaction history. |
| **Creator Dashboard** | Manuscript upload, voice cloning widget, and earnings analytics. |

## 6. Development Roadmap (8-Week Sprint Plan)
- **Weeks 1-2**: Infrastructure, Auth (Phone/OTP), and VPS setup.
- **Weeks 3-4**: Wallet system and Mobile Money integrations.
- **Weeks 5-6**: FFmpeg pipeline, PAYG Heartbeat, and HLS streaming.
- **Weeks 7**: AI Studio, Referrals, and Gamification logic.
- **Week 8**: End-to-end QA, Stress testing, and App Store submission.
