// EDITH Interactive Playground: Real Web Audio Synth Music + Speech Recognition + TTS + Dual-Phone Simulator

const state = {
  activeDevice: "ios",
  locked: false,
  audioStarted: false,
  pendingGesturePrompt: null,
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
        { title: "Starboy (Synthwave)", artist: "Kaushal's iPhone · EDITH Synth", notes: [220, 261.63, 329.63, 392.0], tempoMs: 360 },
        { title: "Blinding Lights (Pulse)", artist: "Kaushal's iPhone · EDITH Synth", notes: [293.66, 349.23, 440.0, 523.25], tempoMs: 300 },
        { title: "Levitating (Arp)", artist: "Kaushal's iPhone · EDITH Synth", notes: [246.94, 311.13, 369.99, 493.88], tempoMs: 330 }
      ]
    },
    android: {
      label: "AND",
      playing: false,
      trackIndex: 0,
      volume: 70,
      tracks: [
        { title: "Midnight City (Synth)", artist: "Kaushal's Android · EDITH Synth", notes: [261.63, 329.63, 392.0, 493.88], tempoMs: 340 },
        { title: "Nightcall (Bassline)", artist: "Kaushal's Android · EDITH Synth", notes: [196.0, 246.94, 293.66, 392.0], tempoMs: 400 },
        { title: "Instant Crush (Chords)", artist: "Kaushal's Android · EDITH Synth", notes: [233.08, 293.66, 349.23, 466.16], tempoMs: 350 }
      ]
    }
  }
};

const capMeta = {
  voiceListener: "Voice Listener",
  spokenNarration: "Spoken Narration (Say What I Do)",
  musicControl: "Music Control",
  ownerLock: "Owner Biometric & PIN Lock",
  wakePhraseGate: "Personal Wake-Phrase Gate",
  crossDeviceLink: "Cross-Device EDITH Link",
  airpodsHeadGestures: "AirPods Head Gestures"
};

const pipelineData = [
  {
    title: "01 · AirPods / Phone Microphone",
    desc: "Captures continuous speech (`SFSpeechRecognizer` / `SpeechRecognizer`) while dropping mic buffers whenever EDITH speaks so she never triggers herself.",
    files: "ios/App/Services/VoiceListener.swift · android/.../services/VoiceService.kt"
  },
  {
    title: "02 · Personal Owner Lock Gate",
    desc: "Before executing anything, EDITH verifies Face ID / BiometricPrompt + salted SHA-256 personal PIN stored strictly in Keychain / EncryptedSharedPreferences.",
    files: "ios/Core/Sources/EdithCore/OwnerSecurity.swift · android/.../core/OwnerSecurity.kt"
  },
  {
    title: "03 · Capability Toggles Enforcement",
    desc: "Every parsed intent is checked against `CapabilitySet`. If Music Control or Cross-Device Link is toggled OFF, EDITH refuses and tells you which toggle blocked it.",
    files: "ios/Core/Sources/EdithCore/Capabilities.swift · android/.../core/CapabilityKey.kt"
  },
  {
    title: "04 · Instant Local Router + EDITH Link",
    desc: "Local music commands run in 0ms (`MPMusicPlayerController` on iOS, `MediaSession` + `AudioManager` on Android). Cross-device commands sign an `edith-link/v1` HTTP/JSON packet.",
    files: "ios/Core/Sources/EdithCore/CommandRouter.swift · shared/EDITH_LINK_PROTOCOL.md"
  },
  {
    title: "05 · Spoken Action Confirmation",
    desc: "Every executed action speaks back clearly ('Paused the song.', 'Skipped to Blinding Lights.') and logs into the live Activity Feed.",
    files: "ios/App/Services/AudioService.swift · android/.../services/VoiceService.kt"
  }
];

// --- Web Audio Synth Engine (plays real audible demo music!) ---
let audioCtx = null;
let synthTimer = null;
let stepIdx = 0;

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

  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (!audioCtx) return;
  if (audioCtx.state === "suspended") audioCtx.resume();

  if (synthTimer) clearInterval(synthTimer);
  synthTimer = setInterval(() => {
    const dev = state.devices[state.activeDevice].playing
      ? state.devices[state.activeDevice]
      : (state.devices.ios.playing ? state.devices.ios : state.devices.android);
    if (!dev || !dev.playing || !document.getElementById("realAudioToggle").checked) return;
    const t = dev.tracks[dev.trackIndex];
    const freq = t.notes[stepIdx % t.notes.length];
    stepIdx += 1;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    const vol = Math.max(0.001, (dev.volume / 100) * 0.14);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
  }, track.tempoMs);
}

// --- Animated Waveform Canvas ---
const canvas = document.getElementById("waveCanvas");
const ctx2d = canvas.getContext("2d");
let wavePhase = 0;
let waveEnergy = 0.15;

function drawWave() {
  const w = canvas.width;
  const h = canvas.height;
  ctx2d.clearRect(0, 0, w, h);

  const anyPlaying = state.devices.ios.playing || state.devices.android.playing;
  const targetEnergy = anyPlaying ? 0.72 : 0.14;
  waveEnergy += (targetEnergy - waveEnergy) * 0.08;
  wavePhase += 0.08;

  const grad = ctx2d.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "#3b82f6");
  grad.addColorStop(0.5, "#a855f7");
  grad.addColorStop(1, "#38bdf8");

  ctx2d.strokeStyle = grad;
  ctx2d.lineWidth = 2.5;
  ctx2d.beginPath();
  for (let x = 0; x <= w; x += 4) {
    const norm = x / w;
    const env = Math.sin(norm * Math.PI);
    const y = h / 2 + Math.sin(norm * 14 + wavePhase) * (h * 0.36) * waveEnergy * env;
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
  document.getElementById("phoneOwnerBadge").textContent = `KAUSHAL · ${dev.label} · ${dev.playing ? "PLAYING" : "READY"}`;
  document.getElementById("miniReactor").classList.toggle("active", !locked);
  document.getElementById("phoneListeningStatus").textContent = dev.playing
    ? `Playing on ${dev.label} · Listening`
    : `Standby on ${dev.label} · Say "EDITH..."`;

  document.getElementById("mwState").textContent = dev.playing ? "PLAYING" : "PAUSED";
  document.getElementById("mwState").className = "mw-state" + (dev.playing ? "" : " paused");
  document.getElementById("mwTitle").textContent = track.title;
  document.getElementById("mwArtist").textContent = track.artist;
  document.getElementById("mwVolLabel").textContent = `${dev.volume}%`;
  document.getElementById("mwVolFill").style.width = `${dev.volume}%`;
  document.getElementById("mwPlayPauseBtn").textContent = dev.playing ? "⏸" : "▶";

  document.getElementById("linkIosPill").textContent = `${state.devices.ios.playing ? "PLAYING" : "PAUSED"} · ${state.devices.ios.volume}%`;
  document.getElementById("linkAndPill").textContent = `${state.devices.android.playing ? "PLAYING" : "PAUSED"} · ${state.devices.android.volume}%`;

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
      addLog("TOGGLE", `${label} -> ${e.target.checked ? "ON" : "OFF"}`);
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
  addLog("EDITH", text);
  if (document.getElementById("browserVoiceToggle").checked && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  }
}

function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  addLog("HEARD", text);
  const lower = text.toLowerCase();

  if (state.capabilities.ownerLock && state.locked) {
    speak("EDITH is locked for personal use. Unlock with Face ID or PIN 1947 first.");
    renderAll();
    return;
  }

  if (state.capabilities.wakePhraseGate && !/\b(edith|hey edith)\b/.test(lower)) {
    addLog("GATE", "Ignored (wake phrase 'EDITH' missing).");
    return;
  }

  if (lower.includes("lock yourself") || lower.includes("lock edith")) {
    state.locked = true;
    renderAll();
    speak("EDITH is now locked.");
    return;
  }

  if (!state.capabilities.musicControl) {
    speak("Music control is turned off in your EDITH toggles.");
    return;
  }

  const targetKey = lower.includes("android") ? "android" : (lower.includes("iphone") ? "ios" : state.activeDevice);
  const isCrossDevice = targetKey !== state.activeDevice;
  if (isCrossDevice && !state.capabilities.crossDeviceLink) {
    speak("Cross-device EDITH Link is turned off in your EDITH toggles.");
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
    if (isCrossDevice) addLog("LINK", `Signed ${action} sent to ${targetName}`);
  };

  if (lower.includes("pause") || lower.includes("stop")) {
    targetDev.playing = false;
    emitPacket("music.pause");
    renderAll();
    speak(isCrossDevice ? `Paused the song on ${targetName}.` : "Paused the song.");
    return;
  }

  if (lower.includes("next") || lower.includes("skip")) {
    targetDev.trackIndex = (targetDev.trackIndex + 1) % targetDev.tracks.length;
    targetDev.playing = true;
    emitPacket("music.next");
    renderAll();
    speak(`Skipped to ${targetDev.tracks[targetDev.trackIndex].title}.`);
    return;
  }

  if (lower.includes("previous") || lower.includes("back")) {
    targetDev.trackIndex = (targetDev.trackIndex - 1 + targetDev.tracks.length) % targetDev.tracks.length;
    targetDev.playing = true;
    emitPacket("music.previous");
    renderAll();
    speak(`Playing previous track ${targetDev.tracks[targetDev.trackIndex].title}.`);
    return;
  }

  if (lower.includes("what is playing") || lower.includes("what's playing")) {
    const t = targetDev.tracks[targetDev.trackIndex];
    emitPacket("music.nowPlaying");
    speak(`Currently playing ${t.title} at ${targetDev.volume} percent volume.`);
    return;
  }

  const volMatch = lower.match(/\b(\d{1,3})\b/);
  if (lower.includes("volume") && volMatch) {
    const pct = Math.min(100, Math.max(0, Number(volMatch[1])));
    targetDev.volume = pct;
    emitPacket("music.volumeSet", String(pct));
    renderAll();
    speak(`Volume set to ${pct} percent.`);
    return;
  }

  if (lower.includes("play") || lower.includes("resume")) {
    targetDev.playing = true;
    emitPacket("music.play");
    renderAll();
    speak("Resuming playback.");
    return;
  }

  speak("Music-first mode active. Try pause, play, next song, previous, or volume.");
}

// --- AirPods Interactive Tilt + Nod / Shake / Stem ---
const airpodsStage = document.getElementById("airpods-hud");
const airpodsTilt = document.getElementById("airpodsTilt");
const gestureStatus = document.getElementById("gestureStatus");

airpodsStage.addEventListener("mousemove", (e) => {
  const rect = airpodsStage.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width - 0.5;
  const y = (e.clientY - rect.top) / rect.height - 0.5;
  airpodsTilt.style.transform = `perspective(700px) rotateY(${x * 22}deg) rotateX(${-y * 18}deg)`;
});
airpodsStage.addEventListener("mouseleave", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateY(0deg) rotateX(0deg)";
});

document.getElementById("stemPressBtn").addEventListener("click", () => {
  gestureStatus.textContent = "Stem triple-press detected -> Toggling playback";
  const dev = state.devices[state.activeDevice];
  handleCommand(dev.playing ? "EDITH, pause the song" : "EDITH, play music");
});

document.getElementById("nodBtn").addEventListener("click", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateX(-18deg)";
  setTimeout(() => { airpodsTilt.style.transform = "none"; }, 280);
  if (!state.capabilities.airpodsHeadGestures) {
    gestureStatus.textContent = "AirPods Head Gestures are toggled OFF.";
    return;
  }
  gestureStatus.textContent = "Nod detected -> Confirmed next track!";
  handleCommand("EDITH, next song");
});

document.getElementById("shakeBtn").addEventListener("click", () => {
  airpodsTilt.style.transform = "perspective(700px) rotateY(-20deg)";
  setTimeout(() => { airpodsTilt.style.transform = "none"; }, 280);
  if (!state.capabilities.airpodsHeadGestures) {
    gestureStatus.textContent = "AirPods Head Gestures are toggled OFF.";
    return;
  }
  gestureStatus.textContent = "Shake detected -> Cancelled / paused music.";
  handleCommand("EDITH, pause the song");
});

// --- Browser SpeechRecognition Mic ---
const micBtn = document.getElementById("micBtn");
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = false;
  micBtn.addEventListener("click", () => {
    if (!state.capabilities.voiceListener) {
      speak("Voice listener is turned off in your EDITH toggles.");
      return;
    }
    micBtn.classList.add("listening");
    micBtn.textContent = "🎙 Listening...";
    rec.start();
  });
  rec.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    handleCommand(transcript);
  };
  rec.onend = () => {
    micBtn.classList.remove("listening");
    micBtn.textContent = "🎙 Speak to EDITH";
  };
} else {
  micBtn.addEventListener("click", () => {
    speak("Browser Speech Recognition works in Chrome/Edge/Safari. Try typing or clicking any command chip!");
  });
}

// --- Guided Demo Button ---
document.getElementById("heroDemoBtn").addEventListener("click", () => {
  const steps = [
    [0, "EDITH, play music"],
    [1800, "EDITH, next song"],
    [3600, "EDITH, pause the song on my Android"],
    [5400, "EDITH, pause the song"]
  ];
  steps.forEach(([delay, cmd]) => setTimeout(() => handleCommand(cmd), delay));
});

// --- Wire Inputs & Phone UI ---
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
  handleCommand(dev.playing ? "EDITH, pause the song" : "EDITH, play music");
});

document.querySelectorAll(".dev-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".dev-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.activeDevice = tab.dataset.device;
    addLog("SWITCH", `Focused phone simulator on ${state.activeDevice.toUpperCase()}`);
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
  addLog("SECURITY", "Owner Lock engaged.");
  renderAll();
});

document.getElementById("unlockPinBtn").addEventListener("click", () => {
  const pin = document.getElementById("pinInput").value.trim();
  if (pin === "1947") {
    state.locked = false;
    document.getElementById("pinInput").value = "";
    document.getElementById("lockError").textContent = "";
    speak("Welcome back, Kaushal.");
    renderAll();
  } else {
    document.getElementById("lockError").textContent = "Incorrect PIN. Demo PIN is 1947.";
  }
});

document.getElementById("unlockBioBtn").addEventListener("click", () => {
  state.locked = false;
  document.getElementById("lockError").textContent = "";
  speak("Biometric verification passed. Welcome back, Kaushal.");
  renderAll();
});

document.getElementById("clearLogBtn").addEventListener("click", () => {
  activityLog.innerHTML = "";
});

// --- Pipeline Explorer ---
function renderPipelineStage(idx) {
  const item = pipelineData[idx];
  document.getElementById("stageInspector").innerHTML = `
    <h3 style="margin:0 0 6px">${item.title}</h3>
    <p style="margin:0 0 8px;color:#98a2b3">${item.desc}</p>
    <code style="color:#38bdf8;font-size:12px">${item.files}</code>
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
addLog("READY", "Interactive EDITH Personal Edition loaded.");
