// E.D.I.T.H. Glasses Voice OS: Siri-Style Wake Flow + Chrome YouTube / Mac System Bridge + Interactive AR HUD

const state = {
  ownerName: "Kaushal",
  activeDevice: "ios",
  locked: false,
  voiceStyle: "stark",
  selectedVoiceURI: "auto",
  continuousVox: false,
  isSpeaking: false,
  siriWindowUntil: 0,
  chromeExtReady: false,
  macBridgeReady: false,
  arOpen: false,
  arCamStream: null,
  capabilities: {
    voiceListener: true,
    spokenNarration: true,
    musicControl: true,
    ownerLock: true,
    wakePhraseGate: true,
    crossDeviceLink: true,
    airpodsHeadGestures: true
  },
  devices: {
    ios: {
      label: "iOS",
      playing: false,
      trackIndex: 0,
      volume: 65,
      externalTitle: "",
      externalArtist: "",
      tracks: [
        { title: "Back in Black (Stark Synth)", artist: "Kaushal's iPhone · Acoustics", notes: [220, 261.63, 329.63, 392.0], tempoMs: 340 },
        { title: "Shoot to Thrill (Pulse)", artist: "Kaushal's iPhone · Acoustics", notes: [293.66, 349.23, 440.0, 523.25], tempoMs: 300 },
        { title: "Arc Reactor Overdrive", artist: "Kaushal's iPhone · Acoustics", notes: [246.94, 311.13, 369.99, 493.88], tempoMs: 320 }
      ]
    },
    android: {
      label: "AND",
      playing: false,
      trackIndex: 0,
      volume: 70,
      externalTitle: "",
      externalArtist: "",
      tracks: [
        { title: "Midnight City (Stark Mix)", artist: "Kaushal's Android · Acoustics", notes: [261.63, 329.63, 392.0, 493.88], tempoMs: 340 },
        { title: "Iron Man MK-85 Arp", artist: "Kaushal's Android · Acoustics", notes: [196.0, 246.94, 293.66, 392.0], tempoMs: 380 },
        { title: "Jarvis Telemetry Groove", artist: "Kaushal's Android · Acoustics", notes: [233.08, 293.66, 349.23, 466.16], tempoMs: 350 }
      ]
    }
  }
};

const capMeta = {
  voiceListener: "VOX · Voice Listener",
  spokenNarration: "Spoken Confirmation",
  musicControl: "Acoustics · Music Control",
  ownerLock: "Biometric + PIN Shield",
  wakePhraseGate: "Wake-Phrase Gate (\"Hey EDITH\")",
  crossDeviceLink: "Stark Link (iOS ↔ Android)",
  airpodsHeadGestures: "Neural Motion · AirPods"
};

const pipelineData = [
  {
    title: "01 · Siri-Style \"Hey EDITH\" Wake & Follow-Up",
    desc: "Say \"Hey EDITH\" alone and E.D.I.T.H. responds with your name (\"Yes, Kaushal? I'm listening.\") and opens a 15-second active window so your next command executes without repeating the wake word.",
    files: "ios/Core/Sources/EdithCore/CommandRouter.swift · android/.../core/CommandRouter.kt"
  },
  {
    title: "02 · Stark Biometric & PIN Shield",
    desc: "Restricts activation exclusively to Kaushal via Face ID / BiometricPrompt + salted SHA-256 PIN in Keychain / EncryptedSharedPreferences.",
    files: "ios/Core/Sources/EdithCore/OwnerSecurity.swift · android/.../core/OwnerSecurity.kt"
  },
  {
    title: "03 · Suit Subsystem Matrix (Toggles)",
    desc: "Every intent checks `CapabilitySet`. Toggle any subsystem offline and E.D.I.T.H. immediately blocks and announces why.",
    files: "ios/Core/Sources/EdithCore/Capabilities.swift · android/.../core/CapabilityKey.kt"
  },
  {
    title: "04 · Real Chrome YouTube / Mac System Bridge + Stark Link",
    desc: "Controls real open YouTube/Spotify tabs in Chrome via `chrome-extension/`, Apple Music / Spotify / macOS volume via `bridge/edith_mac_bridge.py`, and phones via Stark Link v1.",
    files: "chrome-extension/background.js · bridge/edith_mac_bridge.py"
  },
  {
    title: "05 · E.D.I.T.H. Glasses Neural Voice",
    desc: "Selects the highest-quality female neural voice (`Ava`/`Zoe`/`Samantha` on iOS, `sfg`/`tpf` on Android, smart voice scoring on Web) with a crisp glasses activation chirp.",
    files: "ios/App/Services/AudioService.swift · android/.../services/VoiceService.kt"
  }
];

// --- Chrome Extension & Mac System Bridge Client ---
const pendingExtRequests = new Map();

window.addEventListener("message", (event) => {
  if (event.source !== window || !event.data) return;
  if (event.data.source === "edith-extension-ready") {
    state.chromeExtReady = true;
    probeSystemMedia();
    return;
  }
  if (event.data.source === "edith-extension") {
    const resolver = pendingExtRequests.get(event.data.requestId);
    if (resolver) {
      pendingExtRequests.delete(event.data.requestId);
      resolver(event.data.response);
    }
  }
});

function sendToChromeExtension(action, argument = "") {
  return new Promise((resolve) => {
    const requestId = "req-" + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => {
      pendingExtRequests.delete(requestId);
      resolve({ ok: false, timeout: true });
    }, 800);

    pendingExtRequests.set(requestId, (resp) => {
      clearTimeout(timer);
      resolve(resp);
    });
    window.postMessage({ source: "edith-web", requestId, action, argument }, "*");
  });
}

async function sendToMacBridge(action = null, argument = "") {
  try {
    const opts = action
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, argument })
        }
      : { method: "GET" };
    const resp = await fetch("http://127.0.0.1:4849", opts);
    if (!resp.ok) return { ok: false };
    state.macBridgeReady = true;
    return await resp.json();
  } catch {
    state.macBridgeReady = false;
    return { ok: false };
  }
}

async function probeSystemMedia() {
  const ext = await sendToChromeExtension("ping");
  if (ext && ext.ok) {
    state.chromeExtReady = true;
    state.devices.ios.externalTitle = ext.title || "Chrome Media Tab";
    state.devices.ios.externalArtist = "Chrome YouTube / Web Media";
    state.devices.ios.playing = Boolean(ext.playing);
    if (typeof ext.volumePercent === "number") state.devices.ios.volume = ext.volumePercent;
    addLog("BRIDGE", `Connected to Chrome tab: ${state.devices.ios.externalTitle}`);
    renderAll();
    return;
  }

  const mac = await sendToMacBridge(null);
  if (mac && mac.ok) {
    state.macBridgeReady = true;
    state.devices.ios.externalTitle = mac.title || "macOS System Audio";
    state.devices.ios.externalArtist = mac.artist || "macOS Bridge";
    state.devices.ios.playing = Boolean(mac.playing);
    if (typeof mac.volumePercent === "number") state.devices.ios.volume = mac.volumePercent;
    addLog("BRIDGE", `Connected to Mac Bridge: ${state.devices.ios.externalTitle}`);
    renderAll();
    return;
  }

  renderAll();
}

async function dispatchRealMedia(action, argument = "") {
  // 1) Try Chrome Extension (controls open YouTube / YouTube Music / Spotify tabs directly)
  const ext = await sendToChromeExtension(action, argument);
  if (ext && ext.ok) {
    state.chromeExtReady = true;
    const dev = state.devices[state.activeDevice];
    dev.playing = Boolean(ext.playing);
    if (ext.title) {
      dev.externalTitle = ext.title;
      dev.externalArtist = "Chrome YouTube / Web Media";
    }
    if (typeof ext.volumePercent === "number") dev.volume = ext.volumePercent;
    return { handled: true, source: "Chrome", title: ext.title || "YouTube", volumePercent: dev.volume };
  }

  // 2) Try Mac System Bridge (Apple Music, Spotify desktop, macOS volume, Chrome AppleScript)
  const mac = await sendToMacBridge(action, argument);
  if (mac && mac.ok) {
    state.macBridgeReady = true;
    const dev = state.devices[state.activeDevice];
    if (typeof mac.playing === "boolean") dev.playing = mac.playing;
    if (mac.title) {
      dev.externalTitle = mac.title;
      dev.externalArtist = mac.artist || mac.source || "macOS";
    }
    if (typeof mac.volumePercent === "number") dev.volume = mac.volumePercent;
    return { handled: true, source: mac.source || "Mac", title: mac.title || "System Audio", volumePercent: dev.volume };
  }

  if (ext && ext.noTab) {
    addLog("BRIDGE", "Chrome extension active, but no YouTube/Spotify tab is open — using synth fallback.");
  }
  return { handled: false };
}

// --- Smart E.D.I.T.H. Glasses Female Voice Selector ---
let availableVoices = [];
const preferredFemaleNames = [
  "ava", "zoe", "samantha", "aria", "jenny", "google us english",
  "google uk english female", "serena", "allison", "victoria", "karen", "moira", "siri"
];

function scoreEdithVoice(v) {
  const name = (v.name || "").toLowerCase();
  const lang = (v.lang || "").toLowerCase();
  let score = lang.startsWith("en") ? 10 : 0;
  if (lang === "en-us" || lang === "en-gb") score += 4;
  if (name.includes("natural") || name.includes("premium") || name.includes("enhanced")) score += 12;
  if (preferredFemaleNames.some((n) => name.includes(n))) score += 15;
  if (name.includes("male") && !name.includes("female")) score -= 20;
  if (["daniel", "alex", "fred", "aaron", "arthur", "rishi"].some((m) => name.includes(m))) score -= 18;
  return score;
}

function populateVoices() {
  if (!("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;
  availableVoices = [...voices].sort((a, b) => scoreEdithVoice(b) - scoreEdithVoice(a));
  const sel = document.getElementById("voiceSelect");
  sel.innerHTML = `<option value="auto">Auto: Best E.D.I.T.H. Glasses Voice</option>`;
  availableVoices.filter((v) => v.lang.toLowerCase().startsWith("en")).slice(0, 18).forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    sel.appendChild(opt);
  });
  const best = pickEdithVoice();
  if (best) {
    document.getElementById("teleVoice").textContent = best.name.split(" ")[0].toUpperCase();
  }
}

function pickEdithVoice() {
  if (!availableVoices.length) return null;
  if (state.selectedVoiceURI !== "auto") {
    return availableVoices.find((v) => v.voiceURI === state.selectedVoiceURI) || availableVoices[0];
  }
  return availableVoices[0];
}

if ("speechSynthesis" in window) {
  populateVoices();
  window.speechSynthesis.onvoiceschanged = populateVoices;
}

// --- Web Audio Engine (Glasses Earpiece Chirp + Fallback Synth Music) ---
let audioCtx = null;
let synthTimer = null;
let stepIdx = 0;

function getAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playGlassesChime(kind = "ok") {
  if (!document.getElementById("hudSfxToggle").checked) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  if (kind === "lock") {
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.14);
  } else if (kind === "boot") {
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.18);
  } else {
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.09);
  }
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.2);
}

function syncAudioEngine() {
  // Only run built-in synth audio if no real Chrome tab / Mac player is driving playback
  const realOn = document.getElementById("realAudioToggle").checked && !state.chromeExtReady && !state.macBridgeReady;
  const active = state.devices[state.activeDevice];
  const anyPlaying = state.devices.ios.playing || state.devices.android.playing;

  if (!realOn || !anyPlaying) {
    if (synthTimer) { clearInterval(synthTimer); synthTimer = null; }
    return;
  }
  const playingDev = active.playing ? active : (state.devices.ios.playing ? state.devices.ios : state.devices.android);
  const track = playingDev.tracks[playingDev.trackIndex];
  const ctx = getAudioCtx();
  if (!ctx) return;

  if (synthTimer) clearInterval(synthTimer);
  synthTimer = setInterval(() => {
    const dev = state.devices[state.activeDevice].playing
      ? state.devices[state.activeDevice]
      : (state.devices.ios.playing ? state.devices.ios : state.devices.android);
    if (!dev || !dev.playing || state.chromeExtReady || state.macBridgeReady || !document.getElementById("realAudioToggle").checked) return;
    const t = dev.tracks[dev.trackIndex];
    const freq = t.notes[stepIdx % t.notes.length];
    stepIdx += 1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    const vol = Math.max(0.001, (dev.volume / 100) * 0.14);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  }, track.tempoMs);
}

// --- Waveform Canvas ---
const canvas = document.getElementById("waveCanvas");
const ctx2d = canvas.getContext("2d");
let wavePhase = 0;
let waveEnergy = 0.16;

function drawWave() {
  const w = canvas.width;
  const h = canvas.height;
  ctx2d.clearRect(0, 0, w, h);
  const inSiri = Date.now() < state.siriWindowUntil;
  const anyPlaying = state.devices.ios.playing || state.devices.android.playing || inSiri;
  waveEnergy += ((anyPlaying ? 0.78 : 0.16) - waveEnergy) * 0.08;
  wavePhase += 0.09;

  ctx2d.strokeStyle = getComputedStyle(document.body).getPropertyValue("--cyan").trim() || "#00f0ff";
  ctx2d.lineWidth = 2.4;
  ctx2d.beginPath();
  for (let x = 0; x <= w; x += 4) {
    const norm = x / w;
    const env = Math.sin(norm * Math.PI);
    const y = h / 2 + Math.sin(norm * 16 + wavePhase) * (h * 0.36) * waveEnergy * env;
    if (x === 0) ctx2d.moveTo(x, y);
    else ctx2d.lineTo(x, y);
  }
  ctx2d.stroke();
  requestAnimationFrame(drawWave);
}
requestAnimationFrame(drawWave);

// --- UI Rendering ---
const edgeGlow = document.getElementById("edgeGlow");
const heroAura = document.getElementById("heroAura");
const edithReply = document.getElementById("edithReply");
const activityLog = document.getElementById("activityLog");
const phoneLockOverlay = document.getElementById("phoneLockOverlay");
const phoneBody = document.getElementById("phoneBody");

function renderAll() {
  const dev = state.devices[state.activeDevice];
  const fallbackTrack = dev.tracks[dev.trackIndex];
  const displayTitle = dev.externalTitle || fallbackTrack.title;
  const displayArtist = dev.externalArtist || fallbackTrack.artist;
  const locked = state.capabilities.ownerLock && state.locked;
  const inSiriWindow = Date.now() < state.siriWindowUntil;

  phoneLockOverlay.classList.toggle("hidden", !locked);
  phoneBody.classList.toggle("hidden", locked);

  document.getElementById("activeDeviceLabel").textContent = dev.label;
  document.getElementById("phoneOwnerBadge").textContent = `BOSS: ${state.ownerName.toUpperCase()} // ${dev.label}`;
  document.getElementById("miniReactor").classList.toggle("active", !locked);
  document.getElementById("phoneListeningStatus").textContent = inSiriWindow
    ? `LISTENING FOR ${state.ownerName.toUpperCase()}...`
    : (dev.playing ? `ACOUSTICS ONLINE // ${dev.label}` : `SAY "HEY EDITH" // ${dev.label}`);

  document.getElementById("mwState").textContent = dev.playing ? "ONLINE" : "PAUSED";
  document.getElementById("mwState").className = "mw-state" + (dev.playing ? "" : " paused");
  document.getElementById("mwTitle").textContent = displayTitle;
  document.getElementById("mwArtist").textContent = displayArtist;
  document.getElementById("mwVolLabel").textContent = `${dev.volume}%`;
  document.getElementById("volSlider").value = dev.volume;
  document.getElementById("mwPlayPauseBtn").textContent = dev.playing ? "⏸" : "▶";

  document.getElementById("arMusicState").textContent = dev.playing ? `PLAYING · ${dev.volume}%` : "PAUSED";
  document.getElementById("arStatusLine").textContent = inSiriWindow
    ? `LISTENING FOR ${state.ownerName.toUpperCase()} · SPEAK YOUR COMMAND`
    : (dev.playing ? `${displayTitle} · SAY "HEY EDITH"` : `SAY "HEY EDITH" OR "EDITH, PLAY MUSIC"`);

  document.getElementById("linkIosPill").textContent = `${state.devices.ios.playing ? "ONLINE" : "PAUSED"} · ${state.devices.ios.volume}%`;
  document.getElementById("linkAndPill").textContent = `${state.devices.android.playing ? "ONLINE" : "PAUSED"} · ${state.devices.android.volume}%`;

  const mediaTargetText = state.chromeExtReady
    ? "CHROME YOUTUBE"
    : (state.macBridgeReady ? "MAC SYSTEM BRIDGE" : "IN-BROWSER SYNTH");
  document.getElementById("teleMediaTarget").textContent = mediaTargetText;
  document.getElementById("teleSiriState").textContent = inSiriWindow ? "ACTIVE (LISTENING)" : "WAKE WORD READY";

  heroAura.classList.toggle("active", !locked && (dev.playing || inSiriWindow));
  edgeGlow.classList.toggle("active", !locked && (dev.playing || inSiriWindow));
  syncAudioEngine();
}

function renderToggles() {
  const container = document.getElementById("simToggles");
  container.innerHTML = "";
  Object.entries(capMeta).forEach(([key, label]) => {
    const row = document.createElement("label");
    row.className = "toggle-item";
    row.innerHTML = `<span>${label}</span><input type="checkbox" ${state.capabilities[key] ? "checked" : ""} />`;
    row.querySelector("input").addEventListener("change", (e) => {
      state.capabilities[key] = e.target.checked;
      playGlassesChime("ok");
      addLog("MATRIX", `${label} -> ${e.target.checked ? "ARMED" : "OFFLINE"}`);
      renderAll();
    });
    container.appendChild(row);
  });
}

function addLog(kind, text) {
  const li = document.createElement("li");
  li.innerHTML = `<span class="kind">[${kind}]</span>${text}`;
  activityLog.prepend(li);
  while (activityLog.children.length > 16) activityLog.removeChild(activityLog.lastChild);
}

function speak(text, chimeKind = "ok", onDone = null) {
  edithReply.textContent = text;
  document.getElementById("arReplyBox").textContent = `"${text}"`;
  if (!state.capabilities.spokenNarration) {
    addLog("MUTED", `(Spoken narration OFF) ${text}`);
    if (onDone) onDone();
    return;
  }
  playGlassesChime(chimeKind);
  addLog("E.D.I.T.H.", text);
  if (document.getElementById("browserVoiceToggle").checked && "speechSynthesis" in window) {
    state.isSpeaking = true;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const chosen = pickEdithVoice();
    if (chosen) u.voice = chosen;
    u.pitch = 1.04;
    u.rate = 1.03;
    u.onend = () => {
      state.isSpeaking = false;
      if (onDone) onDone();
    };
    u.onerror = () => {
      state.isSpeaking = false;
      if (onDone) onDone();
    };
    window.speechSynthesis.speak(u);
  } else if (onDone) {
    onDone();
  }
}

function formatReply(action, dev, isCrossDevice, targetName) {
  const stark = state.voiceStyle === "stark";
  const prefix = isCrossDevice ? `Via Stark Link on ${targetName}: ` : "";
  const title = dev.externalTitle || dev.tracks[dev.trackIndex].title;
  if (!stark) {
    switch (action) {
      case "pause": return prefix + `Paused ${title}.`;
      case "play": return prefix + `Playing ${title}.`;
      case "next": return prefix + `Skipped to ${title}.`;
      case "prev": return prefix + `Playing previous track ${title}.`;
      case "now": return prefix + `Currently playing ${title} at ${dev.volume} percent.`;
      case "vol": return prefix + `Volume set to ${dev.volume} percent.`;
    }
  }
  switch (action) {
    case "pause": return prefix + `Audio suspended on ${title}, ${state.ownerName}. Standing by.`;
    case "play": return prefix + `Acoustics online. Resuming ${title}, ${state.ownerName}.`;
    case "next": return prefix + `Advancing track to ${title}.`;
    case "prev": return prefix + `Rewinding to ${title}.`;
    case "now": return prefix + `Active track: ${title}, gain at ${dev.volume} percent.`;
    case "vol": return prefix + `Output gain calibrated to ${dev.volume} percent.`;
  }
  return "";
}

async function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  addLog("VOX", text);
  const lower = text.toLowerCase();

  if (state.capabilities.ownerLock && state.locked) {
    speak(`E.D.I.T.H. biometric lock engaged, ${state.ownerName}. Verify PIN 1947 or biometrics first.`, "lock");
    renderAll();
    return;
  }

  // Siri-style wake detection: "Hey EDITH" alone OR "Hey EDITH, <command>"
  const wakeRegex = /^(hey|hi|ok|okay|yo)?\s*(edith|edit|editha|eddie|adith)\b[,\s]*/i;
  const wakeMatch = lower.match(wakeRegex);
  const inSiriWindow = Date.now() < state.siriWindowUntil;

  if (state.capabilities.wakePhraseGate && !wakeMatch && !inSiriWindow) {
    addLog("GATE", `Ignored (say "Hey EDITH" first).`);
    return;
  }

  const stripped = wakeMatch ? lower.replace(wakeRegex, "").trim() : lower;

  // User said ONLY "Hey EDITH" -> respond with their name like Siri and open 15-second listening window!
  if (!stripped) {
    state.siriWindowUntil = Date.now() + 15000;
    renderAll();
    setTimeout(() => renderAll(), 15200);
    speak(`Yes, ${state.ownerName}? I'm listening.`, "boot", () => {
      if (state.continuousVox && typeof window.__startEdithMic === "function") {
        window.__startEdithMic();
      }
    });
    return;
  }

  // Keep follow-up window warm after any valid command
  state.siriWindowUntil = Date.now() + 15000;

  if (stripped.includes("omega lock") || stripped.includes("lock yourself") || stripped.includes("lock edith")) {
    state.locked = true;
    state.siriWindowUntil = 0;
    renderAll();
    speak(`E.D.I.T.H. biometric lock engaged. Standing by for ${state.ownerName}.`, "lock");
    return;
  }

  if (stripped.includes("status report") || stripped.includes("diagnostics")) {
    const acoustics = state.capabilities.musicControl ? "online" : "offline";
    const link = state.capabilities.crossDeviceLink ? "armed" : "offline";
    const shield = state.capabilities.ownerLock ? "active" : "bypassed";
    speak(
      state.voiceStyle === "stark"
        ? `All systems nominal for ${state.ownerName}. Acoustics ${acoustics}, Stark Link ${link}, Biometric Shield ${shield}.`
        : `Music ${acoustics}, Stark Link ${link}, Owner Lock ${shield}.`
    );
    return;
  }

  if (!state.capabilities.musicControl) {
    speak("Acoustics subsystem is offline in your Suit Matrix toggles.", "lock");
    return;
  }

  const targetKey = stripped.includes("android") ? "android" : (stripped.includes("iphone") ? "ios" : state.activeDevice);
  const isCrossDevice = targetKey !== state.activeDevice;
  if (isCrossDevice && !state.capabilities.crossDeviceLink) {
    speak("Stark Link is offline in your Suit Matrix toggles.", "lock");
    return;
  }

  const targetDev = state.devices[targetKey];
  const targetName = targetKey === "android" ? "your Android" : "your iPhone";

  const emitPacket = (action, arg = "") => {
    const fakeHash = Math.random().toString(16).slice(2, 10) + "..." + Math.random().toString(16).slice(2, 6);
    document.getElementById("packetPreview").textContent = JSON.stringify({
      protocol: "edith-link/v1",
      from: state.activeDevice,
      to: targetKey,
      timestamp: Math.floor(Date.now() / 1000),
      action,
      argument: arg,
      tokenHash: `sha256:${fakeHash}`
    }, null, 2);
    if (isCrossDevice) addLog("STARK-LINK", `Signed ${action} -> ${targetName}`);
  };

  const applyLocalOrBridge = async (action, arg = "") => {
    if (!isCrossDevice && targetKey === "ios") {
      const bridgeResult = await dispatchRealMedia(action, arg);
      if (bridgeResult.handled) {
        addLog(bridgeResult.source.toUpperCase(), `${action} -> ${bridgeResult.title}`);
        return true;
      }
    }
    return false;
  };

  if (stripped.includes("pause") || stripped.includes("stop") || stripped.includes("kill")) {
    await applyLocalOrBridge("pause");
    targetDev.playing = false;
    emitPacket("music.pause");
    renderAll();
    speak(formatReply("pause", targetDev, isCrossDevice, targetName));
    return;
  }
  if (stripped.includes("next") || stripped.includes("skip")) {
    const bridged = await applyLocalOrBridge("next");
    if (!bridged) targetDev.trackIndex = (targetDev.trackIndex + 1) % targetDev.tracks.length;
    targetDev.playing = true;
    emitPacket("music.next");
    renderAll();
    speak(formatReply("next", targetDev, isCrossDevice, targetName));
    return;
  }
  if (stripped.includes("previous") || stripped.includes("back")) {
    const bridged = await applyLocalOrBridge("previous");
    if (!bridged) targetDev.trackIndex = (targetDev.trackIndex - 1 + targetDev.tracks.length) % targetDev.tracks.length;
    targetDev.playing = true;
    emitPacket("music.previous");
    renderAll();
    speak(formatReply("prev", targetDev, isCrossDevice, targetName));
    return;
  }
  if (stripped.includes("what is playing") || stripped.includes("what's playing")) {
    await applyLocalOrBridge("nowPlaying");
    emitPacket("music.nowPlaying");
    renderAll();
    speak(formatReply("now", targetDev, isCrossDevice, targetName));
    return;
  }
  const volMatch = stripped.match(/\b(\d{1,3})\b/);
  if (stripped.includes("volume") && volMatch) {
    const pct = Math.min(100, Math.max(0, Number(volMatch[1])));
    await applyLocalOrBridge("volumeSet", String(pct));
    targetDev.volume = pct;
    emitPacket("music.volumeSet", String(pct));
    renderAll();
    speak(formatReply("vol", targetDev, isCrossDevice, targetName));
    return;
  }
  if (stripped.includes("play") || stripped.includes("resume")) {
    await applyLocalOrBridge("play");
    targetDev.playing = true;
    emitPacket("music.play");
    renderAll();
    speak(formatReply("play", targetDev, isCrossDevice, targetName));
    return;
  }

  speak(`Acoustics & diagnostics online, ${state.ownerName}. Try play music, pause the song, next track, or status report.`);
}

// --- E.D.I.T.H. Glasses AR Overlay ---
const arOverlay = document.getElementById("arOverlay");
const arReticle = document.getElementById("arReticle");
const arVideo = document.getElementById("arVideo");

function openArGlasses() {
  state.arOpen = true;
  arOverlay.classList.remove("hidden");
  state.siriWindowUntil = Date.now() + 15000;
  renderAll();
  speak(`Hello, ${state.ownerName}. E.D.I.T.H. tactical glasses online. I'm listening.`, "boot");
}

function closeArGlasses() {
  state.arOpen = false;
  arOverlay.classList.add("hidden");
  if (state.arCamStream) {
    state.arCamStream.getTracks().forEach((t) => t.stop());
    state.arCamStream = null;
    arVideo.srcObject = null;
  }
}

document.getElementById("openGlassesBtn").addEventListener("click", openArGlasses);
document.getElementById("activateGlassesVoiceBtn").addEventListener("click", openArGlasses);
document.getElementById("arCloseBtn").addEventListener("click", closeArGlasses);

document.getElementById("arCamBtn").addEventListener("click", async () => {
  if (state.arCamStream) {
    state.arCamStream.getTracks().forEach((t) => t.stop());
    state.arCamStream = null;
    arVideo.srcObject = null;
    return;
  }
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      state.arCamStream = await navigator.mediaDevices.getUserMedia({ video: true });
      arVideo.srcObject = state.arCamStream;
    } catch {
      speak("Camera permission unavailable. Keeping Stark holographic grid active.");
    }
  }
});

arOverlay.addEventListener("mousemove", (e) => {
  arReticle.style.left = `${e.clientX}px`;
  arReticle.style.top = `${e.clientY}px`;
});

document.querySelectorAll(".ar-node").forEach((node) => {
  node.addEventListener("mouseenter", () => {
    document.getElementById("reticleTag").textContent = node.dataset.label;
  });
  node.addEventListener("mouseleave", () => {
    document.getElementById("reticleTag").textContent = `SCANNING // ${state.ownerName.toUpperCase()}`;
  });
  node.addEventListener("click", () => {
    if (node.dataset.cmdToggle === "music") {
      const dev = state.devices[state.activeDevice];
      handleCommand(dev.playing ? "EDITH, pause the song" : "EDITH, play music");
    } else if (node.dataset.cmd) {
      handleCommand(node.dataset.cmd);
    }
  });
});

document.getElementById("arVoiceTestBtn").addEventListener("click", () => {
  speak(`Good morning, ${state.ownerName}. Even dead, I'm the hero. E.D.I.T.H. glasses voice verified.`, "boot");
});

// --- AirPods Interactive Reticle ---
const airpodsStage = document.getElementById("airpods-hud");
const airpodsTilt = document.getElementById("airpodsTilt");
const gestureStatus = document.getElementById("gestureStatus");

airpodsStage.addEventListener("mousemove", (e) => {
  const rect = airpodsStage.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width - 0.5;
  const y = (e.clientY - rect.top) / rect.height - 0.5;
  airpodsTilt.style.transform = `perspective(700px) rotateY(${x * 24}deg) rotateX(${-y * 20}deg)`;
});
airpodsStage.addEventListener("mouseleave", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateY(0deg) rotateX(0deg)";
});

document.getElementById("stemPressBtn").addEventListener("click", () => {
  gestureStatus.textContent = "STEM TRIPLE-PRESS // TOGGLING ACOUSTICS";
  const dev = state.devices[state.activeDevice];
  handleCommand(dev.playing ? "EDITH, pause the song" : "EDITH, play music");
});
document.getElementById("nodBtn").addEventListener("click", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateX(-18deg)";
  setTimeout(() => { airpodsTilt.style.transform = "none"; }, 280);
  if (!state.capabilities.airpodsHeadGestures) { gestureStatus.textContent = "NEURAL MOTION OFFLINE"; return; }
  gestureStatus.textContent = "NOD DETECTED // ADVANCING TRACK";
  handleCommand("EDITH, next song");
});
document.getElementById("shakeBtn").addEventListener("click", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateY(-20deg)";
  setTimeout(() => { airpodsTilt.style.transform = "none"; }, 280);
  if (!state.capabilities.airpodsHeadGestures) { gestureStatus.textContent = "NEURAL MOTION OFFLINE"; return; }
  gestureStatus.textContent = "SHAKE DETECTED // AUDIO SUSPENDED";
  handleCommand("EDITH, pause the song");
});

// --- Siri-Style Mic SpeechRecognition (Auto-restarts & suppresses while EDITH speaks) ---
const micBtn = document.getElementById("micBtn");
const arMicBtn = document.getElementById("arMicBtn");
const continuousMicBtn = document.getElementById("continuousMicBtn");
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRec) {
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = false;

  const startListening = () => {
    if (!state.capabilities.voiceListener) {
      speak("VOX listener is offline in your Suit Matrix.");
      return;
    }
    if (state.isSpeaking) return;
    micBtn.classList.add("listening");
    micBtn.textContent = "🎙 LISTENING...";
    arMicBtn.classList.add("listening");
    arMicBtn.textContent = "🎙 LISTENING...";
    try { rec.start(); } catch {}
  };
  window.__startEdithMic = startListening;

  micBtn.addEventListener("click", () => {
    // Enable Siri-style continuous listening on mic click so "Hey EDITH" -> response -> command flows seamlessly!
    if (!state.continuousVox) {
      state.continuousVox = true;
      continuousMicBtn.classList.add("active");
      continuousMicBtn.textContent = "🔁 Hands-Free VOX: ON";
    }
    startListening();
  });
  arMicBtn.addEventListener("click", startListening);

  continuousMicBtn.addEventListener("click", () => {
    state.continuousVox = !state.continuousVox;
    continuousMicBtn.classList.toggle("active", state.continuousVox);
    continuousMicBtn.textContent = `🔁 Hands-Free VOX: ${state.continuousVox ? "ON" : "OFF"}`;
    if (state.continuousVox) startListening();
    else try { rec.stop(); } catch {}
  });

  rec.onresult = (e) => {
    if (state.isSpeaking) return;
    handleCommand(e.results[0][0].transcript);
  };
  rec.onend = () => {
    micBtn.classList.remove("listening");
    micBtn.textContent = "🎙 VOX MIC";
    arMicBtn.classList.remove("listening");
    arMicBtn.textContent = "🎙 Speak Now";
    if (state.continuousVox && !state.isSpeaking) {
      setTimeout(startListening, 300);
    }
  };
} else {
  const fallback = () => speak("Live mic requires Chrome, Edge, or Safari. Type or tap any tactical button!");
  micBtn.addEventListener("click", fallback);
  arMicBtn.addEventListener("click", fallback);
}

// --- Bridge Sync Button ---
document.getElementById("checkSystemBridgeBtn").addEventListener("click", async () => {
  await probeSystemMedia();
  if (state.chromeExtReady) {
    speak(`Chrome YouTube bridge connected, ${state.ownerName}. Active tab: ${state.devices.ios.externalTitle}.`);
  } else if (state.macBridgeReady) {
    speak(`Mac system bridge connected, ${state.ownerName}.`);
  } else {
    speak("Load the chrome-extension folder in chrome://extensions or run bridge/edith_mac_bridge.py to control your open YouTube tab.");
  }
});

// --- Voice, Theme, Volume & Controls ---
document.getElementById("voiceSelect").addEventListener("change", (e) => {
  state.selectedVoiceURI = e.target.value;
  const chosen = pickEdithVoice();
  document.getElementById("teleVoice").textContent = chosen ? chosen.name.split(" ")[0].toUpperCase() : "AUTO";
  speak(`Voice profile calibrated, ${state.ownerName}.`, "boot");
});

document.getElementById("testVoiceBtn").addEventListener("click", () => {
  speak(`Hello, ${state.ownerName}. E.D.I.T.H. tactical glasses online. All systems calibrated.`, "boot");
});

document.getElementById("themeSelect").addEventListener("change", (e) => {
  document.body.dataset.theme = e.target.value;
  playGlassesChime("ok");
});

document.getElementById("volSlider").addEventListener("input", async (e) => {
  const pct = Number(e.target.value);
  state.devices[state.activeDevice].volume = pct;
  await dispatchRealMedia("volumeSet", String(pct));
  renderAll();
});

document.getElementById("heroDemoBtn").addEventListener("click", () => {
  const steps = [
    [0, "Hey EDITH"],
    [2200, "play music"],
    [4600, "next song"],
    [7000, "pause the song"]
  ];
  steps.forEach(([delay, cmd]) => setTimeout(() => handleCommand(cmd), delay));
});

document.getElementById("voiceStyleSelect").addEventListener("change", (e) => {
  state.voiceStyle = e.target.value;
});

document.getElementById("runCommandBtn").addEventListener("click", () => {
  const inp = document.getElementById("commandInput");
  handleCommand(inp.value);
  inp.value = "";
});
document.getElementById("commandInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") { handleCommand(e.target.value); e.target.value = ""; }
});
document.querySelectorAll("[data-cmd]").forEach((btn) => {
  btn.addEventListener("click", () => handleCommand(btn.dataset.cmd));
});
document.getElementById("mwPlayPauseBtn").addEventListener("click", () => {
  const dev = state.devices[state.activeDevice];
  handleCommand(dev.playing ? "EDITH, pause the song" : "EDITH, play music");
});

document.querySelectorAll(".dev-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".dev-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.activeDevice = tab.dataset.device;
    playGlassesChime("ok");
    renderAll();
  });
});

document.querySelectorAll(".pnav").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".pnav").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".phone-pane").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.pane).classList.add("active");
  });
});

document.getElementById("phoneLockNowBtn").addEventListener("click", () => {
  state.locked = true;
  state.siriWindowUntil = 0;
  document.getElementById("lockError").textContent = "";
  playGlassesChime("lock");
  renderAll();
});
document.getElementById("unlockPinBtn").addEventListener("click", () => {
  const pin = document.getElementById("pinInput").value.trim();
  if (pin === "1947") {
    state.locked = false;
    document.getElementById("pinInput").value = "";
    document.getElementById("lockError").textContent = "";
    speak(`Biometric clearance verified. Welcome back, ${state.ownerName}.`, "boot");
    renderAll();
  } else {
    playGlassesChime("lock");
    document.getElementById("lockError").textContent = "Clearance denied. Demo PIN is 1947.";
  }
});
document.getElementById("unlockBioBtn").addEventListener("click", () => {
  state.locked = false;
  document.getElementById("lockError").textContent = "";
  speak(`Biometric scan confirmed. All systems online, ${state.ownerName}.`, "boot");
  renderAll();
});
document.getElementById("clearLogBtn").addEventListener("click", () => { activityLog.innerHTML = ""; });

function renderPipelineStage(idx) {
  const item = pipelineData[idx];
  document.getElementById("stageInspector").innerHTML = `
    <h3 style="margin:0 0 6px;color:var(--cyan)">${item.title}</h3>
    <p style="margin:0 0 8px;color:#8aa3c4">${item.desc}</p>
    <code style="color:var(--cyan);font-size:12px">${item.files}</code>
  `;
}
document.querySelectorAll(".pipe-node").forEach((node) => {
  node.addEventListener("click", () => {
    document.querySelectorAll(".pipe-node").forEach((n) => n.classList.remove("active"));
    node.classList.add("active");
    renderPipelineStage(Number(node.dataset.stage));
  });
});

renderToggles();
renderPipelineStage(0);
renderAll();
probeSystemMedia();
addLog("BOOT", `E.D.I.T.H. Tactical Glasses OS ready for ${state.ownerName}. Say "Hey EDITH" to begin.`);
