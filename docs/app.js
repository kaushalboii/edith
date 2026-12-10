const state = {
  locked: false,
  capabilities: {
    musicControl: true,
    spokenNarration: true,
    wakePhraseGate: true,
    crossDeviceLink: true,
    ownerLock: true
  },
  ios: {
    playing: true,
    trackIndex: 0,
    tracks: [
      "Starboy — The Weeknd",
      "Blinding Lights — The Weeknd",
      "Levitating — Dua Lipa"
    ],
    volume: 65
  },
  android: {
    playing: true,
    trackIndex: 0,
    tracks: [
      "Midnight City — M83",
      "Nightcall — Kavinsky",
      "Instant Crush — Daft Punk"
    ],
    volume: 70
  }
};

const capabilityLabels = {
  musicControl: "Music Control (Play / Pause / Skip / Volume)",
  spokenNarration: "Spoken Narration (Say What I Do)",
  wakePhraseGate: "Personal Wake-Phrase Gate (\"EDITH\")",
  crossDeviceLink: "Cross-Device EDITH Link (iOS ↔ Android)",
  ownerLock: "Owner Biometric & PIN Lock"
};

const lockToggleBtn = document.getElementById("lockToggleBtn");
const commandInput = document.getElementById("commandInput");
const runCommandBtn = document.getElementById("runCommandBtn");
const edithReply = document.getElementById("edithReply");
const browserVoiceToggle = document.getElementById("browserVoiceToggle");
const activityLog = document.getElementById("activityLog");
const simToggles = document.getElementById("simToggles");

function renderToggles() {
  simToggles.innerHTML = "";
  Object.entries(capabilityLabels).forEach(([key, label]) => {
    const row = document.createElement("label");
    row.className = "toggle-item";
    row.innerHTML = `
      <span>${label}</span>
      <input type="checkbox" ${state.capabilities[key] ? "checked" : ""} data-cap="${key}" />
    `;
    row.querySelector("input").addEventListener("change", (e) => {
      state.capabilities[key] = e.target.checked;
      addLog("TOGGLE", `${label} -> ${e.target.checked ? "ON" : "OFF"}`);
    });
    simToggles.appendChild(row);
  });
}

function renderDevices() {
  const iosStatus = document.getElementById("iosStatus");
  const iosTrack = document.getElementById("iosTrack");
  const iosVolLabel = document.getElementById("iosVolLabel");
  const iosVolFill = document.getElementById("iosVolFill");

  iosStatus.textContent = state.ios.playing ? "PLAYING" : "PAUSED";
  iosStatus.className = "status-pill" + (state.ios.playing ? "" : " paused");
  iosTrack.textContent = state.ios.tracks[state.ios.trackIndex];
  iosVolLabel.textContent = `${state.ios.volume}%`;
  iosVolFill.style.width = `${state.ios.volume}%`;

  const androidStatus = document.getElementById("androidStatus");
  const androidTrack = document.getElementById("androidTrack");
  const androidVolLabel = document.getElementById("androidVolLabel");
  const androidVolFill = document.getElementById("androidVolFill");

  androidStatus.textContent = state.android.playing ? "PLAYING" : "PAUSED";
  androidStatus.className = "status-pill" + (state.android.playing ? "" : " paused");
  androidTrack.textContent = state.android.tracks[state.android.trackIndex];
  androidVolLabel.textContent = `${state.android.volume}%`;
  androidVolFill.style.width = `${state.android.volume}%`;

  lockToggleBtn.textContent = state.locked ? "Locked · Tap to Unlock" : "Unlocked · Kaushal";
  lockToggleBtn.className = "mini-btn " + (state.locked ? "locked" : "unlocked");
}

function speak(text) {
  edithReply.textContent = text;
  if (!state.capabilities.spokenNarration) {
    addLog("MUTED", `(Spoken narration OFF) ${text}`);
    return;
  }
  addLog("EDITH", text);
  if (browserVoiceToggle.checked && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  }
}

function addLog(kind, text) {
  const li = document.createElement("li");
  li.innerHTML = `<span class="kind">[${kind}]</span>${text}`;
  activityLog.prepend(li);
  while (activityLog.children.length > 14) {
    activityLog.removeChild(activityLog.lastChild);
  }
}

function handleCommand(raw) {
  const text = raw.trim();
  if (!text) return;
  addLog("HEARD", text);
  const lower = text.toLowerCase();

  if (state.capabilities.ownerLock && state.locked) {
    speak("EDITH is locked for personal use. Unlock with Face ID or your PIN first.");
    return;
  }

  if (state.capabilities.wakePhraseGate && !/\b(edith|hey edith)\b/.test(lower)) {
    addLog("GATE", "Ignored utterance (personal wake phrase 'EDITH' missing).");
    return;
  }

  if (lower.includes("lock yourself") || lower.includes("lock edith")) {
    state.locked = true;
    renderDevices();
    speak("EDITH is now locked.");
    return;
  }

  if (!state.capabilities.musicControl) {
    speak("Music control is turned off in your EDITH toggles.");
    return;
  }

  const targetAndroid = lower.includes("android");
  if (targetAndroid && !state.capabilities.crossDeviceLink) {
    speak("Cross-device EDITH Link is turned off in your EDITH toggles.");
    return;
  }

  const device = targetAndroid ? state.android : state.ios;
  const deviceLabel = targetAndroid ? "your Android" : "this phone";
  if (targetAndroid) {
    addLog("LINK", "Signed edith-link/v1 SHA-256 packet sent to Kaushal's Android.");
  }

  if (lower.includes("pause") || lower.includes("stop")) {
    device.playing = false;
    renderDevices();
    speak(targetAndroid ? "Paused the song on your Android." : "Paused the song.");
    return;
  }

  if (lower.includes("next") || lower.includes("skip")) {
    device.trackIndex = (device.trackIndex + 1) % device.tracks.length;
    device.playing = true;
    renderDevices();
    speak(`Skipped to ${device.tracks[device.trackIndex]} on ${deviceLabel}.`);
    return;
  }

  if (lower.includes("previous") || lower.includes("back")) {
    device.trackIndex = (device.trackIndex - 1 + device.tracks.length) % device.tracks.length;
    device.playing = true;
    renderDevices();
    speak(`Playing previous track ${device.tracks[device.trackIndex]}.`);
    return;
  }

  if (lower.includes("what is playing") || lower.includes("what's playing") || lower.includes("current song")) {
    speak(`Currently playing ${device.tracks[device.trackIndex]} on ${deviceLabel}.`);
    return;
  }

  const volMatch = lower.match(/\b(\d{1,3})\b/);
  if (lower.includes("volume") && volMatch) {
    const pct = Math.min(100, Math.max(0, Number(volMatch[1])));
    device.volume = pct;
    renderDevices();
    speak(`Volume set to ${pct} percent.`);
    return;
  }

  if (lower.includes("play") || lower.includes("resume")) {
    device.playing = true;
    renderDevices();
    speak("Resuming playback.");
    return;
  }

  speak("Right now EDITH is in Music-first mode. Try pause, play, next song, volume, or what's playing.");
}

lockToggleBtn.addEventListener("click", () => {
  state.locked = !state.locked;
  renderDevices();
  addLog("SECURITY", state.locked ? "Owner Lock engaged." : "Owner unlocked as Kaushal.");
});

runCommandBtn.addEventListener("click", () => {
  handleCommand(commandInput.value);
  commandInput.value = "";
});

commandInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    handleCommand(commandInput.value);
    commandInput.value = "";
  }
});

document.querySelectorAll(".chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => handleCommand(btn.dataset.cmd));
});

renderToggles();
renderDevices();
addLog("READY", "EDITH Personal Edition simulator initialized.");
