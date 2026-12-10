// E.D.I.T.H. Personal Glasses Web OS — Pure E.D.I.T.H. + Chrome All-Tabs + Siri Voice Flow

const STORAGE_CAPS = "edith_caps_v2";
const STORAGE_LOCK_HASH = "edith_owner_hash_v2";
const STORAGE_LOCK_SALT = "edith_owner_salt_v2";
const STORAGE_MEMORY = "edith_memory_v1";

const state = {
  ownerName: "Kaushal",
  locked: false,
  alwaysListening: false,
  isListening: false,
  isSpeaking: false,
  siriWindowUntil: 0,
  siriTimer: null,
  speakSafetyTimer: null,
  speechLang: detectDefaultLang(),
  micLevel: 0,
  selectedVoiceURI: "auto",
  extConnected: false,
  tabs: [],
  activeMediaTabId: null,
  activeMediaTitle: "",
  activeMediaPlaying: false,
  activeMediaVolume: 100,
  capabilities: loadCapabilities()
};

const CAP_META = [
  { key: "wakePhraseGate", label: "Siri Wake Gate (Require \"Hey EDITH\")" },
  { key: "spokenNarration", label: "Spoken Confirmation (Glasses Voice)" },
  { key: "musicControl", label: "Media Control (YouTube / Spotify / Web)" },
  { key: "tabControl", label: "All Chrome Tabs (Switch / Mute / Open / Close)" },
  { key: "assistantTools", label: "Assistant Tools (Wiki / Search / Memory / Time / Math)" },
  { key: "ownerLock", label: "Personal Passcode Lock" }
];

function detectDefaultLang() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (tz.includes("Kolkata") || tz.includes("Calcutta")) return "en-IN";
  } catch {}
  if (navigator.language === "en-IN" || navigator.language === "en-GB") return navigator.language;
  return "en-US";
}

function loadCapabilities() {
  const defaults = {
    wakePhraseGate: true,
    spokenNarration: true,
    musicControl: true,
    tabControl: true,
    assistantTools: true,
    ownerLock: false
  };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_CAPS) || "null");
    return saved ? { ...defaults, ...saved } : defaults;
  } catch {
    return defaults;
  }
}

function saveCapabilities() {
  localStorage.setItem(STORAGE_CAPS, JSON.stringify(state.capabilities));
}

async function sha256Hex(text) {
  if (window.crypto && window.crypto.subtle) {
    const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return btoa(text);
}

function hasPasscodeConfigured() {
  return Boolean(localStorage.getItem(STORAGE_LOCK_HASH));
}

// --- Chrome Extension Transport (with handshake & 3s timeout) ---
const pendingExt = new Map();

window.addEventListener("message", (event) => {
  if (event.source !== window || !event.data) return;
  if (event.data.source === "edith-extension-ready") {
    state.extConnected = true;
    refreshChromeState();
    return;
  }
  if (event.data.source === "edith-extension") {
    const fn = pendingExt.get(event.data.requestId);
    if (fn) {
      pendingExt.delete(event.data.requestId);
      fn(event.data.response);
    }
  }
});

function callExtension(action, argument = "", tabId = null) {
  return new Promise((resolve) => {
    const requestId = "req-" + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => {
      pendingExt.delete(requestId);
      resolve({ ok: false, timeout: true, message: "Chrome extension timed out." });
    }, 3000);

    pendingExt.set(requestId, (resp) => {
      clearTimeout(timer);
      resolve(resp || { ok: false });
    });

    window.postMessage({ source: "edith-web", requestId, action, argument, tabId }, "*");
  });
}

async function refreshChromeState() {
  const res = await callExtension("ping");
  if (res && res.ok) {
    state.extConnected = true;
    state.tabs = Array.isArray(res.tabs) ? res.tabs : [];
    if (res.mediaTab) {
      state.activeMediaTabId = res.mediaTab.id;
      state.activeMediaTitle = res.mediaTab.title || "Chrome Media";
      state.activeMediaPlaying = Boolean(res.mediaTab.playing);
      if (typeof res.mediaTab.volumePercent === "number") {
        state.activeMediaVolume = res.mediaTab.volumePercent;
      }
    } else if (state.tabs.length > 0) {
      state.activeMediaTitle = "No media tab playing";
      state.activeMediaPlaying = false;
    }
  } else {
    state.extConnected = false;
  }
  renderUI();
}

// --- Glasses Female Voice + Safe Chime ---
let voicesCache = [];
const FEMALE_HINTS = [
  "ava", "zoe", "samantha", "aria", "jenny", "google us english",
  "google uk english female", "serena", "allison", "victoria", "karen", "moira", "siri"
];

function scoreVoice(v) {
  const n = (v.name || "").toLowerCase();
  const l = (v.lang || "").toLowerCase();
  let s = l.startsWith("en") ? 10 : 0;
  if (l === "en-us" || l === "en-gb") s += 4;
  if (n.includes("natural") || n.includes("premium") || n.includes("enhanced")) s += 14;
  if (FEMALE_HINTS.some((h) => n.includes(h))) s += 16;
  if (n.includes("male") && !n.includes("female")) s -= 20;
  if (["daniel", "alex", "fred", "aaron", "arthur", "rishi"].some((m) => n.includes(m))) s -= 18;
  return s;
}

function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  const raw = window.speechSynthesis.getVoices();
  if (!raw.length) return;
  voicesCache = [...raw].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  const sel = document.getElementById("voiceSelect");
  sel.innerHTML = `<option value="auto">Auto: E.D.I.T.H. Glasses Voice</option>`;
  voicesCache.filter((v) => v.lang.toLowerCase().startsWith("en")).slice(0, 16).forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    sel.appendChild(opt);
  });
}

function chosenVoice() {
  if (!voicesCache.length) return null;
  if (state.selectedVoiceURI !== "auto") {
    return voicesCache.find((v) => v.voiceURI === state.selectedVoiceURI) || voicesCache[0];
  }
  return voicesCache[0];
}

if ("speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

let audioCtx = null;
function playChime(kind = "ok") {
  if (!document.getElementById("chimeToggle").checked) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    if (kind === "lock") {
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
    } else if (kind === "wake") {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1320, now + 0.12);
    } else {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
    }
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } catch {}
}

function speak(text, chimeKind = "ok", onComplete = null) {
  document.getElementById("edithReply").textContent = text;
  addLog("EDITH", text);

  const ttsEnabled = state.capabilities.spokenNarration && document.getElementById("ttsToggle").checked;
  if (!ttsEnabled || !("speechSynthesis" in window)) {
    playChime(chimeKind);
    if (onComplete) onComplete();
    return;
  }

  playChime(chimeKind);
  clearTimeout(state.speakSafetyTimer);
  state.isSpeaking = true;
  pauseMicForSpeech();
  renderUI();

  const finishSpeaking = () => {
    clearTimeout(state.speakSafetyTimer);
    if (!state.isSpeaking) return;
    state.isSpeaking = false;
    renderUI();
    if (onComplete) onComplete();
    resumeMicAfterSpeech();
  };

  // Watchdog ensures Chrome TTS can never leave E.D.I.T.H. permanently deaf
  state.speakSafetyTimer = setTimeout(finishSpeaking, 6500);

  try {
    window.speechSynthesis.cancel();
    setTimeout(() => {
      try {
        window.speechSynthesis.resume();
        const u = new SpeechSynthesisUtterance(text);
        const v = chosenVoice();
        if (v) u.voice = v;
        u.pitch = 1.04;
        u.rate = 1.03;
        u.onend = finishSpeaking;
        u.onerror = finishSpeaking;
        window.speechSynthesis.speak(u);
      } catch {
        finishSpeaking();
      }
    }, 45);
  } catch {
    finishSpeaking();
  }
}

// --- Siri-Style SpeechRecognition + Real Mic Level Meter ---
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let recGeneration = 0;
let restartTimer = null;
let micMeterStarted = false;

async function ensureMicAccess() {
  if (micMeterStarted) return true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micMeterStarted = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") await audioCtx.resume();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const sampleLoop = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        state.micLevel = Math.min(1, Math.sqrt(sum / data.length) * 5);
        requestAnimationFrame(sampleLoop);
      };
      requestAnimationFrame(sampleLoop);
    }
    return true;
  } catch (err) {
    state.alwaysListening = false;
    document.getElementById("liveTranscript").textContent = "Microphone blocked. Allow mic permission in Chrome.";
    addLog("ERROR", `Mic permission error: ${err && err.message ? err.message : "denied"}`);
    renderUI();
    return false;
  }
}

function pauseMicForSpeech() {
  clearTimeout(restartTimer);
  recGeneration += 1;
  if (recognition) {
    try { recognition.abort(); } catch {}
    recognition = null;
  }
  state.isListening = false;
}

function resumeMicAfterSpeech() {
  clearTimeout(restartTimer);
  if (state.alwaysListening && !state.isSpeaking && !state.locked) {
    restartTimer = setTimeout(startRecognition, 220);
  }
}

function startRecognition() {
  if (!SpeechRec) {
    speak("Voice recognition requires Chrome, Edge, or Safari. You can type commands below.");
    return;
  }
  if (state.isSpeaking || state.locked || state.isListening || !state.alwaysListening) return;

  clearTimeout(restartTimer);
  recGeneration += 1;
  const myGen = recGeneration;

  const rec = new SpeechRec();
  rec.lang = state.speechLang || "en-IN";
  rec.interimResults = true;
  rec.continuous = false;
  recognition = rec;

  rec.onstart = () => {
    if (myGen !== recGeneration) return;
    state.isListening = true;
    renderUI();
  };

  rec.onresult = (event) => {
    if (myGen !== recGeneration || state.isSpeaking) return;
    let interim = "";
    let finalText = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const txt = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalText += txt;
      else interim += txt;
    }
    if (interim.trim()) {
      document.getElementById("liveTranscript").textContent = `"${interim.trim()}..."`;
    }
    if (finalText.trim()) {
      document.getElementById("liveTranscript").textContent = `"${finalText.trim()}"`;
      handleCommand(finalText.trim());
    }
  };

  rec.onerror = (event) => {
    if (myGen !== recGeneration) return;
    state.isListening = false;
    const err = event && event.error ? event.error : "unknown";
    if (err === "not-allowed" || err === "service-not-allowed") {
      state.alwaysListening = false;
      document.getElementById("liveTranscript").textContent = "Microphone permission blocked in Chrome.";
      addLog("ERROR", "Allow microphone access in Chrome's address bar lock icon.");
    } else if (err === "audio-capture") {
      state.alwaysListening = false;
      document.getElementById("liveTranscript").textContent = "No microphone detected by Chrome.";
      addLog("ERROR", "Check macOS System Settings > Privacy & Security > Microphone > Chrome.");
    } else if (err !== "no-speech" && err !== "aborted") {
      addLog("MIC", `Speech recognition retry (${err})`);
    }
    renderUI();
  };

  rec.onend = () => {
    if (myGen !== recGeneration) return;
    state.isListening = false;
    recognition = null;
    renderUI();
    if (state.alwaysListening && !state.isSpeaking && !state.locked) {
      restartTimer = setTimeout(startRecognition, 220);
    }
  };

  try {
    rec.start();
  } catch (err) {
    state.isListening = false;
    recognition = null;
    addLog("MIC", `Start retry: ${err && err.message ? err.message : "busy"}`);
    if (state.alwaysListening && !state.isSpeaking) {
      restartTimer = setTimeout(startRecognition, 450);
    }
  }
}

// --- Command Execution ---
function openSiriWindow() {
  state.siriWindowUntil = Date.now() + 15000;
  clearTimeout(state.siriTimer);
  state.siriTimer = setTimeout(() => {
    state.siriWindowUntil = 0;
    renderUI();
  }, 15200);
  renderUI();
}

async function handleCommand(raw) {
  const text = (raw || "").trim();
  if (!text) return;
  addLog("HEARD", text);
  const lower = text.toLowerCase();

  if (state.capabilities.ownerLock && state.locked) {
    speak(`E.D.I.T.H. is locked, ${state.ownerName}. Enter your personal passcode.`, "lock");
    return;
  }

  // Match optional greeting + loose EDITH wake aliases from speech-to-text
  const wakeRe = /^(?:(?:hey|hi|ok|okay|yo|a|the)\s+)?(?:edith|edit|editha|eddie|edie|adith|adit|aditi|idith|edeth|edis|edet|edith's|add it|head it|he did|hey did|e\s*d\s*i\s*t\s*h)\b[,\s]*/i;
  const hasWake = wakeRe.test(lower);
  const inWindow = Date.now() < state.siriWindowUntil;

  if (state.capabilities.wakePhraseGate && !hasWake && !inWindow) {
    document.getElementById("liveTranscript").textContent = `Heard "${text}" — say "Hey EDITH" first (or turn off Siri Wake Gate in Permissions).`;
    addLog("GATE", `Ignored "${text}" (say "Hey EDITH" first).`);
    return;
  }

  const cmd = hasWake ? lower.replace(wakeRe, "").trim() : lower;

  // "Hey EDITH" alone -> respond with Kaushal's name & wait
  if (!cmd) {
    openSiriWindow();
    speak(`Yes, ${state.ownerName}? I'm listening.`, "wake");
    return;
  }

  openSiriWindow();

  if (cmd.includes("lock") && (cmd.includes("edith") || cmd.includes("yourself") || cmd.includes("omega"))) {
    await lockNow();
    return;
  }

  if (cmd.includes("diagnostics") || cmd.includes("status report") || cmd.includes("system status")) {
    await refreshChromeState();
    const bridgeTxt = state.extConnected ? `${state.tabs.length} Chrome tabs connected` : "Chrome extension not connected";
    let macTxt = "";
    try {
      const macResp = await fetch("http://127.0.0.1:4849");
      if (macResp.ok) {
        const macData = await macResp.json();
        if (macData.cpuPercent !== undefined) {
          macTxt = ` Mac CPU ${macData.cpuPercent} percent, battery ${macData.batteryPercent} percent.`;
        }
      }
    } catch {}
    speak(`All systems nominal, ${state.ownerName}. ${bridgeTxt}.${macTxt}`);
    return;
  }

  // --- Virtual Assistant Skills (Connected from Edith-Virtual-Assistant) ---
  if (cmd === "hello" || cmd === "hi" || cmd.startsWith("hello ") || cmd.startsWith("hi ")) {
    speak(`Hello, ${state.ownerName}. Ready when you are.`);
    return;
  }

  if (cmd.includes("who are you") || cmd.includes("what is edith") || cmd.includes("edith stand for") || cmd.includes("your name")) {
    speak(`I am E.D.I.T.H. — Even Dead, I'm The Hero. Your personal assistant, ${state.ownerName}.`);
    return;
  }

  if (cmd.includes("how are you")) {
    speak(`Running smoothly and standing by for you, ${state.ownerName}.`);
    return;
  }

  if (cmd.includes("go to sleep") || cmd === "sleep" || cmd === "stop listening") {
    state.alwaysListening = false;
    state.siriWindowUntil = 0;
    pauseMicForSpeech();
    renderUI();
    speak(`Standing down, ${state.ownerName}. Click Activate E.D.I.T.H. whenever you need me.`);
    return;
  }

  if (cmd.includes("time")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const nowStr = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    speak(`It is ${nowStr}, ${state.ownerName}.`);
    return;
  }

  if (cmd.includes("date") || cmd.includes("what day is")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const dateStr = new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    speak(`Today is ${dateStr}.`);
    return;
  }

  if (cmd.includes("remember that") || cmd.startsWith("remember ")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const note = cmd.replace(/^remember(?:\s+that)?\s*/i, "").trim();
    if (!note) { speak(`Tell me what to remember, ${state.ownerName}.`); return; }
    const notes = JSON.parse(localStorage.getItem(STORAGE_MEMORY) || "[]");
    notes.unshift({ text: note, at: new Date().toLocaleTimeString() });
    localStorage.setItem(STORAGE_MEMORY, JSON.stringify(notes.slice(0, 20)));
    speak(`Got it, ${state.ownerName}. I'll remember: ${note}.`);
    return;
  }

  if (cmd.includes("do you know anything") || cmd.includes("what do you remember") || cmd.includes("recall")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const notes = JSON.parse(localStorage.getItem(STORAGE_MEMORY) || "[]");
    if (!notes.length) {
      speak(`You haven't asked me to remember anything yet, ${state.ownerName}.`);
    } else {
      speak(`Here is your latest note: ${notes[0].text}.`);
    }
    return;
  }

  if (cmd.startsWith("wikipedia ") || cmd.startsWith("wiki ")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const topic = cmd.replace(/^(?:wikipedia|wiki)\s+/i, "").trim();
    if (!topic) { speak("What should I look up on Wikipedia?"); return; }
    try {
      const resp = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`);
      if (!resp.ok) { speak(`I couldn't find a Wikipedia entry for ${topic}.`); return; }
      const data = await resp.json();
      const summary = (data.extract || "").split(". ").slice(0, 2).join(". ");
      speak(summary || `Found ${data.title}, but no summary was available.`);
    } catch {
      speak(`Could not reach Wikipedia right now, ${state.ownerName}.`);
    }
    return;
  }

  if (cmd.startsWith("search ") || cmd.startsWith("google ")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const q = cmd.replace(/^(?:search|google)\s+(?:for\s+)?/i, "").trim();
    if (!q) { speak("What would you like me to search?"); return; }
    const res = await callExtension("openUrl", q);
    if (res && res.ok) {
      setTimeout(refreshChromeState, 900);
      speak(`Searching for ${q} in Chrome, ${state.ownerName}.`);
    } else {
      window.open(`https://www.google.com/search?q=${encodeURIComponent(q)}`, "_blank", "noopener");
      speak(`Opened search for ${q}.`);
    }
    return;
  }

  if (cmd.startsWith("do math ") || cmd.startsWith("math ") || cmd.startsWith("calculate ")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const expr = cmd
      .replace(/^(?:do\s+math|math|calculate)\s+/i, "")
      .replace(/\bplus\b/g, "+")
      .replace(/\bminus\b/g, "-")
      .replace(/\btimes\b|\bmultiplied by\b/g, "*")
      .replace(/\bdivided by\b/g, "/")
      .trim();
    if (/^[0-9+\-*/().\s%]+$/.test(expr)) {
      try {
        const result = Function(`"use strict"; return (${expr});`)();
        speak(`The answer is ${result}, ${state.ownerName}.`);
      } catch {
        speak("I couldn't calculate that expression.");
      }
    } else {
      speak("Say a math expression like calculate 24 times 15.");
    }
    return;
  }

  if (cmd.includes("screenshot")) {
    if (!state.capabilities.assistantTools) { speak("Assistant tools are turned off in Permissions.", "lock"); return; }
    const res = await callExtension("captureScreenshot");
    if (res && res.ok && res.dataUrl) {
      const a = document.createElement("a");
      a.href = res.dataUrl;
      a.download = `edith-screenshot-${Date.now()}.png`;
      a.click();
      speak(`Screenshot captured and saved, ${state.ownerName}.`);
    } else {
      speak("Load or reload the Chrome extension so I can capture screenshots.");
    }
    return;
  }

  if (cmd.includes("joke")) {
    const jokes = [
      "Why do programmers prefer dark mode? Because light attracts bugs.",
      "I told Tony my code had no bugs. He asked if I'd tried turning the Arc Reactor off and on again.",
      "There are 10 types of people in the world: those who understand binary, and those who don't."
    ];
    speak(jokes[Math.floor(Math.random() * jokes.length)]);
    return;
  }

  // Tab Commands
  if (cmd.includes("list tabs") || cmd.includes("what tabs") || cmd.includes("open tabs")) {
    if (!state.capabilities.tabControl) { speak("Tab control is disabled in Permissions.", "lock"); return; }
    await refreshChromeState();
    if (!state.extConnected) {
      speak(`Load the Chrome extension first so I can access your tabs, ${state.ownerName}.`);
      return;
    }
    const playing = state.tabs.filter((t) => t.playing).length;
    speak(`You have ${state.tabs.length} Chrome tabs open, ${state.ownerName}, with ${playing} playing media.`);
    return;
  }

  const switchMatch = cmd.match(/^(?:switch to|go to|focus|show)\s+(.+?)(?:\s+tab)?$/);
  if (switchMatch) {
    if (!state.capabilities.tabControl) { speak("Tab control is disabled in Permissions.", "lock"); return; }
    const q = switchMatch[1].trim();
    const res = await callExtension("focusTab", q);
    if (res && res.ok) {
      await refreshChromeState();
      speak(`Switched to ${res.title}, ${state.ownerName}.`);
    } else {
      speak(res.message || `No open tab matched ${q}.`);
    }
    return;
  }

  const openMatch = cmd.match(/^open\s+(.+)$/);
  if (openMatch && !cmd.includes("tabs")) {
    if (!state.capabilities.tabControl) { speak("Tab control is disabled in Permissions.", "lock"); return; }
    const site = openMatch[1].replace(/\s+tab$/, "").trim();
    const res = await callExtension("openUrl", site);
    if (res && res.ok) {
      setTimeout(refreshChromeState, 900);
      speak(`Opening ${site} in Chrome, ${state.ownerName}.`);
    } else {
      speak("Load the Chrome extension to open tabs by voice.");
    }
    return;
  }

  if (cmd.startsWith("close ") && cmd.includes("tab")) {
    if (!state.capabilities.tabControl) { speak("Tab control is disabled in Permissions.", "lock"); return; }
    const q = cmd.replace(/^close\s+/, "").replace(/\s*tab$/, "").trim();
    const res = await callExtension("closeTab", q === "this" || q === "current" ? "" : q);
    if (res && res.ok) {
      await refreshChromeState();
      speak(`Closed ${res.title}, ${state.ownerName}.`);
    } else {
      speak(res.message || "Could not find that tab.");
    }
    return;
  }

  if (cmd.startsWith("unmute")) {
    if (!state.capabilities.tabControl) { speak("Tab control is disabled in Permissions.", "lock"); return; }
    const q = cmd.replace(/^unmute\s*/, "").replace(/\s*tab$/, "").trim();
    const res = await callExtension("unmuteTab", q);
    if (res && res.ok) {
      await refreshChromeState();
      speak(`Unmuted ${res.title}.`);
      return;
    }
  }

  if (cmd.startsWith("mute")) {
    if (!state.capabilities.tabControl) { speak("Tab control is disabled in Permissions.", "lock"); return; }
    const q = cmd.replace(/^mute\s*/, "").replace(/\s*tab$/, "").trim();
    const res = await callExtension("muteTab", q);
    if (res && res.ok) {
      await refreshChromeState();
      speak(`Muted ${res.title}.`);
      return;
    }
  }

  // Media Commands
  if (!state.capabilities.musicControl) {
    speak("Media control is disabled in Permissions.", "lock");
    return;
  }

  if (!state.extConnected) {
    await refreshChromeState();
    if (!state.extConnected) {
      speak(`Chrome extension is not connected yet, ${state.ownerName}. Load edith/chrome-extension in chrome://extensions first.`);
      return;
    }
  }

  if (cmd.includes("pause") || cmd.includes("stop") || cmd.includes("kill")) {
    const res = await callExtension("pause", "", state.activeMediaTabId);
    await refreshChromeState();
    speak(res.ok ? `Paused ${res.title}, ${state.ownerName}.` : (res.message || "No active media tab found."));
    return;
  }

  if (cmd.includes("skip 10") || cmd.includes("forward 10")) {
    const res = await callExtension("seekForward", "10", state.activeMediaTabId);
    await refreshChromeState();
    speak(res.ok ? `Skipped forward 10 seconds.` : (res.message || "No active media tab found."));
    return;
  }

  if (cmd.includes("next") || cmd.includes("skip")) {
    const res = await callExtension("next", "", state.activeMediaTabId);
    setTimeout(refreshChromeState, 500);
    speak(res.ok ? `Skipped to the next track, ${state.ownerName}.` : (res.message || "No active media tab found."));
    return;
  }

  if (cmd.includes("previous") || cmd.includes("back")) {
    const res = await callExtension("previous", "", state.activeMediaTabId);
    setTimeout(refreshChromeState, 500);
    speak(res.ok ? `Playing previous track, ${state.ownerName}.` : (res.message || "No active media tab found."));
    return;
  }

  if (cmd.includes("what is playing") || cmd.includes("what's playing")) {
    const res = await callExtension("nowPlaying", "", state.activeMediaTabId);
    await refreshChromeState();
    speak(res.ok ? `Currently ${res.playing ? "playing" : "paused"}: ${res.title}.` : (res.message || "No media tab open."));
    return;
  }

  const volMatch = cmd.match(/\b(\d{1,3})\b/);
  if (cmd.includes("volume") && volMatch) {
    const pct = Math.min(100, Math.max(0, Number(volMatch[1])));
    const res = await callExtension("volumeSet", String(pct), state.activeMediaTabId);
    await refreshChromeState();
    speak(res.ok ? `Volume set to ${pct} percent, ${state.ownerName}.` : (res.message || "No active media tab found."));
    return;
  }

  if (cmd.includes("play") || cmd.includes("resume")) {
    const res = await callExtension("play", "", state.activeMediaTabId);
    await refreshChromeState();
    speak(res.ok ? `Playing ${res.title}, ${state.ownerName}.` : (res.message || "Open a YouTube or Spotify tab in Chrome first."));
    return;
  }

  speak(`Listening, ${state.ownerName}. Try play, pause, next, list tabs, or switch to youtube.`);
}

// --- Personal Lock ---
async function lockNow() {
  if (!hasPasscodeConfigured()) {
    state.capabilities.ownerLock = true;
    saveCapabilities();
  }
  state.alwaysListening = false;
  state.siriWindowUntil = 0;
  pauseMicForSpeech();
  state.locked = true;
  renderUI();
}

async function handleUnlockAttempt() {
  const p1 = document.getElementById("passcodeInput").value.trim();
  const p2 = document.getElementById("passcodeConfirmInput").value.trim();
  const errEl = document.getElementById("lockError");

  if (!hasPasscodeConfigured()) {
    if (p1.length < 4) { errEl.textContent = "Use at least 4 characters."; return; }
    if (p1 !== p2) { errEl.textContent = "Passcodes do not match."; return; }
    const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const hash = await sha256Hex(`${salt}:${p1}`);
    localStorage.setItem(STORAGE_LOCK_SALT, salt);
    localStorage.setItem(STORAGE_LOCK_HASH, hash);
    state.locked = false;
    errEl.textContent = "";
    document.getElementById("passcodeInput").value = "";
    document.getElementById("passcodeConfirmInput").value = "";
    renderUI();
    speak(`Personal passcode saved. E.D.I.T.H. activated for ${state.ownerName}.`, "wake");
    return;
  }

  const salt = localStorage.getItem(STORAGE_LOCK_SALT) || "";
  const expected = localStorage.getItem(STORAGE_LOCK_HASH) || "";
  const actual = await sha256Hex(`${salt}:${p1}`);
  if (actual === expected) {
    state.locked = false;
    errEl.textContent = "";
    document.getElementById("passcodeInput").value = "";
    renderUI();
    speak(`Welcome back, ${state.ownerName}.`, "wake");
  } else {
    errEl.textContent = "Incorrect passcode.";
    playChime("lock");
  }
}

// --- UI Rendering & Canvas ---
function addLog(kind, text) {
  const ul = document.getElementById("activityLog");
  const li = document.createElement("li");
  li.innerHTML = `<span class="kind">[${kind}]</span>${text}`;
  ul.prepend(li);
  while (ul.children.length > 20) ul.removeChild(ul.lastChild);
}

function renderToggles() {
  const list = document.getElementById("togglesList");
  list.innerHTML = "";
  CAP_META.forEach(({ key, label }) => {
    const row = document.createElement("label");
    row.className = "toggle-row";
    row.innerHTML = `<span>${label}</span><input type="checkbox" ${state.capabilities[key] ? "checked" : ""} />`;
    row.querySelector("input").addEventListener("change", (e) => {
      state.capabilities[key] = e.target.checked;
      saveCapabilities();
      if (key === "ownerLock" && e.target.checked && !hasPasscodeConfigured()) {
        state.locked = true;
      }
      addLog("PERM", `${label} -> ${e.target.checked ? "ON" : "OFF"}`);
      renderUI();
    });
    list.appendChild(row);
  });
}

function renderTabs() {
  document.getElementById("tabCount").textContent = String(state.tabs.length);
  document.getElementById("extSetupCard").classList.toggle("hidden", state.extConnected);
  const container = document.getElementById("tabsList");

  if (!state.extConnected) {
    container.innerHTML = `<div class="muted">Chrome extension not detected yet. Follow the 3 steps above and click Reconnect.</div>`;
    return;
  }
  if (!state.tabs.length) {
    container.innerHTML = `<div class="muted">No other Chrome tabs open. Open YouTube or any website in a new tab.</div>`;
    return;
  }

  container.innerHTML = "";
  state.tabs.forEach((tab) => {
    const row = document.createElement("div");
    row.className = "tab-row" + (tab.playing || tab.audible ? " audible" : "");
    let host = "";
    try { host = new URL(tab.url).hostname.replace("www.", ""); } catch {}

    row.innerHTML = `
      <div class="tab-head">
        <div class="tab-title" title="${tab.title}">${tab.title} <span style="color:#8ea5c4;font-weight:400">(${host})</span></div>
        <div class="tbadges">
          ${tab.playing ? `<span class="tbadge play">PLAYING</span>` : (tab.hasMedia ? `<span class="tbadge">MEDIA</span>` : "")}
          ${tab.muted ? `<span class="tbadge muted">MUTED</span>` : ""}
        </div>
      </div>
      <div class="tab-btns">
        <button class="tbtn" data-act="focus">Focus</button>
        ${tab.hasMedia || tab.audible ? `<button class="tbtn" data-act="media">${tab.playing ? "Pause" : "Play"}</button>` : ""}
        <button class="tbtn" data-act="mute">${tab.muted ? "Unmute" : "Mute"}</button>
        <button class="tbtn danger" data-act="close">Close</button>
      </div>
    `;

    row.querySelector("[data-act='focus']").addEventListener("click", async () => {
      await callExtension("focusTab", "", tab.id);
      await refreshChromeState();
    });
    const mBtn = row.querySelector("[data-act='media']");
    if (mBtn) {
      mBtn.addEventListener("click", async () => {
        state.activeMediaTabId = tab.id;
        await callExtension(tab.playing ? "pause" : "play", "", tab.id);
        await refreshChromeState();
      });
    }
    row.querySelector("[data-act='mute']").addEventListener("click", async () => {
      await callExtension(tab.muted ? "unmuteTab" : "muteTab", "", tab.id);
      await refreshChromeState();
    });
    row.querySelector("[data-act='close']").addEventListener("click", async () => {
      await callExtension("closeTab", "", tab.id);
      await refreshChromeState();
    });
    container.appendChild(row);
  });
}

function renderUI() {
  const lockScreen = document.getElementById("ownerLockScreen");
  const appShell = document.getElementById("appShell");
  lockScreen.classList.toggle("hidden", !state.locked);
  appShell.classList.toggle("hidden", state.locked);

  if (state.locked) {
    const configured = hasPasscodeConfigured();
    document.getElementById("lockTitle").textContent = configured ? "Verify Personal Passcode" : "Set Personal Passcode";
    document.getElementById("lockSub").textContent = configured
      ? "Enter your personal passcode to unlock E.D.I.T.H."
      : "Create your private passcode so E.D.I.T.H. activates only for you.";
    document.getElementById("passcodeConfirmInput").classList.toggle("hidden", configured);
  }

  const inSiri = Date.now() < state.siriWindowUntil;
  const lens = document.getElementById("lensCore");
  lens.classList.toggle("listening", state.isListening || inSiri);
  lens.classList.toggle("speaking", state.isSpeaking);
  document.getElementById("lensState").textContent = state.isSpeaking
    ? "SPEAKING"
    : (inSiri ? "LISTENING" : (state.isListening ? "HEY EDITH?" : "STANDBY"));

  document.getElementById("edgeGlow").classList.toggle("active", inSiri || state.isSpeaking);

  const extBadge = document.getElementById("extBadge");
  extBadge.textContent = state.extConnected ? `CHROME BRIDGE: ${state.tabs.length} TABS` : "CHROME BRIDGE: NOT DETECTED";
  extBadge.className = "status-pill " + (state.extConnected ? "ok" : "warn");

  const siriBadge = document.getElementById("siriBadge");
  siriBadge.textContent = inSiri ? "LISTENING FOR KAUSHAL" : (state.alwaysListening ? "WAITING FOR \"HEY EDITH\"" : "MIC OFF");
  siriBadge.className = "status-pill " + (inSiri ? "ok" : "");

  const micBtn = document.getElementById("micBtn");
  micBtn.classList.toggle("active", state.alwaysListening);
  micBtn.textContent = state.alwaysListening
    ? (inSiri ? "🎙 Listening for Command..." : "🎙 Listening for \"Hey EDITH\" (Stop)")
    : "🎙 Activate E.D.I.T.H. (\"Hey EDITH\")";

  const ms = document.getElementById("mediaStatePill");
  ms.textContent = state.activeMediaPlaying ? "PLAYING" : "PAUSED";
  ms.className = "mc-state " + (state.activeMediaPlaying ? "playing" : "");
  document.getElementById("mediaTitle").textContent = state.activeMediaTitle || "No Chrome media active";
  document.getElementById("volLabel").textContent = `${state.activeMediaVolume}%`;
  document.getElementById("volSlider").value = state.activeMediaVolume;

  renderTabs();
}

const canvas = document.getElementById("waveCanvas");
const ctx2d = canvas.getContext("2d");
let phase = 0;
let energy = 0.14;
function animateWave() {
  const w = canvas.width;
  const h = canvas.height;
  ctx2d.clearRect(0, 0, w, h);
  const active = state.isListening || state.isSpeaking || Date.now() < state.siriWindowUntil || state.activeMediaPlaying;
  const target = state.micLevel > 0.05 ? Math.max(0.25, state.micLevel) : (active ? 0.65 : 0.14);
  energy += (target - energy) * 0.14;
  phase += 0.09;
  ctx2d.strokeStyle = "#38bdf8";
  ctx2d.lineWidth = 2;
  ctx2d.beginPath();
  for (let x = 0; x <= w; x += 4) {
    const n = x / w;
    const y = h / 2 + Math.sin(n * 15 + phase) * (h * 0.38) * energy * Math.sin(n * Math.PI);
    if (x === 0) ctx2d.moveTo(x, y);
    else ctx2d.lineTo(x, y);
  }
  ctx2d.stroke();
  requestAnimationFrame(animateWave);
}
requestAnimationFrame(animateWave);

// --- Event Wiring ---
const langSelect = document.getElementById("langSelect");
langSelect.value = state.speechLang;
langSelect.addEventListener("change", (e) => {
  state.speechLang = e.target.value;
  if (state.alwaysListening) {
    pauseMicForSpeech();
    resumeMicAfterSpeech();
  }
  addLog("MIC", `Speech recognition language set to ${state.speechLang}`);
});

document.getElementById("micBtn").addEventListener("click", async () => {
  state.alwaysListening = !state.alwaysListening;
  if (state.alwaysListening) {
    const ok = await ensureMicAccess();
    if (!ok) return;
    openSiriWindow();
    speak(`Yes, ${state.ownerName}? I'm listening.`, "wake");
  } else {
    state.siriWindowUntil = 0;
    pauseMicForSpeech();
  }
  renderUI();
});

document.getElementById("testVoiceBtn").addEventListener("click", () => {
  speak(`Yes, ${state.ownerName}? E.D.I.T.H. is online and listening.`, "wake");
});

document.getElementById("voiceSelect").addEventListener("change", (e) => {
  state.selectedVoiceURI = e.target.value;
  speak(`Voice updated, ${state.ownerName}.`, "wake");
});

document.getElementById("execBtn").addEventListener("click", () => {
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

document.getElementById("playPauseBtn").addEventListener("click", () => {
  handleCommand(state.activeMediaPlaying ? "EDITH, pause the song" : "EDITH, play music");
});

document.getElementById("volSlider").addEventListener("input", async (e) => {
  const pct = Number(e.target.value);
  state.activeMediaVolume = pct;
  document.getElementById("volLabel").textContent = `${pct}%`;
  await callExtension("volumeSet", String(pct), state.activeMediaTabId);
});

document.getElementById("reconnectExtBtn").addEventListener("click", refreshChromeState);
document.getElementById("refreshTabsBtn").addEventListener("click", refreshChromeState);
document.getElementById("clearLogBtn").addEventListener("click", () => {
  document.getElementById("activityLog").innerHTML = "";
});

document.querySelectorAll(".ptab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".ptab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".pane").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(tab.dataset.pane).classList.add("active");
  });
});

document.getElementById("lockNowBtn").addEventListener("click", lockNow);
document.getElementById("unlockBtn").addEventListener("click", handleUnlockAttempt);
document.getElementById("passcodeInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleUnlockAttempt();
});

document.getElementById("savePasscodeBtn").addEventListener("click", async () => {
  const inp = document.getElementById("newPasscodeInput");
  const fb = document.getElementById("passcodeFeedback");
  const val = inp.value.trim();
  if (val.length < 4) { fb.textContent = "Use at least 4 characters."; return; }
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const hash = await sha256Hex(`${salt}:${val}`);
  localStorage.setItem(STORAGE_LOCK_SALT, salt);
  localStorage.setItem(STORAGE_LOCK_HASH, hash);
  inp.value = "";
  fb.textContent = "Personal passcode updated.";
});

// Boot
if (state.capabilities.ownerLock) {
  state.locked = true;
}
renderToggles();
renderUI();
callExtension("handshake").then(() => refreshChromeState());
setInterval(() => {
  if (!state.locked && document.visibilityState === "visible") {
    refreshChromeState();
  }
}, 6000);
addLog("BOOT", `E.D.I.T.H. initialized for ${state.ownerName}.`);
