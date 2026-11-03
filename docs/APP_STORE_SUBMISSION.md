# App Store Submission Checklist — Quantummint Bookstore

This document captures the required visual, textual and legal assets needed to submit Quantummint Bookstore to the Google Play Store and Apple App Store.

---

## 1. Visual Assets

- App Icon
  - Google Play: 512x512 PNG/JPEG
  - Apple App Store: 1024x1024 PNG (no transparency)
- Feature Graphic (Google Play): 1024x500 px
- Phone screenshots
  - Google Play: 2–8 images (16:9)
  - Apple: 3–10 images (include 6.5" and 5.5" sizes)
- Tablet screenshots (when available)

Important: For Apple App Store DO NOT include a screenshot that shows the "Top Up Wallet" or any flow that attempts to bypass Apple's in-app purchase system. You may show wallet and mobile money top-up flows on Google Play, but hide these screens for iOS assets.

Recommended screenshots to include (both stores, except Wallet for iOS):
1. Discover / Home (trending books)
2. Player (show PAYG ticker)
3. Offline / Download (escrow UI)
4. Awards / Badges

---

## 2. Text Metadata

### Google Play
- App Name: "Quantummint Bookstore" (<= 30 chars)
- Short Description: "Listen to African audiobooks & courses. Pay as you go with Orange Money!" (<= 80 chars)
- Full Description: highlight PAYG, offline, local payments, rewards (<= 4,000 chars)

### Apple App Store
- App Name: "Quantummint: Audiobooks" (<= 30 chars)
- Subtitle: "Listen & Learn on the Go" (<= 30 chars)
- Promotional Text: "Join thousands of learners in Sierra Leone. Mint your mind today!" (<= 170 chars)
- Keywords: use comma-separated short keywords (<= 100 chars)
- Description: do NOT mention mobile money top-up flows or calls-to-action that bypass IAP

---

## 3. Legal & Privacy

- Host an up-to-date Privacy Policy at: `https://quantummint.net/privacy`
- Required privacy policy clauses (at minimum):
  1. Data Collection: specify Phone Numbers (OTP), Device IDs (DRM/offline escrow)
 2. Financial Data: state you do not store mobile money PINs, wallet balances are stored on servers, and transactions processed by authorized telecom/payment partners
 3. KYC Documents: stored encrypted, used only for verification, never shared with third parties except as required by law
 4. Microphone: describe 10-second sample usage, solely for voice verification, and deletion rights
 5. Account Deletion: explicit instructions and a reachable support URL or in-app deletion flow

When submitting, provide the same `Privacy Policy URL` in both consoles.

---

## 4. Required URLs (Developer Console fields)

- Support URL: `https://quantummint.net/support`
- Marketing URL: `https://quantummint.net`
- Privacy Policy URL: `https://quantummint.net/privacy`

Note: If you have an alternate support address, ensure it redirects to the same help center. Avoid misspellings in the developer console.

---

## 5. App Store Specific Guidance

- Apple: Do not mention or present external payment methods for in-app content. Disable or obfuscate Wallet Top-up screenshots and flows used in the app when generating iOS screenshots.
- Google: You may show the Wallet and mobile money top-up flows (Orange Money), but ensure you follow Play's billing policy for paid content where required.

---

## 6. Submission Tips

- Prepare localized descriptions for Sierra Leone and nearby markets.
- Provide demo accounts or video walkthroughs in the review notes for reviewers to test PAYG flows without real payments.
- Include test credentials and a support contact email in the release notes to speed approval.

---

If you'd like, I can:
- generate a small `assets/` checklist with filenames and sizes for the design team, or
- create a script that validates the image dimensions in a local `assets/` folder before upload.
