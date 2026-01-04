chrome.commands.onCommand.addListener((command) => {
  if (command !== "toggle-regex-find") return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab || !tab.id) return;
    chrome.tabs.sendMessage(tab.id, { type: "regex-find-toggle" });
  });
});
