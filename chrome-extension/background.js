// E.D.I.T.H. Chrome All-Tabs & Universal Media Controller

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
  edith: "https://kaushalboii.github.io/edith/"
};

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

function runMediaActionInPage(action, argument) {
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
    return { ok: false, noMedia: true, title: cleanTitle };
  }

  if (action === "play") {
    primary.play();
    return { ok: true, playing: true, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }
  if (action === "pause") {
    elements.forEach((el) => { try { el.pause(); } catch {} });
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
    const sec = Number(argument) || 10;
    primary.currentTime = primary.currentTime + sec;
    return { ok: true, playing: !primary.paused, title: cleanTitle, volumePercent: Math.round(primary.volume * 100) };
  }
  if (action === "seekBackward") {
    const sec = Number(argument) || 10;
    primary.currentTime = Math.max(0, primary.currentTime - sec);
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

async function inspectTabMedia(tab) {
  if (!isControllableUrl(tab.url)) return null;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: runMediaActionInPage,
      args: ["inspect", ""]
    });
    const res = results && results[0] && results[0].result;
    return res && res.hasMedia ? res : null;
  } catch {
    return null;
  }
}

async function getAllTabsEnriched() {
  const tabs = await chrome.tabs.query({});
  const sorted = [...tabs].sort((a, b) => Number(b.audible) - Number(a.audible));
  const out = [];
  for (const tab of sorted) {
    let mediaInfo = null;
    if (isControllableUrl(tab.url) && !tab.url.includes("kaushalboii.github.io/edith")) {
      const likelyMedia =
        tab.audible ||
        /youtube\.com|spotify\.com|soundcloud\.com|music\.apple|vimeo\.com|netflix\.com/i.test(tab.url);
      if (likelyMedia) {
        mediaInfo = await inspectTabMedia(tab);
      }
    }
    out.push({
      id: tab.id,
      windowId: tab.windowId,
      title: cleanTabTitle(tab.title),
      rawTitle: tab.title || "",
      url: tab.url || "",
      active: Boolean(tab.active),
      audible: Boolean(tab.audible),
      muted: Boolean(tab.mutedInfo && tab.mutedInfo.muted),
      hasMedia: Boolean(mediaInfo),
      playing: mediaInfo ? Boolean(mediaInfo.playing) : Boolean(tab.audible),
      volumePercent: mediaInfo ? mediaInfo.volumePercent : 100
    });
  }
  return out;
}

async function findBestMediaTab(explicitTabId = null) {
  const all = await chrome.tabs.query({});
  if (explicitTabId) {
    const exact = all.find((t) => t.id === explicitTabId);
    if (exact) return exact;
  }

  // Priority: audible tab -> known media site tab -> any controllable http(s) tab with <video>/<audio>
  const audible = all.find((t) => t.audible && isControllableUrl(t.url));
  if (audible) return audible;

  const knownMedia = all.filter(
    (t) =>
      isControllableUrl(t.url) &&
      /youtube\.com\/watch|music\.youtube\.com|open\.spotify\.com|soundcloud\.com|youtube\.com/i.test(t.url)
  );
  for (const t of knownMedia) {
    const info = await inspectTabMedia(t);
    if (info) return t;
  }
  if (knownMedia[0]) return knownMedia[0];

  for (const t of all) {
    if (!isControllableUrl(t.url) || t.url.includes("kaushalboii.github.io/edith")) continue;
    const info = await inspectTabMedia(t);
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
      const hay = `${t.title} ${t.url}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    }) ||
    tabs.find((t) => `${t.title} ${t.url}`.toLowerCase().includes(tokens[0])) ||
    null
  );
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== "edith-command") return false;

  (async () => {
    try {
      const { action, argument = "", tabId = null } = msg;

      if (action === "ping") {
        const tabs = await getAllTabsEnriched();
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

      if (action === "listTabs") {
        const tabs = await getAllTabsEnriched();
        sendResponse({ ok: true, tabs, tabCount: tabs.length });
        return;
      }

      if (action === "focusTab") {
        const tabs = await chrome.tabs.query({});
        const target = tabId ? tabs.find((t) => t.id === tabId) : matchTabByQuery(tabs, argument);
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
        const tabs = await chrome.tabs.query({});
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
        const tabs = await chrome.tabs.query({});
        const target = tabId
          ? tabs.find((t) => t.id === tabId)
          : matchTabByQuery(tabs, argument) || (await findBestMediaTab());
        if (!target) {
          sendResponse({ ok: false, message: "No matching tab found to mute." });
          return;
        }
        await chrome.tabs.update(target.id, { muted: mute });
        sendResponse({ ok: true, muted: mute, title: cleanTabTitle(target.title) });
        return;
      }

      if (action === "reloadTab") {
        const tabs = await chrome.tabs.query({});
        const target = tabId
          ? tabs.find((t) => t.id === tabId)
          : matchTabByQuery(tabs, argument) || (await findBestMediaTab());
        if (!target) {
          sendResponse({ ok: false, message: "No matching tab found to reload." });
          return;
        }
        await chrome.tabs.reload(target.id);
        sendResponse({ ok: true, title: cleanTabTitle(target.title) });
        return;
      }

      // Media control across ANY open Chrome tab
      const tab = await findBestMediaTab(tabId);
      if (!tab) {
        sendResponse({ ok: false, noTab: true, message: "No active audio or video tab found in Chrome." });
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
