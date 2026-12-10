// E.D.I.T.H. Stark Tactical OS Interactive Engine

const state = {
  activeDevice: "ios",
  locked: false,
  voiceStyle: "stark",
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
  wakePhraseGate: "Wake-Phrase Gate (\"EDITH\")",
  crossDeviceLink: "Stark Link (iOS ↔ Android)",
  airpodsHeadGestures: "Neural Motion · AirPods"
};

const pipelineData = [
  {
    title: "01 · VOX & AirPods Microphone",
    desc: "Always-on speech capture (`SFSpeechRecognizer` / `SpeechRecognizer`) with RMS energy feed driving the Arc Reactor core and mic suppression while E.D.I.T.H. speaks.",
    files: "ios/App/Services/VoiceListener.swift · android/.../services/VoiceService.kt"
  },
  {
    title: "02 · Stark Biometric & PIN Shield",
    desc: "Restricts activation exclusively to Kaushal via Face ID / BiometricPrompt + salted SHA-256 PIN in Keychain / EncryptedSharedPreferences, plus instant `EDITH omega lock`.",
    files: "ios/Core/Sources/EdithCore/OwnerSecurity.swift · android/.../core/OwnerSecurity.kt"
  },
  {
    title: "03 · Suit Subsystem Matrix (Toggles)",
    desc: "Every intent is checked against `CapabilitySet`. If Acoustics or Stark Link is offline in your toggles, E.D.I.T.H. blocks execution and tells you why.",
    files: "ios/Core/Sources/EdithCore/Capabilities.swift · android/.../core/CapabilityKey.kt"
  },
  {
    title: "04 · Instant Local Router + Stark Link v1",
    desc: "Deterministic 0ms local router (`CommandRouter`) controls Apple Music / Android `MediaSession` & `AudioManager`, or dispatches SHA-256 signed `edith-link/v1` packets across devices.",
    files: "ios/Core/Sources/EdithCore/CommandRouter.swift · shared/EDITH_LINK_PROTOCOL.md"
  },
  {
    title: "05 · Stark Tactical Voice Confirmation",
    desc: "Speaks back every action in `Stark Tactical` (\"Audio suspended, Boss.\") or `Concise Standard` mode and logs full telemetry.",
    files: "ios/Core/Sources/EdithCore/StarkVoice.swift · android/.../core/StarkVoice.kt"
  }
];

// --- Web Audio Engine (Music Synth + Stark UI SFX) ---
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

function playHudChime(kind = "ok") {
  if (!document.getElementById("hudSfxToggle").checked) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  const now = ctx.currentTime;
  if (kind === "lock") {
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.16);
  } else {
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.1);
  }
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.19);
}

function syncAudioEngine() {
  const realOn = document.getElementById("realAudioToggle").checked;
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
    if (!dev || !dev.playing || !document.getElementById("realAudioToggle").checked) return;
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
  const anyPlaying = state.devices.ios.playing || state.devices.android.playing;
  waveEnergy += ((anyPlaying ? 0.78 : 0.16) - waveEnergy) * 0.08;
  wavePhase += 0.09;

  ctx2d.strokeStyle = "#00f0ff";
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
  const track = dev.tracks[dev.trackIndex];
  const locked = state.capabilities.ownerLock && state.locked;

  phoneLockOverlay.classList.toggle("hidden", !locked);
  phoneBody.classList.toggle("hidden", locked);

  document.getElementById("activeDeviceLabel").textContent = dev.label;
  document.getElementById("phoneOwnerBadge").textContent = `BOSS: KAUSHAL // ${dev.label}`;
  document.getElementById("miniReactor").classList.toggle("active", !locked);
  document.getElementById("phoneListeningStatus").textContent = dev.playing
    ? `ACOUSTICS ONLINE // ${dev.label}`
    : `ARC CORE STANDBY // ${dev.label}`;

  document.getElementById("mwState").textContent = dev.playing ? "ONLINE" : "PAUSED";
  document.getElementById("mwState").className = "mw-state" + (dev.playing ? "" : " paused");
  document.getElementById("mwTitle").textContent = track.title;
  document.getElementById("mwArtist").textContent = track.artist;
  document.getElementById("mwVolLabel").textContent = `${dev.volume}%`;
  document.getElementById("mwVolFill").style.width = `${dev.volume}%`;
  document.getElementById("mwPlayPauseBtn").textContent = dev.playing ? "⏸" : "▶";

  document.getElementById("linkIosPill").textContent = `${state.devices.ios.playing ? "ONLINE" : "PAUSED"} · ${state.devices.ios.volume}%`;
  document.getElementById("linkAndPill").textContent = `${state.devices.android.playing ? "ONLINE" : "PAUSED"} · ${state.devices.android.volume}%`;

  document.getElementById("teleAcoustics").textContent = state.capabilities.musicControl ? "ARMED" : "OFFLINE";
  document.getElementById("teleLink").textContent = state.capabilities.crossDeviceLink ? "iOS ↔ AND · SHA-256" : "OFFLINE";
  document.getElementById("teleShield").textContent = locked ? "LOCKED" : (state.capabilities.ownerLock ? "ARMED" : "BYPASSED");

  heroAura.classList.toggle("active", !locked && (dev.playing || state.capabilities.voiceListener));
  edgeGlow.classList.toggle("active", !locked && dev.playing);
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
      playHudChime("ok");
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

function speak(text) {
  edithReply.textContent = text;
  if (!state.capabilities.spokenNarration) {
    addLog("MUTED", `(Spoken narration OFF) ${text}`);
    return;
  }
  addLog("E.D.I.T.H.", text);
  if (document.getElementById("browserVoiceToggle").checked && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.06;
    window.speechSynthesis.speak(u);
  }
}

function formatReply(action, dev, isCrossDevice, targetName) {
  const stark = state.voiceStyle === "stark";
  const prefix = isCrossDevice ? `Via Stark Link on ${targetName}: ` : "";
  const t = dev.tracks[dev.trackIndex];
  if (!stark) {
    switch (action) {
      case "pause": return prefix + "Paused the song.";
      case "play": return prefix + "Resuming playback.";
      case "next": return prefix + `Skipped to ${t.title}.`;
      case "prev": return prefix + `Playing previous track ${t.title}.`;
      case "now": return prefix + `Currently playing ${t.title} at ${dev.volume} percent.`;
      case "vol": return prefix + `Volume set to ${dev.volume} percent.`;
    }
  }
  switch (action) {
    case "pause": return prefix + "Audio suspended, Boss. Standing by.";
    case "play": return prefix + "Acoustics online. Resuming playback.";
    case "next": return prefix + `Advancing track to ${t.title}.`;
    case "prev": return prefix + `Rewinding to ${t.title}.`;
    case "now": return prefix + `Active track: ${t.title}, gain at ${dev.volume} percent.`;
    case "vol": return prefix + `Output gain calibrated to ${dev.volume} percent.`;
  }
  return text;
}

function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  addLog("VOX", text);
  const lower = text.toLowerCase();

  if (state.capabilities.ownerLock && state.locked) {
    playHudChime("lock");
    speak("E.D.I.T.H. biometric lock engaged. Verify PIN 1947 or biometrics first.");
    renderAll();
    return;
  }

  if (state.capabilities.wakePhraseGate && !/\b(edith|hey edith)\b/.test(lower)) {
    addLog("GATE", "Ignored (wake phrase 'EDITH' missing).");
    return;
  }

  if (lower.includes("omega lock") || lower.includes("lock yourself") || lower.includes("lock edith")) {
    state.locked = true;
    playHudChime("lock");
    renderAll();
    speak("E.D.I.T.H. biometric lock engaged. Standing by for Kaushal.");
    return;
  }

  if (lower.includes("status report") || lower.includes("diagnostics")) {
    playHudChime("ok");
    const acoustics = state.capabilities.musicControl ? "online" : "offline";
    const link = state.capabilities.crossDeviceLink ? "armed" : "offline";
    const shield = state.capabilities.ownerLock ? "active" : "bypassed";
    speak(
      state.voiceStyle === "stark"
        ? `All systems nominal for Kaushal. Acoustics ${acoustics}, Stark Link ${link}, Biometric Shield ${shield}.`
        : `Music ${acoustics}, Stark Link ${link}, Owner Lock ${shield}.`
    );
    return;
  }

  if (!state.capabilities.musicControl) {
    playHudChime("lock");
    speak("Acoustics subsystem is offline in your Suit Matrix toggles.");
    return;
  }

  const targetKey = lower.includes("android") ? "android" : (lower.includes("iphone") ? "ios" : state.activeDevice);
  const isCrossDevice = targetKey !== state.activeDevice;
  if (isCrossDevice && !state.capabilities.crossDeviceLink) {
    playHudChime("lock");
    speak("Stark Link is offline in your Suit Matrix toggles.");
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

  if (lower.includes("pause") || lower.includes("stop") || lower.includes("kill")) {
    targetDev.playing = false;
    playHudChime("ok");
    emitPacket("music.pause");
    renderAll();
    speak(formatReply("pause", targetDev, isCrossDevice, targetName));
    return;
  }

  if (lower.includes("next") || lower.includes("skip")) {
    targetDev.trackIndex = (targetDev.trackIndex + 1) % targetDev.tracks.length;
    targetDev.playing = true;
    playHudChime("ok");
    emitPacket("music.next");
    renderAll();
    speak(formatReply("next", targetDev, isCrossDevice, targetName));
    return;
  }

  if (lower.includes("previous") || lower.includes("back")) {
    targetDev.trackIndex = (targetDev.trackIndex - 1 + targetDev.tracks.length) % targetDev.tracks.length;
    targetDev.playing = true;
    playHudChime("ok");
    emitPacket("music.previous");
    renderAll();
    speak(formatReply("prev", targetDev, isCrossDevice, targetName));
    return;
  }

  if (lower.includes("what is playing") || lower.includes("what's playing")) {
    playHudChime("ok");
    emitPacket("music.nowPlaying");
    speak(formatReply("now", targetDev, isCrossDevice, targetName));
    return;
  }

  const volMatch = lower.match(/\b(\d{1,3})\b/);
  if (lower.includes("volume") && volMatch) {
    const pct = Math.min(100, Math.max(0, Number(volMatch[1])));
    targetDev.volume = pct;
    playHudChime("ok");
    emitPacket("music.volumeSet", String(pct));
    renderAll();
    speak(formatReply("vol", targetDev, isCrossDevice, targetName));
    return;
  }

  if (lower.includes("play") || lower.includes("resume")) {
    targetDev.playing = true;
    playHudChime("ok");
    emitPacket("music.play");
    renderAll();
    speak(formatReply("play", targetDev, isCrossDevice, targetName));
    return;
  }

  speak("Acoustics & diagnostics online, Boss. Try kill the music, next track, or status report.");
}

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
  handleCommand(dev.playing ? "EDITH, kill the music" : "EDITH, play music");
});
document.getElementById("nodBtn").addEventListener("click", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateX(-18deg)";
  setTimeout(() => { airpodsTilt.style.transform = "none"; }, 280);
  if (!state.capabilities.airpodsHeadGestures) {
    gestureStatus.textContent = "NEURAL MOTION OFFLINE IN MATRIX";
    return;
  }
  gestureStatus.textContent = "NOD DETECTED // ADVANCING TRACK";
  handleCommand("EDITH, next song");
});
document.getElementById("shakeBtn").addEventListener("click", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateY(-20deg)";
  setTimeout(() => { airpodsTilt.style.transform = "none"; }, 280);
  if (!state.capabilities.airpodsHeadGestures) {
    gestureStatus.textContent = "NEURAL MOTION OFFLINE IN MATRIX";
    return;
  }
  gestureStatus.textContent = "SHAKE DETECTED // AUDIO SUSPENDED";
  handleCommand("EDITH, kill the music");
});

// --- Mic SpeechRecognition ---
const micBtn = document.getElementById("micBtn");
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = false;
  micBtn.addEventListener("click", () => {
    if (!state.capabilities.voiceListener) {
      speak("VOX listener is offline in your Suit Matrix.");
      return;
    }
    micBtn.classList.add("listening");
    micBtn.textContent = "🎙 LISTENING...";
    rec.start();
  });
  rec.onresult = (e) => handleCommand(e.results[0][0].transcript);
  rec.onend = () => {
    micBtn.classList.remove("listening");
    micBtn.textContent = "🎙 VOX MIC";
  };
} else {
  micBtn.addEventListener("click", () => {
    speak("Browser Speech Recognition requires Chrome, Edge, or Safari. Type or click any tactical command!");
  });
}

document.getElementById("heroDemoBtn").addEventListener("click", () => {
  const steps = [
    [0, "EDITH, status report"],
    [2200, "EDITH, play music"],
    [4400, "EDITH, next song"],
    [6600, "EDITH, pause the song on my Android"],
    [8800, "EDITH, kill the music"]
  ];
  steps.forEach(([delay, cmd]) => setTimeout(() => handleCommand(cmd), delay));
});

document.getElementById("voiceStyleSelect").addEventListener("change", (e) => {
  state.voiceStyle = e.target.value;
  addLog("VOX-MODE", `Switched to ${state.voiceStyle === "stark" ? "Stark Tactical" : "Concise Standard"}`);
});

document.getElementById("runCommandBtn").addEventListener("click", () => {
  const inp = document.getElementById("commandInput");
  handleCommand(inp.value);
  inp.value = "";
});
document.getElementById("commandInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    handleCommand(e.target.value);
    e.target.value = "";
  }
});
document.querySelectorAll("[data-cmd]").forEach((btn) => {
  btn.addEventListener("click", () => handleCommand(btn.dataset.cmd));
});
document.getElementById("mwPlayPauseBtn").addEventListener("click", () => {
  const dev = state.devices[state.activeDevice];
  handleCommand(dev.playing ? "EDITH, kill the music" : "EDITH, play music");
});

document.querySelectorAll(".dev-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".dev-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.activeDevice = tab.dataset.device;
    playHudChime("ok");
    addLog("NODE", `Switched cockpit target to ${state.activeDevice.toUpperCase()}`);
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
  document.getElementById("lockError").textContent = "";
  playHudChime("lock");
  addLog("SHIELD", "Omega Lock engaged.");
  renderAll();
});

document.getElementById("unlockPinBtn").addEventListener("click", () => {
  const pin = document.getElementById("pinInput").value.trim();
  if (pin === "1947") {
    state.locked = false;
    document.getElementById("pinInput").value = "";
    document.getElementById("lockError").textContent = "";
    playHudChime("ok");
    speak("Biometric clearance verified. Welcome back, Boss.");
    renderAll();
  } else {
    playHudChime("lock");
    document.getElementById("lockError").textContent = "Clearance denied. Demo PIN is 1947.";
  }
});

document.getElementById("unlockBioBtn").addEventListener("click", () => {
  state.locked = false;
  document.getElementById("lockError").textContent = "";
  playHudChime("ok");
  speak("Biometric scan confirmed. All systems online, Kaushal.");
  renderAll();
});

document.getElementById("clearLogBtn").addEventListener("click", () => {
  activityLog.innerHTML = "";
});

function renderPipelineStage(idx) {
  const item = pipelineData[idx];
  document.getElementById("stageInspector").innerHTML = `
    <h3 style="margin:0 0 6px;color:#00f0ff">${item.title}</h3>
    <p style="margin:0 0 8px;color:#8aa3c4">${item.desc}</p>
    <code style="color:#00f0ff;font-size:12px">${item.files}</code>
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
addLog("BOOT", "E.D.I.T.H. Stark Tactical OS initialized for Kaushal.");
