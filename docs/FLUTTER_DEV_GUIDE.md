# 📱 Quantummint Bookstore - Flutter Development Guide

This document is the technical blueprint for the mobile engineering team. It covers the implementation of the Pay-As-You-Go (PAYG) engine, Offline Escrow sync, and DRM-protected audio playback.

---

## 1. Tech Stack & Dependencies

| Category | Package | Purpose |
| :--- | :--- | :--- |
| **Audio Player** | `just_audio` | High-performance audio streaming and local playback. |
| **Networking** | `dio` or `http` | API communication with the Node.js backend. |
| **State Management**| `provider` or `bloc` | Managing wallet balances and playback states. |
| **Storage** | `sqflite` | Local database for tracking offline listening time. |
| **Security** | `flutter_secure_storage` | Storing JWT tokens and encrypted local data. |
| **Connectivity** | `connectivity_plus` | Detecting network status for Escrow synchronization. |
| **UI Components** | `shadcn_ui` (Flutter) | Premium "Builder-focused" dark mode components. |

---

## 2. Core Implementation Logic

### A. The Online Heartbeat (PAYG)
The app must ping the server every **60 seconds** of active playback.
- **Rule**: Never trust the device system clock. Use the `positionStream` from the audio player to count actual seconds listened.
- **Endpoint**: `POST /api/player/heartbeat`
- **Payload**: `{ "book_id": "UUID", "seconds_listened": 60 }`
- **Logic**: If the API returns `pause_insufficient_funds`, immediately stop playback and show the Top-up modal.

### C. Implementation Reference
Production-ready implementations can be found here:
- **Audio Player & Heartbeat**: [quantum_audio_service.dart](file:///c:/Users/Barrka/Desktop/quantummint-bookstore/app/lib/services/quantum_audio_service.dart)
- **Local DB (Offline Logs)**: [offline_db_helper.dart](file:///c:/Users/Barrka/Desktop/quantummint-bookstore/app/lib/utils/offline_db_helper.dart)
- **Escrow Sync Service**: [escrow_sync_service.dart](file:///c:/Users/Barrka/Desktop/quantummint-bookstore/app/lib/services/escrow_sync_service.dart)
- **Wallet Dashboard UI**: [wallet_dashboard_screen.dart](file:///c:/Users/Barrka/Desktop/quantummint-bookstore/app/lib/screens/wallet_dashboard_screen.dart)

---

## 3. Offline Escrow & Sync
When a user downloads a book for offline use, funds are locked.
1. **Locking**: Call `POST /api/player/escrow/lock` before downloading.
2. **Offline Tracking**: Store seconds listened in a local `sqflite` table.
3. **Synchronization**: When `connectivity_plus` detects internet:
    - Call `POST /api/player/escrow/sync` with total offline minutes.
    - Clear local tracking upon successful `200 OK`.

### C. DRM Protected Playback (HLS)
Audio is served via **Encrypted HLS**.
1. **Playlist**: The app loads the `.m3u8` master playlist.
2. **Key Retrieval**: The player will automatically request the AES-128 key from `/api/player/keys/:bookId/enc.key`.
3. **Authorization**: Ensure the `Authorization: Bearer <JWT>` header is passed with the key request.

---

## 3. UI/UX Design System (QuantumMint Theme)

| Element | Color / Pattern |
| :--- | :--- |
| **Primary Color** | `Quantum Teal` (#008080) |
| **Accent Color** | `Vibrant Purple` (#800080) |
| **Background** | `Deep Space Black` (#0A0A0A) |
| **Typography** | `Inter` (Clean, professional, high readability) |

### Key Screens to Build:
1. **Home/Discover**: Featured books, Categories, and User Award Cabinet.
2. **Audio Player**: Minimalist with PAYG cost ticker and Offline Download toggle.
3. **Wallet Dashboard**: Real-time balance display and Mobile Money Top-up portal.
4. **Referral Center**: "Share & Earn" interface with WhatsApp integration.

---

## 4. API Endpoints for Flutter

| Action | Method | Endpoint |
| :--- | :--- | :--- |
| **Auth (Login)** | `POST` | `/api/auth/login/phone` |
| **Wallet Balance** | `GET` | `/api/wallet/balance` |
| **Top-up (OM/Afri)** | `POST` | `/api/wallet/topup` |
| **PAYG Heartbeat** | `POST` | `/api/player/heartbeat` |
| **Escrow Lock** | `POST` | `/api/player/escrow/lock` |
| **Escrow Sync** | `POST` | `/api/player/escrow/sync` |
| **Award Sync** | `POST` | `/api/awards/sync` |
| **My Badges** | `GET` | `/api/awards/my-badges` |

---

## 5. Security & Performance Constraints
- **Zero Latency**: Use background isolates for audio buffering and metadata parsing.
- **No Float**: Always handle money as `Decimal` or `Int` (cents) to avoid rounding errors.
- **Anti-Fraud**: Encrypt the local `sqflite` database so users cannot manipulate offline listening logs.
- **Toasts**: Use professional snackbars/toasts for balance warnings (never use `alert()`).

---

## 6. Getting Started (Local dev)

1. Install Flutter (stable channel) and required SDKs:

```bash
flutter channel stable
flutter upgrade
flutter doctor
```

2. Recommended versions:
- Flutter: latest stable (>=3.7)
- Dart: bundled with Flutter stable

3. Install dependencies and run the app (android emulator / iOS simulator):

```bash
cd app
flutter pub get
flutter run
```

4. Environment variables: create a `.env` (or use platform secret manager) with `API_BASE_URL` and `SENTRY_DSN` for error reporting.

## 7. Tooling & CI

- Use `flutter analyze` and `flutter test` in CI to catch lint and test regressions.
- Provide fastlane lanes for Android and iOS builds; include automated screenshots for the app store.

## 8. Background Audio, Permissions & Platform Notes

- Android: ensure `WAKE_LOCK`, `FOREGROUND_SERVICE`, and correct `AudioAttributes` for continuous playback. Provide a `MediaStyle` notification for ongoing playback.
- iOS: enable Background Modes → Audio, Remote notifications; add `NSMicrophoneUsageDescription` if collecting voice samples.
- Keychain/Keystore: store JWT and ephemeral keys in `flutter_secure_storage` using platform-backed encryption.

## 9. Sample PAYG Heartbeat (Dart)

Example using `just_audio` and `dio`. This runs a secured heartbeat every N seconds listened (use positionStream to measure real seconds):

```dart
// inside your AudioService / Player controller
StreamSubscription<Duration>? _posSub;
int _accumulatedSeconds = 0;
void startHeartbeat(AudioPlayer player, Dio dio, String bookId) {
    _posSub = player.positionStream.listen((position) async {
        // only accumulate when playing
        if (player.playing) {
            _accumulatedSeconds = position.inSeconds; // or more robust delta calc
            if (_accumulatedSeconds >= 60) {
                try {
                    await dio.post('/api/player/heartbeat', data: {
                        'book_id': bookId,
                        'seconds_listened': 60,
                    });
                    // subtract reported seconds from accumulator
                    _accumulatedSeconds = 0;
                } catch (e) {
                    // handle network failures: persist locally for escrow sync
                }
            }
        }
    });
}

void stopHeartbeat() => _posSub?.cancel();
```

Notes: use a robust delta calculation (track lastTimestamp) to avoid trusting position jumps or seeks.

## 10. Testing, QA & Offline Scenarios

- Unit tests: mock `AudioPlayer` position stream to validate heartbeat behavior and state transitions.
- Integration/E2E: use real-device tests for DRM/HLS playback behavior behind sample keys.
- Offline escrow tests: simulate connectivity toggle and verify `escrow/sync` retries and idempotency.

## 11. App Store / Play Store Checklist

- Privacy: include a link to the `PrivacyPolicy` page and ensure microphone/KYC usages are documented.
- Entitlements: enable Background Audio; ensure Keychain Access groups are set for shared DRM keys when needed.
- Legal: confirm Terms & Conditions and refund rules are reachable from onboarding and purchase flows.
- Accessibility: test basic VoiceOver/TalkBack flows for player controls and wallet screens.

---

If you'd like, I can also:
- add a small example `fastlane` configuration, or
- create a minimal `flutter` starter project scaffold inside `app/` for CI demonstrations.
