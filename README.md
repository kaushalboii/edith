# EDITH — Personal Voice Phone Controller (iOS + Android + Web)

> **Personal-Use Edition (Private Build)** — Locked to owner authentication (Biometric + Personal PIN/Passphrase + Wake Gate) with granular **Capability Toggles**. Structured cleanly so personal config stays local/encrypted and the codebase can be open-sourced later.

## What EDITH Does Right Now (Music-First Phase)

Say **"EDITH"** (or your custom personal wake phrase) and speak naturally. EDITH executes the action on your phone, **speaks back what she did**, and optionally syncs/controls your other linked phone over **EDITH Link**.

- **Music & Media Control (Active Now)**
  - `"EDITH, pause the song"` → Pauses playback & says *"Paused the song."*
  - `"EDITH, play"` / `"resume"` → Resumes playback & says *"Resuming playback."*
  - `"EDITH, next song"` / `"skip"` → Skips track & announces what's playing.
  - `"EDITH, previous song"` → Goes back to the previous track.
  - `"EDITH, what's playing?"` → Speaks the active track & artist.
  - `"EDITH, volume up"` / `"set volume to 40%"` / `"mute"` → Adjusts volume & confirms verbally.
  - `"EDITH, pause on my Android"` / `"skip on my iPhone"` → Executes across paired devices via **EDITH Link**.
- **Personal Owner Lock (3-Layer Gate)**
  - **Biometric Lock**: Face ID / Touch ID (iOS) and BiometricPrompt (Android).
  - **Personal PIN / Passphrase**: Salted SHA-256 hash stored only in Keychain / EncryptedSharedPreferences.
  - **Voice / Wake Lock**: Ignores commands while locked; say `"EDITH, lock yourself"` to lock immediately.
- **Granular Capability Toggles**
  - Individual ON/OFF switches for Voice Listener, Spoken Narration, Music Control, Owner Lock, Wake-Phrase Gate, Cross-Device EDITH Link, AirPods Head Gestures, Hybrid AI Fallback, and upcoming modular phases (System Controls, Calls & Messages, Calendar & Reminders).
- **Hybrid AI Engine**
  - **Instant Local Router** (offline, 0 ms) handles all music, volume, lock, and cross-device commands.
  - **Optional AI Brain** (Apple on-device intelligence on iOS 26+ or your own Gemini / Claude / OpenAI API key) handles natural phrasing & fallback questions.

## Repository Layout

| Directory | Purpose |
|---|---|
| [`ios/`](ios/) | Swift / SwiftUI app (`EdithCore` Swift Package + iOS App + AirPods Head Motion + Apple Music + EDITH Link) |
| [`android/`](android/) | Kotlin / Jetpack Compose app (`MediaSession` / `AudioManager` control + `BiometricPrompt` + `SpeechRecognizer` + `TextToSpeech` + EDITH Link) |
| [`shared/`](shared/) | Shared EDITH Link v1 protocol, command schema, and `PersonalConfig.example.json` |
| [`docs/`](docs/) | Interactive Web Showcase & Live Simulator deployed to GitHub Pages |
| [`.github/workflows/`](.github/workflows/) | Automated GitHub Pages deployment & iOS/Android CI checks |

## Live Web Showcase

Deployed via GitHub Pages from `docs/`:
**https://kaushalboii.github.io/edith/**
