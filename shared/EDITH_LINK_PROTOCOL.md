# EDITH Link Protocol (v1)

EDITH Link connects Kaushal's **iPhone (iOS)** and **Android** devices over local Wi-Fi (Bonjour `_edith-link._tcp` / Android NSD) or an optional personal relay URL, authenticated with a **Personal Pairing Token**.

## Security Model (Personal-Use Only)

1. Both devices share a **Personal Pairing Secret** entered or scanned during pairing.
2. Every command payload carries:
   - `deviceId`: sender UUID
   - `deviceName`: e.g. `"Kaushal's iPhone"` or `"Kaushal's Android"`
   - `platform`: `"ios"` | `"android"`
   - `timestamp`: Unix epoch seconds (requests older than 30 seconds are rejected)
   - `tokenHash`: SHA-256 hex digest of `"{pairingSecret}:{timestamp}:{action}:{target}"`
3. If the receiving device has **Cross-Device EDITH Link** toggled OFF or is **Owner Locked** (when `allowRemoteWhileLocked == false`), the request is rejected with `403 Forbidden`.

## HTTP / TCP JSON Endpoints (Port `4848` default)

### `GET /status`
Returns device status & current music playback metadata:
```json
{
  "protocol": "edith-link/v1",
  "deviceName": "Kaushal's Android",
  "platform": "android",
  "locked": false,
  "musicControlEnabled": true,
  "playback": {
    "isPlaying": true,
    "title": "Blinding Lights",
    "artist": "The Weeknd",
    "app": "Spotify",
    "volumePercent": 65
  }
}
```

### `POST /command`
Executes a music or lock command on the target phone:
```json
{
  "deviceId": "ios-kaushal-01",
  "deviceName": "Kaushal's iPhone",
  "platform": "ios",
  "timestamp": 1796880000,
  "tokenHash": "<sha256>",
  "action": "music.pause",
  "argument": ""
}
```

#### Supported Actions (Music-First Phase)
| Action | Argument | Spoken Result |
|---|---|---|
| `music.pause` | — | `"Paused the song."` |
| `music.play` | — | `"Resuming playback."` |
| `music.next` | — | `"Skipped to the next track."` |
| `music.previous` | — | `"Playing the previous track."` |
| `music.nowPlaying` | — | `"Currently playing <title> by <artist>."` |
| `music.volumeUp` | — | `"Volume raised to <n>%."` |
| `music.volumeDown` | — | `"Volume lowered to <n>%."` |
| `music.volumeSet` | `"0".."100"` | `"Volume set to <n>%."` |
| `music.mute` | — | `"Audio muted."` |
| `security.lock` | — | `"EDITH is now locked."` |
