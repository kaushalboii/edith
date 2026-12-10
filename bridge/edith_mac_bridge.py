#!/usr/bin/env python3
"""
E.D.I.T.H. Local Mac System Bridge (Port 4849)
Allows https://kaushalboii.github.io/edith/ to control:
- Google Chrome YouTube / Spotify tabs (or Apple Music / Spotify desktop app)
- macOS system output volume
"""

import json
import os
import re
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer

PORT = 4849


def get_system_metrics() -> dict:
    battery = 100
    cpu = 0
    try:
        pm = subprocess.run(["pmset", "-g", "batt"], capture_output=True, text=True).stdout
        m = re.search(r"(\d+)%", pm)
        if m:
            battery = int(m.group(1))
    except Exception:
        pass
    try:
        load1 = os.getloadavg()[0]
        cores = os.cpu_count() or 1
        cpu = min(100, round((load1 / cores) * 100))
    except Exception:
        pass
    return {"cpuPercent": cpu, "batteryPercent": battery}


def run_osascript(script: str) -> str:
    res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True)
    return res.stdout.strip()


def active_desktop_player() -> str:
    for app in ("Spotify", "Music"):
        running = run_osascript(f'tell application "System Events" to (name of processes) contains "{app}"')
        if running == "true":
            state = run_osascript(f'tell application "{app}" to player state as string')
            if state in ("playing", "paused"):
                return app
    return ""


def get_status() -> dict:
    vol = run_osascript("output volume of (get volume settings)")
    vol_int = int(vol) if vol.isdigit() else 50
    metrics = get_system_metrics()
    app = active_desktop_player()
    if app:
        state = run_osascript(f'tell application "{app}" to player state as string')
        track = run_osascript(f'tell application "{app}" to name of current track as string')
        artist = run_osascript(f'tell application "{app}" to artist of current track as string')
        return {
            "ok": True,
            "source": app,
            "playing": state == "playing",
            "title": track or app,
            "artist": artist or app,
            "volumePercent": vol_int,
            **metrics,
        }
    return {
        "ok": True,
        "source": "macOS System",
        "playing": False,
        "title": "System Audio Ready",
        "artist": "macOS",
        "volumePercent": vol_int,
        **metrics,
    }


def control_chrome_youtube(action: str) -> dict | None:
    js_map = {
        "play": "var v=document.querySelector('video,audio'); if(v){v.play(); document.title;}",
        "pause": "var v=document.querySelector('video,audio'); if(v){v.pause(); document.title;}",
        "next": "var b=document.querySelector('.ytp-next-button'); if(b){b.click(); document.title;}",
        "previous": "var b=document.querySelector('.ytp-prev-button'); if(b){b.click(); document.title;}",
    }
    js = js_map.get(action)
    if not js:
        return None
    script = f'''
    tell application "Google Chrome"
        repeat with w in windows
            repeat with t in tabs of w
                if URL of t contains "youtube.com" or URL of t contains "open.spotify.com" then
                    try
                        set resTitle to execute t javascript "{js}"
                        return resTitle
                    on error
                        return "NEEDS_CHROME_JS_OR_EXTENSION"
                    end try
                end if
            end repeat
        end repeat
    end tell
    return ""
    '''
    out = run_osascript(script)
    if out == "NEEDS_CHROME_JS_OR_EXTENSION":
        return {"ok": False, "needsChromeJs": True}
    if out:
        clean = out.replace(" - YouTube", "").strip()
        return {"ok": True, "source": "Chrome YouTube", "title": clean, "playing": action != "pause"}
    return None


def perform_action(action: str, argument: str = "") -> dict:
    if action == "volumeSet":
        pct = max(0, min(100, int(argument or 50)))
        run_osascript(f"set volume output volume {pct}")
        return {"ok": True, "source": "macOS Volume", "volumePercent": pct}

    if action in ("play", "pause", "next", "previous"):
        chrome_res = control_chrome_youtube(action)
        if chrome_res and chrome_res.get("ok"):
            return chrome_res

    app = active_desktop_player()
    if app:
        cmd_map = {
            "play": "play",
            "pause": "pause",
            "next": "next track",
            "previous": "previous track",
        }
        if action in cmd_map:
            run_osascript(f'tell application "{app}" to {cmd_map[action]}')
            st = get_status()
            st["ok"] = True
            return st

    # Fallback: macOS system media key via AppleScript/KeyCode (works when YouTube/audio was last active)
    if action in ("play", "pause"):
        return {
            "ok": False,
            "message": "Load the E.D.I.T.H. Chrome Extension or enable Chrome -> View -> Developer -> Allow JavaScript from Apple Events to control YouTube tabs directly."
        }

    return get_status()


class Handler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        data = json.dumps(get_status()).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self._send_cors()
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8") if length else "{}"
        payload = json.loads(raw)
        resp = perform_action(payload.get("action", ""), str(payload.get("argument", "")))
        data = json.dumps(resp).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self._send_cors()
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format, *args):
        return


if __name__ == "__main__":
    print(f"E.D.I.T.H. Mac System Bridge listening on http://127.0.0.1:{PORT}")
    HTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
