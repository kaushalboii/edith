// E.D.I.T.H. Chrome All-Tabs & Universal Media Service Worker

const SITE_SHORTCUTS = {
  youtube: "https://www.youtube.com",
  "youtube music": "https://music.youtube.com",
  spotify: "https://open.spotify.com",
  gmail: "https://mail.google.com",
  github: "https://github.com",
  google: "https://www.google.com",
  chatgpt: "https://chatgpt.com",
  claude: "https://claude.ai",
  netflix: "https://www.netflix.com",
  facebook: "https://www.facebook.com",
  instagram: "https://www.instagram.com",
  wikipedia: "https://en.wikipedia.org",
  edith: "https://kaushalboii.github.io/edith/"
};

const MEDIA_URL_RE = /youtube\.com|music\.youtube\.com|open\.spotify\.com|soundcloud\.com|vimeo\.com|netflix\.com|twitch\.tv/i;

function cleanTabTitle(raw) {
  return (raw || "Untitled Tab")
    .replace(" - YouTube Music", "")
    .replace(" - YouTube", "")
    .replace(" | Spotify", "")
    .trim();
}

function isControllableUrl(url) {
  return Boolean(url && (url.startsWith("http://") || url.startsWith("https://")));
}

function isEdithTab(tab) {
  return Boolean(tab.url && tab.url.includes("kaushalboii.github.io/edith"));
}

// Executed inside the target Chrome tab
async function runMediaActionInPage(action, argument) {
  const elements = Array.from(document.querySelectorAll("video, audio"));
  const primary =
    elements.find((el) => !el.paused && el.readyState > 0) ||
    elements.find((el) => el.duration > 0 || el.src || el.currentSrc) ||
    elements[0] ||
    null;

  const cleanTitle = (document.title || "Browser Media")
    .replace(" - YouTube Music", "")
    .replace(" - YouTube", "")
    .replace(" | Spotify", "")
    .trim();

  if (action === "ping" || action === "inspect") {
    return {
      ok: true,
      hasMedia: Boolean(primary),
      title: cleanTitle,
      playing: primary ? !primary.paused : false,
      volumePercent: primary ? Math.round(primary.volume * 100) : 100
    };
  }

  if (!primary) {
    // Some web players (e.g. Spotify) hide <audio> or use buttons directly
    const playPauseBtn = document.querySelector("[data-testid='control-button-playpause'], #play-pause-button, .ytp-play-button");
    if ((action === "play" || action === "pause") && playPauseBtn) {
      playPauseBtn.click();
      return { ok: true, playing: action === "play", title: cleanTitle, volumePercent: 100 };
    }
    return { ok: false, noMedia: true, title: cleanTitle, message: `No media player found in ${cleanTitle}.` };
  }

  if (action === "play") {
    try {
      await primary.play();
    } catch {}
    if (primary.paused) {
      const btn = document.querySelector(".ytp-play-button, #play-pause-button, [data-testid='control-button-playpause']");
      if (btn) btn.click();
    }
    return { ok: true, playing: !primary.paused || true, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  if (action === "pause") {
    elements.forEach((el) => {
      try { el.pause(); } catch {}
    });
    return { ok: true, playing: false, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  if (action === "next") {
    const nextBtn = document.querySelector(
      ".ytp-next-button, ytmusic-player-bar .next-button, [data-testid='control-button-skip-forward'], [aria-label*='Next']"
    );
    if (nextBtn) {
      nextBtn.click();
    } else if (Number.isFinite(primary.duration)) {
      primary.currentTime = Math.min(primary.duration, primary.currentTime + 30);
    }
    return { ok: true, playing: true, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  if (action === "previous") {
    const prevBtn = document.querySelector(
      ".ytp-prev-button, ytmusic-player-bar .previous-button, [data-testid='control-button-skip-back'], [aria-label*='Previous']"
    );
    if (prevBtn && primary.currentTime < 5) {
      prevBtn.click();
    } else {
      primary.currentTime = 0;
    }
    return { ok: true, playing: !primary.paused, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  if (action === "seekForward") {
    primary.currentTime = primary.currentTime + (Number(argument) || 10);
    return { ok: true, playing: !primary.paused, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  if (action === "seekBackward") {
    primary.currentTime = Math.max(0, primary.currentTime - (Number(argument) || 10));
    return { ok: true, playing: !primary.paused, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  if (action === "volumeSet") {
    const pct = Math.min(100, Math.max(0, Number(argument) || 0));
    elements.forEach((el) => {
      el.volume = pct / 100;
      el.muted = pct === 0;
    });
    return { ok: true, playing: !primary.paused, title: cleanTitle, volumePercent: pct };
  }

  if (action === "nowPlaying") {
    return { ok: true, playing: !primary.paused, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }

  return { ok: false, message: "Unsupported media action." };
}

function inspectTabFast(tab, timeoutMs = 450) {
  if (!isControllableUrl(tab.url) || tab.discarded) return Promise.resolve(null);
  return Promise.race([
    chrome.scripting
      .executeScript({ target: { tabId: tab.id }, func: runMediaActionInPage, args: ["inspect", ""] })
      .then((res) => (res && res[0] && res[0].result && res[0].result.hasMedia ? res[0].result : null))
      .catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
  ]);
}

async function getTabsFast() {
  const all = await chrome.tabs.query({});
  const candidateMediaTabs = all
    .filter((t) => !isEdithTab(t) && isControllableUrl(t.url) && (t.audible || MEDIA_URL_RE.test(t.url)))
    .slice(0, 4);

  const inspectedPairs = await Promise.all(
    candidateMediaTabs.map(async (t) => [t.id, await inspectTabFast(t)])
  );
  const inspectedMap = new Map(inspectedPairs);

  const enriched = all
    .filter((t) => !isEdithTab(t))
    .map((tab) => {
      const info = inspectedMap.get(tab.id) || null;
      const isMediaSite = Boolean(tab.audible || MEDIA_URL_RE.test(tab.url || ""));
      return {
        id: tab.id,
        windowId: tab.windowId,
        title: cleanTabTitle(tab.title),
        url: tab.url || "",
        active: Boolean(tab.active),
        audible: Boolean(tab.audible),
        muted: Boolean(tab.mutedInfo && tab.mutedInfo.muted),
        hasMedia: Boolean(info ? info.hasMedia : isMediaSite),
        playing: info ? Boolean(info.playing) : Boolean(tab.audible),
        volumePercent: info ? info.volumePercent : 100
      };
    });

  // Sort playing / media tabs first
  enriched.sort((a, b) => Number(b.playing || b.audible) - Number(a.playing || a.audible) || Number(b.hasMedia) - Number(a.hasMedia));
  return enriched;
}

async function findBestMediaTab(explicitTabId = null, queryHint = "") {
  const all = (await chrome.tabs.query({})).filter((t) => !isEdithTab(t) && isControllableUrl(t.url));
  if (explicitTabId) {
    const exact = all.find((t) => t.id === explicitTabId);
    if (exact) return exact;
  }
  if (queryHint) {
    const hinted = matchTabByQuery(all, queryHint);
    if (hinted) return hinted;
  }

  const audible = all.find((t) => t.audible);
  if (audible) return audible;

  const watchTabs = all.filter((t) => /youtube\.com\/watch|music\.youtube\.com|open\.spotify\.com/i.test(t.url));
  for (const t of watchTabs) {
    const info = await inspectTabFast(t, 500);
    if (info) return t;
  }
  if (watchTabs[0]) return watchTabs[0];

  const mediaSite = all.find((t) => MEDIA_URL_RE.test(t.url));
  if (mediaSite) return mediaSite;

  for (const t of all.slice(0, 8)) {
    const info = await inspectTabFast(t, 350);
    if (info) return t;
  }
  return null;
}

function matchTabByQuery(tabs, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return null;
  const tokens = q.split(/\s+/).filter(Boolean);
  return (
    tabs.find((t) => {
      const hay = `${t.title || ""} ${t.url || ""}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    }) ||
    tabs.find((t) => `${t.title || ""} ${t.url || ""}`.toLowerCase().includes(tokens[0])) ||
    null
  );
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "edith-command") return false;

  (async () => {
    try {
      const { action, argument = "", tabId = null } = msg;

      if (action === "ping" || action === "listTabs") {
        const tabs = await getTabsFast();
        const mediaTab = tabs.find((t) => t.playing) || tabs.find((t) => t.hasMedia) || null;
        sendResponse({
          ok: true,
          tabCount: tabs.length,
          tabs,
          mediaTab,
          title: mediaTab ? mediaTab.title : `${tabs.length} Chrome tabs open`,
          playing: mediaTab ? mediaTab.playing : false,
          volumePercent: mediaTab ? mediaTab.volumePercent : 100
        });
        return;
      }

      if (action === "focusTab") {
        const tabs = await chrome.tabs.query({});
        const target = tabId ? tabs.find((t) => t.id === tabId) : matchTabByQuery(tabs.filter((t) => !isEdithTab(t)), argument);
        if (!target) {
          sendResponse({ ok: false, notFound: true, message: `No open tab matching "${argument}".` });
          return;
        }
        await chrome.windows.update(target.windowId, { focused: true });
        await chrome.tabs.update(target.id, { active: true });
        sendResponse({ ok: true, tabId: target.id, title: cleanTabTitle(target.title), url: target.url });
        return;
      }

      if (action === "openUrl") {
        const q = (argument || "").trim().toLowerCase();
        let targetUrl = SITE_SHORTCUTS[q];
        if (!targetUrl) {
          if (q.startsWith("http://") || q.startsWith("https://")) {
            targetUrl = argument.trim();
          } else if (q.includes(".") && !q.includes(" ")) {
            targetUrl = `https://${q}`;
          } else {
            targetUrl = `https://www.google.com/search?q=${encodeURIComponent(argument.trim())}`;
          }
        }
        const created = await chrome.tabs.create({ url: targetUrl, active: true });
        sendResponse({ ok: true, tabId: created.id, title: argument.trim(), url: targetUrl });
        return;
      }

      if (action === "closeTab") {
        const tabs = (await chrome.tabs.query({})).filter((t) => !isEdithTab(t));
        const target = tabId
          ? tabs.find((t) => t.id === tabId)
          : matchTabByQuery(tabs, argument) || tabs.find((t) => t.audible);
        if (!target) {
          sendResponse({ ok: false, message: "No matching tab found to close." });
          return;
        }
        const title = cleanTabTitle(target.title);
        await chrome.tabs.remove(target.id);
        sendResponse({ ok: true, title });
        return;
      }

      if (action === "muteTab" || action === "unmuteTab") {
        const mute = action === "muteTab";
        const tabs = (await chrome.tabs.query({})).filter((t) => !isEdithTab(t));
        const target = tabId
          ? tabs.find((t) => t.id === tabId)
          : matchTabByQuery(tabs, argument) || (await findBestMediaTab());
        if (!target) {
          sendResponse({ ok: false, message: "No matching tab found." });
          return;
        }
        await chrome.tabs.update(target.id, { muted: mute });
        sendResponse({ ok: true, muted: mute, title: cleanTabTitle(target.title) });
        return;
      }

      if (action === "reloadTab") {
        const tabs = (await chrome.tabs.query({})).filter((t) => !isEdithTab(t));
        const target = tabId ? tabs.find((t) => t.id === tabId) : matchTabByQuery(tabs, argument);
        if (!target) {
          sendResponse({ ok: false, message: "No matching tab found to reload." });
          return;
        }
        await chrome.tabs.reload(target.id);
        sendResponse({ ok: true, title: cleanTabTitle(target.title) });
        return;
      }

      if (action === "captureScreenshot") {
        const win = await chrome.windows.getLastFocused();
        const dataUrl = await chrome.tabs.captureVisibleTab(win.id, { format: "png" });
        sendResponse({ ok: true, dataUrl });
        return;
      }

      const tab = await findBestMediaTab(tabId);
      if (!tab) {
        sendResponse({ ok: false, noTab: true, message: "Open a YouTube, Spotify, or media tab in Chrome first." });
        return;
      }

      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: runMediaActionInPage,
        args: [action, argument]
      });
      const payload = results && results[0] && results[0].result ? results[0].result : { ok: false };
      sendResponse({
        ...payload,
        tabId: tab.id,
        title: payload.title || cleanTabTitle(tab.title),
        tabUrl: tab.url
      });
    } catch (err) {
      sendResponse({ ok: false, message: String(err) });
    }
  })();

  return true;
});
