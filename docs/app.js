// E.D.I.T.H. Web + Chrome All-Tabs Voice OS (Siri-style Wake Flow)

const state = {
  ownerName: "Kaushal",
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
  chromeTabs: [],
  activeMediaTabId: null,
  capabilities: {
    voiceListener: true,
    spokenNarration: true,
    musicControl: true,
    tabControl: true,
    ownerLock: true,
    wakePhraseGate: true
  },
  media: {
    playing: false,
    title: "",
    artist: "",
    volume: 65,
    trackIndex: 0,
    synthTracks: [
      { title: "Back in Black (Synth Fallback)", artist: "Load Chrome Extension for real tabs", notes: [220, 261.63, 329.63, 392.0], tempoMs: 340 },
      { title: "Arc Reactor Pulse (Synth Fallback)", artist: "Load Chrome Extension for real tabs", notes: [293.66, 349.23, 440.0, 523.25], tempoMs: 300 },
      { title: "Nightcall Arp (Synth Fallback)", artist: "Load Chrome Extension for real tabs", notes: [246.94, 311.13, 369.99, 493.88], tempoMs: 320 }
    ]
  }
};

const capMeta = {
  voiceListener: "VOX · Voice Listener",
  spokenNarration: "Spoken Confirmation (Glasses Voice)",
  musicControl: "Acoustics · Chrome & System Media",
  tabControl: "Chrome All-Tabs Control (Switch/Mute/Open/Close)",
  ownerLock: "Biometric + PIN Shield",
  wakePhraseGate: "Siri Wake Gate (\"Hey EDITH\")"
};

// --- Chrome Extension & Mac Bridge Transport ---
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

function sendToChromeExtension(action, argument = "", tabId = null) {
  return new Promise((resolve) => {
    const requestId = "req-" + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => {
      pendingExtRequests.delete(requestId);
      resolve({ ok: false, timeout: true });
    }, 1000);

    pendingExtRequests.set(requestId, (resp) => {
      clearTimeout(timer);
      resolve(resp);
    });
    window.postMessage({ source: "edith-web", requestId, action, argument, tabId }, "*");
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
    state.chromeTabs = ext.tabs || [];
    if (ext.mediaTab) {
      state.activeMediaTabId = ext.mediaTab.id;
      state.media.title = ext.mediaTab.title;
      state.media.artist = "Chrome Active Media Tab";
      state.media.playing = Boolean(ext.mediaTab.playing);
      if (typeof ext.mediaTab.volumePercent === "number") state.media.volume = ext.mediaTab.volumePercent;
    } else {
      state.media.title = `${state.chromeTabs.length} Chrome tabs connected`;
      state.media.artist = "Open YouTube or Spotify in any tab";
      state.media.playing = false;
    }
    renderAll();
    return;
  }

  const mac = await sendToMacBridge(null);
  if (mac && mac.ok) {
    state.macBridgeReady = true;
    state.media.title = mac.title || "macOS System Audio";
    state.media.artist = mac.artist || "macOS Bridge";
    state.media.playing = Boolean(mac.playing);
    if (typeof mac.volumePercent === "number") state.media.volume = mac.volumePercent;
  }
  renderAll();
}

async function dispatchMediaAction(action, argument = "", explicitTabId = null) {
  const ext = await sendToChromeExtension(action, argument, explicitTabId || state.activeMediaTabId);
  if (ext && ext.ok) {
    state.chromeExtReady = true;
    if (ext.tabId) state.activeMediaTabId = ext.tabId;
    if (ext.title) {
      state.media.title = ext.title;
      state.media.artist = "Chrome Media Tab";
    }
    state.media.playing = Boolean(ext.playing);
    if (typeof ext.volumePercent === "number") state.media.volume = ext.volumePercent;
    await refreshTabsQuiet();
    return { handled: true, source: "Chrome", title: state.media.title };
  }

  const mac = await sendToMacBridge(action, argument);
  if (mac && mac.ok) {
    state.macBridgeReady = true;
    if (typeof mac.playing === "boolean") state.media.playing = mac.playing;
    if (mac.title) {
      state.media.title = mac.title;
      state.media.artist = mac.artist || mac.source || "macOS";
    }
    if (typeof mac.volumePercent === "number") state.media.volume = mac.volumePercent;
    return { handled: true, source: mac.source || "Mac", title: state.media.title };
  }

  return { handled: false };
}

async function refreshTabsQuiet() {
  const res = await sendToChromeExtension("listTabs");
  if (res && res.ok && Array.isArray(res.tabs)) {
    state.chromeExtReady = true;
    state.chromeTabs = res.tabs;
  }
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

// --- Web Audio Engine (Glasses Chirp + Synth Fallback) ---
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
  const synthOn = document.getElementById("realAudioToggle").checked && !state.chromeExtReady && !state.macBridgeReady;
  if (!synthOn || !state.media.playing) {
    if (synthTimer) { clearInterval(synthTimer); synthTimer = null; }
    return;
  }
  const track = state.media.synthTracks[state.media.trackIndex];
  const ctx = getAudioCtx();
  if (!ctx) return;

  if (synthTimer) clearInterval(synthTimer);
  synthTimer = setInterval(() => {
    if (!state.media.playing || state.chromeExtReady || state.macBridgeReady || !document.getElementById("realAudioToggle").checked) return;
    const t = state.media.synthTracks[state.media.trackIndex];
    const freq = t.notes[stepIdx % t.notes.length];
    stepIdx += 1;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    const vol = Math.max(0.001, (state.media.volume / 100) * 0.14);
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
  const active = state.media.playing || inSiri || state.continuousVox;
  waveEnergy += ((active ? 0.76 : 0.16) - waveEnergy) * 0.08;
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

function renderTabsList() {
  const list = document.getElementById("chromeTabsList");
  const countEl = document.getElementById("tabCountNum");
  const arCount = document.getElementById("arTabCount");
  countEl.textContent = String(state.chromeTabs.length);
  arCount.textContent = `${state.chromeTabs.length} TABS`;
  document.getElementById("extSetupBanner").classList.toggle("hidden", state.chromeExtReady);

  if (!state.chromeExtReady) {
    list.innerHTML = `<div class="muted-sm">Waiting for Chrome Extension... Load <code>edith/chrome-extension</code> once to view and control all open Chrome tabs here.</div>`;
    return;
  }
  if (!state.chromeTabs.length) {
    list.innerHTML = `<div class="muted-sm">No Chrome tabs returned yet. Click Refresh Tabs.</div>`;
    return;
  }

  list.innerHTML = "";
  state.chromeTabs.forEach((tab) => {
    const row = document.createElement("div");
    row.className = "tab-row" + (tab.audible || tab.playing ? " audible" : "");
    const domain = (() => {
      try { return new URL(tab.url).hostname.replace("www.", ""); } catch { return ""; }
    })();
    row.innerHTML = `
      <div class="tab-top">
        <div class="tab-title" title="${tab.title}">${tab.title} <span style="color:#8aa3c4;font-weight:400">(${domain})</span></div>
        <div class="tab-badges">
          ${tab.playing ? `<span class="tbadge play">PLAYING</span>` : (tab.hasMedia ? `<span class="tbadge">MEDIA</span>` : "")}
          ${tab.muted ? `<span class="tbadge muted">MUTED</span>` : ""}
        </div>
      </div>
      <div class="tab-actions">
        <button class="tbtn" data-tab-action="focus">Focus</button>
        ${tab.hasMedia || tab.audible ? `<button class="tbtn" data-tab-action="toggleMedia">${tab.playing ? "Pause" : "Play"}</button>` : ""}
        <button class="tbtn" data-tab-action="mute">${tab.muted ? "Unmute" : "Mute"}</button>
        <button class="tbtn danger" data-tab-action="close">Close</button>
      </div>
    `;
    row.querySelector("[data-tab-action='focus']").addEventListener("click", async () => {
      await sendToChromeExtension("focusTab", "", tab.id);
      addLog("TABS", `Focused: ${tab.title}`);
      await probeSystemMedia();
    });
    const mediaBtn = row.querySelector("[data-tab-action='toggleMedia']");
    if (mediaBtn) {
      mediaBtn.addEventListener("click", async () => {
        state.activeMediaTabId = tab.id;
        await dispatchMediaAction(tab.playing ? "pause" : "play", "", tab.id);
        renderAll();
      });
    }
    row.querySelector("[data-tab-action='mute']").addEventListener("click", async () => {
      await sendToChromeExtension(tab.muted ? "unmuteTab" : "muteTab", "", tab.id);
      await probeSystemMedia();
    });
    row.querySelector("[data-tab-action='close']").addEventListener("click", async () => {
      await sendToChromeExtension("closeTab", "", tab.id);
      await probeSystemMedia();
    });
    list.appendChild(row);
  });
}

function renderAll() {
  const locked = state.capabilities.ownerLock && state.locked;
  const inSiriWindow = Date.now() < state.siriWindowUntil;
  const fallback = state.media.synthTracks[state.media.trackIndex];
  const displayTitle = state.media.title || fallback.title;
  const displayArtist = state.media.artist || fallback.artist;

  phoneLockOverlay.classList.toggle("hidden", !locked);
  phoneBody.classList.toggle("hidden", locked);

  document.getElementById("mwState").textContent = state.media.playing ? "PLAYING" : "PAUSED";
  document.getElementById("mwState").className = "mw-state" + (state.media.playing ? "" : " paused");
  document.getElementById("mwTitle").textContent = displayTitle;
  document.getElementById("mwArtist").textContent = displayArtist;
  document.getElementById("mwVolLabel").textContent = `${state.media.volume}%`;
  document.getElementById("volSlider").value = state.media.volume;
  document.getElementById("mwPlayPauseBtn").textContent = state.media.playing ? "⏸" : "▶";

  document.getElementById("arMusicState").textContent = state.media.playing ? `PLAYING · ${state.media.volume}%` : "PAUSED";
  document.getElementById("arStatusLine").textContent = inSiriWindow
    ? `LISTENING FOR ${state.ownerName.toUpperCase()} · SPEAK YOUR COMMAND`
    : (state.media.playing ? `${displayTitle} · SAY "HEY EDITH"` : `SAY "HEY EDITH" TO ACTIVATE`);

  document.getElementById("teleMediaTarget").textContent = state.chromeExtReady
    ? `CHROME (${state.chromeTabs.length} TABS)`
    : (state.macBridgeReady ? "MAC SYSTEM BRIDGE" : "SYNTH FALLBACK");
  document.getElementById("teleSiriState").textContent = inSiriWindow ? "ACTIVE (LISTENING)" : "WAKE WORD READY";
  document.getElementById("mediaSourceTag").textContent = state.chromeExtReady ? "CHROME MEDIA TAB" : "WEB AUDIO";

  heroAura.classList.toggle("active", !locked && (state.media.playing || inSiriWindow));
  edgeGlow.classList.toggle("active", !locked && (state.media.playing || inSiriWindow));
  renderTabsList();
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
  while (activityLog.children.length > 18) activityLog.removeChild(activityLog.lastChild);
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
    u.onend = () => { state.isSpeaking = false; if (onDone) onDone(); };
    u.onerror = () => { state.isSpeaking = false; if (onDone) onDone(); };
    window.speechSynthesis.speak(u);
  } else if (onDone) {
    onDone();
  }
}

function formatMusicReply(action) {
  const title = state.media.title || state.media.synthTracks[state.media.trackIndex].title;
  const stark = state.voiceStyle === "stark";
  if (!stark) {
    switch (action) {
      case "pause": return `Paused ${title}.`;
      case "play": return `Playing ${title}.`;
      case "next": return `Skipped to ${title}.`;
      case "prev": return `Playing previous track ${title}.`;
      case "now": return `Currently playing ${title} at ${state.media.volume} percent.`;
      case "vol": return `Volume set to ${state.media.volume} percent.`;
    }
  }
  switch (action) {
    case "pause": return `Audio suspended on ${title}, ${state.ownerName}. Standing by.`;
    case "play": return `Acoustics online. Resuming ${title}, ${state.ownerName}.`;
    case "next": return `Advancing track to ${title}.`;
    case "prev": return `Rewinding to ${title}.`;
    case "now": return `Active track: ${title}, gain at ${state.media.volume} percent.`;
    case "vol": return `Output gain calibrated to ${state.media.volume} percent.`;
  }
  return "";
}

async function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  addLog("VOX", text);
  const lower = text.toLowerCase();

  if (state.capabilities.ownerLock && state.locked) {
    speak(`E.D.I.T.H. biometric lock engaged, ${state.ownerName}. Verify PIN 1947 first.`, "lock");
    renderAll();
    return;
  }

  const wakeRegex = /^(hey|hi|ok|okay|yo)?\s*(edith|edit|editha|eddie|adith)\b[,\s]*/i;
  const wakeMatch = lower.match(wakeRegex);
  const inSiriWindow = Date.now() < state.siriWindowUntil;

  if (state.capabilities.wakePhraseGate && !wakeMatch && !inSiriWindow) {
    addLog("GATE", `Ignored (say "Hey EDITH" first).`);
    return;
  }

  const stripped = wakeMatch ? lower.replace(wakeRegex, "").trim() : lower;

  // Siri wake-and-wait: "Hey EDITH" -> responds with Kaushal's name & opens 15s listening window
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

  state.siriWindowUntil = Date.now() + 15000;

  if (stripped.includes("omega lock") || stripped.includes("lock yourself") || stripped.includes("lock edith")) {
    state.locked = true;
    state.siriWindowUntil = 0;
    renderAll();
    speak(`E.D.I.T.H. biometric lock engaged. Standing by for ${state.ownerName}.`, "lock");
    return;
  }

  if (stripped.includes("status report") || stripped.includes("diagnostics")) {
    const tabsInfo = state.chromeExtReady ? `${state.chromeTabs.length} Chrome tabs connected` : "Chrome extension disconnected";
    speak(`All systems nominal for ${state.ownerName}. ${tabsInfo}, Acoustics ${state.capabilities.musicControl ? "armed" : "offline"}.`);
    return;
  }

  // --- Chrome All-Tabs Voice Commands ---
  if (stripped.includes("list tabs") || stripped.includes("what tabs") || stripped.includes("open tabs")) {
    if (!state.capabilities.tabControl) {
      speak("Chrome All-Tabs control is turned off in your permission toggles.", "lock");
      return;
    }
    await probeSystemMedia();
    if (!state.chromeExtReady) {
      speak(`Load the Chrome extension first so I can inspect your open tabs, ${state.ownerName}.`);
      return;
    }
    const audible = state.chromeTabs.filter((t) => t.playing).length;
    speak(`You have ${state.chromeTabs.length} Chrome tabs open, ${state.ownerName}, with ${audible} playing media.`);
    return;
  }

  const switchMatch = stripped.match(/^(?:switch to|go to|focus|show)\s+(.+?)(?:\s+tab)?$/);
  if (switchMatch) {
    if (!state.capabilities.tabControl) { speak("Tab control is turned off in your toggles.", "lock"); return; }
    const query = switchMatch[1].trim();
    const res = await sendToChromeExtension("focusTab", query);
    if (res && res.ok) {
      await probeSystemMedia();
      speak(`Switched to ${res.title}, ${state.ownerName}.`);
    } else {
      speak(`No open tab matched ${query}, ${state.ownerName}.`);
    }
    return;
  }

  const openMatch = stripped.match(/^open\s+(.+)$/);
  if (openMatch && !stripped.includes("tabs")) {
    if (!state.capabilities.tabControl) { speak("Tab control is turned off in your toggles.", "lock"); return; }
    const target = openMatch[1].replace(/\s+tab$/, "").trim();
    const res = await sendToChromeExtension("openUrl", target);
    if (res && res.ok) {
      setTimeout(() => probeSystemMedia(), 800);
      speak(`Opening ${target} in Chrome, ${state.ownerName}.`);
    } else {
      speak(`Load the Chrome extension to open tabs from voice, ${state.ownerName}.`);
    }
    return;
  }

  if (stripped.startsWith("close ") && stripped.includes("tab")) {
    if (!state.capabilities.tabControl) { speak("Tab control is turned off in your toggles.", "lock"); return; }
    const q = stripped.replace(/^close\s+/, "").replace(/\s*tab$/, "").trim();
    const res = await sendToChromeExtension("closeTab", q === "this" || q === "current" ? "" : q);
    if (res && res.ok) {
      await probeSystemMedia();
      speak(`Closed ${res.title}, ${state.ownerName}.`);
    } else {
      speak(res.message || "Could not find that tab to close.");
    }
    return;
  }

  if (stripped.startsWith("unmute")) {
    if (!state.capabilities.tabControl) { speak("Tab control is turned off in your toggles.", "lock"); return; }
    const q = stripped.replace(/^unmute\s*/, "").replace(/\s*tab$/, "").trim();
    const res = await sendToChromeExtension("unmuteTab", q);
    if (res && res.ok) {
      await probeSystemMedia();
      speak(`Unmuted ${res.title}, ${state.ownerName}.`);
      return;
    }
  }

  if (stripped.startsWith("mute")) {
    if (!state.capabilities.tabControl) { speak("Tab control is turned off in your toggles.", "lock"); return; }
    const q = stripped.replace(/^mute\s*/, "").replace(/\s*tab$/, "").trim();
    const res = await sendToChromeExtension("muteTab", q);
    if (res && res.ok) {
      await probeSystemMedia();
      speak(`Muted ${res.title}, ${state.ownerName}.`);
      return;
    }
  }

  // --- Media Playback Commands ---
  if (!state.capabilities.musicControl) {
    speak("Acoustics subsystem is offline in your permission toggles.", "lock");
    return;
  }

  if (stripped.includes("pause") || stripped.includes("stop") || stripped.includes("kill")) {
    await dispatchMediaAction("pause");
    state.media.playing = false;
    renderAll();
    speak(formatMusicReply("pause"));
    return;
  }
  if (stripped.includes("skip 10") || stripped.includes("forward 10")) {
    await dispatchMediaAction("seekForward", "10");
    renderAll();
    speak(`Skipped forward 10 seconds, ${state.ownerName}.`);
    return;
  }
  if (stripped.includes("back 10") || stripped.includes("rewind 10")) {
    await dispatchMediaAction("seekBackward", "10");
    renderAll();
    speak(`Rewound 10 seconds, ${state.ownerName}.`);
    return;
  }
  if (stripped.includes("next") || stripped.includes("skip")) {
    const res = await dispatchMediaAction("next");
    if (!res.handled) state.media.trackIndex = (state.media.trackIndex + 1) % state.media.synthTracks.length;
    state.media.playing = true;
    renderAll();
    speak(formatMusicReply("next"));
    return;
  }
  if (stripped.includes("previous") || stripped.includes("back")) {
    const res = await dispatchMediaAction("previous");
    if (!res.handled) state.media.trackIndex = (state.media.trackIndex - 1 + state.media.synthTracks.length) % state.media.synthTracks.length;
    state.media.playing = true;
    renderAll();
    speak(formatMusicReply("prev"));
    return;
  }
  if (stripped.includes("what is playing") || stripped.includes("what's playing")) {
    await dispatchMediaAction("nowPlaying");
    renderAll();
    speak(formatMusicReply("now"));
    return;
  }
  const volMatch = stripped.match(/\b(\d{1,3})\b/);
  if (stripped.includes("volume") && volMatch) {
    const pct = Math.min(100, Math.max(0, Number(volMatch[1])));
    await dispatchMediaAction("volumeSet", String(pct));
    state.media.volume = pct;
    renderAll();
    speak(formatMusicReply("vol"));
    return;
  }
  if (stripped.includes("play") || stripped.includes("resume")) {
    const res = await dispatchMediaAction("play");
    state.media.playing = true;
    renderAll();
    if (!res.handled && !state.chromeExtReady) {
      addLog("TIP", "Using built-in synth fallback. Load chrome-extension to play YouTube/Spotify tabs.");
    }
    speak(formatMusicReply("play"));
    return;
  }

  speak(`Listening, ${state.ownerName}. Try play music, pause the song, list tabs, switch to youtube, or mute tab.`);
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
  speak(`Hello, ${state.ownerName}. E.D.I.T.H. glasses online. I'm listening.`, "boot");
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
document.getElementById("openGlassesHeroBtn").addEventListener("click", openArGlasses);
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
      handleCommand(state.media.playing ? "EDITH, pause the song" : "EDITH, play music");
    } else if (node.dataset.cmd) {
      handleCommand(node.dataset.cmd);
    }
  });
});

document.getElementById("arVoiceTestBtn").addEventListener("click", () => {
  speak(`Yes, ${state.ownerName}? E.D.I.T.H. glasses voice calibrated.`, "boot");
});

// --- Stage Controls ---
document.getElementById("stemPressBtn").addEventListener("click", () => {
  handleCommand(state.media.playing ? "EDITH, pause the song" : "EDITH, play music");
});
document.getElementById("nodBtn").addEventListener("click", () => handleCommand("EDITH, next song"));
document.getElementById("shakeBtn").addEventListener("click", () => handleCommand("EDITH, list tabs"));

// --- Siri-Style Mic SpeechRecognition ---
const micBtn = document.getElementById("micBtn");
const arMicBtn = document.getElementById("arMicBtn");
const startSiriBtn = document.getElementById("startSiriBtn");
const continuousMicBtn = document.getElementById("continuousMicBtn");
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRec) {
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.interimResults = false;

  const startListening = () => {
    if (!state.capabilities.voiceListener) {
      speak("VOX listener is offline in your permission toggles.");
      return;
    }
    if (state.isSpeaking) return;
    micBtn.classList.add("listening");
    micBtn.textContent = "🎙 LISTENING...";
    arMicBtn.classList.add("listening");
    arMicBtn.textContent = "🎙 LISTENING...";
    document.getElementById("gestureStatus").textContent = `LISTENING · SAY "HEY EDITH"`;
    try { rec.start(); } catch {}
  };
  window.__startEdithMic = startListening;

  const activateSiriMode = () => {
    state.continuousVox = true;
    continuousMicBtn.classList.add("active");
    continuousMicBtn.textContent = "🔁 Always Listen: ON";
    startListening();
  };

  micBtn.addEventListener("click", activateSiriMode);
  startSiriBtn.addEventListener("click", activateSiriMode);
  arMicBtn.addEventListener("click", activateSiriMode);

  continuousMicBtn.addEventListener("click", () => {
    state.continuousVox = !state.continuousVox;
    continuousMicBtn.classList.toggle("active", state.continuousVox);
    continuousMicBtn.textContent = `🔁 Always Listen: ${state.continuousVox ? "ON" : "OFF"}`;
    if (state.continuousVox) startListening();
    else try { rec.stop(); } catch {}
  });

  rec.onresult = (e) => {
    if (state.isSpeaking) return;
    handleCommand(e.results[0][0].transcript);
  };
  rec.onend = () => {
    micBtn.classList.remove("listening");
    micBtn.textContent = "🎙 Hey EDITH (Mic)";
    arMicBtn.classList.remove("listening");
    arMicBtn.textContent = "🎙 Hey EDITH (Mic)";
    if (state.continuousVox && !state.isSpeaking) {
      setTimeout(startListening, 280);
    }
  };
} else {
  const fallback = () => speak("Live mic requires Chrome, Edge, or Safari. Type or tap any command!");
  micBtn.addEventListener("click", fallback);
  startSiriBtn.addEventListener("click", fallback);
  arMicBtn.addEventListener("click", fallback);
}

// --- Voice, Theme, Volume & UI Events ---
document.getElementById("refreshTabsBtn").addEventListener("click", () => probeSystemMedia());
document.getElementById("voiceSelect").addEventListener("change", (e) => {
  state.selectedVoiceURI = e.target.value;
  const chosen = pickEdithVoice();
  document.getElementById("teleVoice").textContent = chosen ? chosen.name.split(" ")[0].toUpperCase() : "AUTO";
  speak(`Voice calibrated, ${state.ownerName}.`, "boot");
});
document.getElementById("testVoiceBtn").addEventListener("click", () => {
  speak(`Yes, ${state.ownerName}? E.D.I.T.H. glasses online and listening.`, "boot");
});
document.getElementById("themeSelect").addEventListener("change", (e) => {
  document.body.dataset.theme = e.target.value;
  playGlassesChime("ok");
});
document.getElementById("volSlider").addEventListener("input", async (e) => {
  const pct = Number(e.target.value);
  state.media.volume = pct;
  await dispatchMediaAction("volumeSet", String(pct));
  renderAll();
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
  handleCommand(state.media.playing ? "EDITH, pause the song" : "EDITH, play music");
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

renderToggles();
renderAll();
probeSystemMedia();
addLog("BOOT", `E.D.I.T.H. Web + Chrome All-Tabs OS ready for ${state.ownerName}.`);
