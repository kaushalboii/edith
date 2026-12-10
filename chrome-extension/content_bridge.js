// Relays commands between the E.D.I.T.H. web HUD and Chrome's background extension worker.
window.addEventListener("message", (event) => {
  if (event.source !== window || !event.data || event.data.source !== "edith-web") return;
  const { requestId, action, argument } = event.data;

  chrome.runtime.sendMessage(
    { type: "edith-media", action, argument },
    (response) => {
      window.postMessage(
        {
          source: "edith-extension",
          requestId,
          response: response || { ok: false, message: "Extension unreachable." }
        },
        "*"
      );
    }
  );
});

window.postMessage({ source: "edith-extension-ready" }, "*");
