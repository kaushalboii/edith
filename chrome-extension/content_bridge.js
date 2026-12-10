// Reliable bridge between E.D.I.T.H. Web HUD and the Chrome Extension service worker.

function announceReady() {
  window.postMessage({ source: "edith-extension-ready" }, "*");
}

window.addEventListener("message", (event) => {
  if (event.source !== window || !event.data || event.data.source !== "edith-web") return;
  const { requestId, action, argument, tabId } = event.data;

  if (action === "handshake") {
    announceReady();
    window.postMessage({ source: "edith-extension", requestId, response: { ok: true } }, "*");
    return;
  }

  try {
    chrome.runtime.sendMessage(
      { type: "edith-command", action, argument, tabId },
      (response) => {
        if (chrome.runtime.lastError) {
          window.postMessage(
            {
              source: "edith-extension",
              requestId,
              response: { ok: false, message: chrome.runtime.lastError.message }
            },
            "*"
          );
          return;
        }
        window.postMessage(
          {
            source: "edith-extension",
            requestId,
            response: response || { ok: false, message: "No response from extension." }
          },
          "*"
        );
      }
    );
  } catch (err) {
    window.postMessage(
      {
        source: "edith-extension",
        requestId,
        response: { ok: false, invalidated: true, message: "Extension reloaded. Refresh this tab." }
      },
      "*"
    );
  }
});

announceReady();
