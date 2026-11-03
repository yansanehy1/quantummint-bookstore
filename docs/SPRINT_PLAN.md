# Quantummint Bookstore - 8-Week MVP Launch Sprint Plan

This document outlines the high-level roadmap for the development and launch of the Quantummint Bookstore MVP in Sierra Leone.

## Overview
- **Objective**: Launch a stable, secure, and AI-powered audiobook platform with Pay-As-You-Go billing.
- **Target Market**: Sierra Leone (Initial).
- **Primary Tech Stack**: Node.js (Backend), Flutter (Mobile), PostgreSQL (Database), Modal/RunPod (Serverless GPU).

---

## 🗓️ Sprint Schedule

### **Sprint 1: Infrastructure & Authentication (Weeks 1-2)**
*   **Focus**: Foundation & Identity.
*   **Key Deliverables**:
    - [x] Hostinger VPS configured with Node.js, PostgreSQL, Redis, and FFmpeg.
    - [x] Flutter app shell initialized with basic navigation.
    - [x] Phone Number + OTP (Mock/Twilio) login working.
    - [x] JWT-based authentication bridge between Mobile and Backend.

### **Sprint 2: Wallets & Payments (Weeks 3-4)**
*   **Focus**: Financial Ecosystem.
*   **Key Deliverables**:
    - [x] Unified Wallet system (SLE/USD) with ACID-compliant transactions.
    - [x] Orange Money & Afrimoney API integrations.
    - [x] Webhook handlers for asynchronous payment confirmation.
    - [x] Wallet UI in Flutter showing balances and top-up history.

### **Sprint 3: Core Player & PAYG Engine (Weeks 5-6)**
*   **Focus**: Streaming & Monetization.
*   **Key Deliverables**:
    - [x] FFmpeg pipeline for Opus compression and HLS encryption.
    - [x] Online "Heartbeat" API (60s metering) for real-time deductions.
    - [x] Offline Escrow system (Lock/Sync) for secure download playback.
    - [x] Flutter Audio Player integrated with HLS streams and local playback tracking.

### **Sprint 4: AI Studio & Gamification (Week 7)**
*   **Focus**: Content Creation & Viral Growth.
*   **Key Deliverables**:
    - [x] Backend bridge to Serverless GPU (Modal) for voice cloning and TTS.
    - [x] Referral Program logic (Code generation & 5 SLE rewards).
    - [x] Gamification/Awards system (Badge cabinet & user stats).
    - [x] B2B/CUG Portal for organization bulk seat management.

### **Sprint 5: Testing & Launch (Week 8)**
*   **Focus**: Quality Assurance & Go-to-Market.
*   **Key Deliverables**:
    - [ ] **End-to-End Stress Testing**: Simulate network drops to verify Escrow sync reliability.
    - [ ] **Security Audit**: Verify HLS key serving and wallet transaction isolation.
    - [ ] **Store Submission**: Submit Flutter app to Google Play and Apple App Store.
    - [ ] **Soft Launch**: Invite first 100 users in Freetown for beta testing.

---

## 🚀 Post-Launch (Sprint 6+)
- [ ] Automated Creator Payout processing.
- [ ] Advanced AI Narration (multi-voice support).
- [ ] Pan-African expansion (Qmoney integration).
- [ ] Offline USSD player support for feature phones.
