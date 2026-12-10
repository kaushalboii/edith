chrome.tabs.query({}, (tabs) => {
  const controllable = tabs.filter((t) => t.url && !t.url.includes("kaushalboii.github.io/edith"));
  const audible = controllable.filter((t) => t.audible).length;
  document.getElementById("tabSummary").textContent =
    `${controllable.length} Chrome tabs ready (${audible} playing audio).`;
});
