async function findTargetMediaTab() {
  const patterns = [
    "https://www.youtube.com/watch*",
    "https://music.youtube.com/*",
    "https://open.spotify.com/*",
    "https://www.youtube.com/*"
  ];
  for (const url of patterns) {
    const tabs = await chrome.tabs.query({ url });
    if (tabs && tabs.length > 0) {
      return tabs.find((t) => t.audible) || tabs[0];
    }
  }
  return null;
}

function runMediaActionInPage(action, argument) {
  const media = document.querySelector("video, audio");
  const cleanTitle = (document.title || "Browser Media")
    .replace(" - YouTube Music", "")
    .replace(" - YouTube", "")
    .trim();

  if (action === "ping") {
    return {
      ok: true,
      hasMedia: Boolean(media),
      title: cleanTitle,
      playing: media ? !media.paused : false,
      volumePercent: media ? Math.round(media.volume * 100) : 100
    };
  }

  if (!media) {
    return { ok: false, message: "No active video or audio element found in the tab.", title: cleanTitle };
  }

  if (action === "play") {
    media.play();
    return { ok: true, playing: true, title: cleanTitle, volumePercent: Math.round(media.volume * 100) };
  }
  if (action === "pause") {
    media.pause();
    return { ok: true, playing: false, title: cleanTitle, volumePercent: Math.round(media.volume * 100) };
  }
  if (action === "next") {
    const nextBtn = document.querySelector(".ytp-next-button, [data-testid='control-button-skip-forward']");
    if (nextBtn) nextBtn.click();
    return { ok: true, playing: true, title: cleanTitle, volumePercent: Math.round(media.volume * 100) };
  }
  if (action === "previous") {
    const prevBtn = document.querySelector(".ytp-prev-button, [data-testid='control-button-skip-back']");
    if (prevBtn) prevBtn.click();
    else media.currentTime = 0;
    return { ok: true, playing: !media.paused, title: cleanTitle, volumePercent: Math.round(media.volume * 100) };
  }
  if (action === "volumeSet") {
    const pct = Math.min(100, Math.max(0, Number(argument) || 0));
    media.volume = pct / 100;
    media.muted = pct === 0;
    return { ok: true, playing: !media.paused, title: cleanTitle, volumePercent: pct };
  }
  if (action === "nowPlaying") {
    return { ok: true, playing: !media.paused, title: cleanTitle, volumePercent: Math.round(media.volume * 100) };
  }
  return { ok: false, message: "Unsupported browser media action." };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "edith-media") return false;
  (async () => {
    try {
      const tab = await findTargetMediaTab();
      if (!tab) {
        sendResponse({ ok: false, noTab: true, message: "No YouTube or Spotify tab open in Chrome." });
        return;
      }
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: runMediaActionInPage,
        args: [msg.action, msg.argument || ""]
      });
      const payload = results && results[0] && results[0].result ? results[0].result : { ok: false };
      sendResponse({ ...payload, tabTitle: tab.title, tabUrl: tab.url });
    } catch (err) {
      sendResponse({ ok: false, message: String(err) });
    }
  })();
  return true;
});
