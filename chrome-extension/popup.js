chrome.tabs.query({}, (tabs) => {
  const audible = tabs.filter((t) => t.audible).length;
  document.getElementById("tabSummary").textContent =
    `${tabs.length} Chrome tabs accessible (${audible} playing audio).`;
});
