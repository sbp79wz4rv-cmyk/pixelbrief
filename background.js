const ENABLED_BADGE = {
  text: "ON",
  color: "#50e3c2"
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: ENABLED_BADGE.color });
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !tab.url) return;

  const supported =
    tab.url.startsWith("https://chatgpt.com/") ||
    tab.url.startsWith("https://chat.openai.com/") ||
    tab.url.startsWith("http://localhost:") ||
    tab.url.startsWith("http://127.0.0.1:");

  if (!supported) {
    await chrome.action.setBadgeText({ tabId: tab.id, text: "!" });
    await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: "#f2a65a" });
    return;
  }

  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "PIXELBRIEF_TOGGLE" });
    await setBadge(tab.id, response?.enabled !== false);
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
    await setBadge(tab.id, true);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "PIXELBRIEF_CAPTURE_VIEWPORT") return false;

  const windowId = sender.tab?.windowId;
  chrome.tabs.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
    if (chrome.runtime.lastError || !dataUrl) {
      sendResponse({
        ok: false,
        error: chrome.runtime.lastError?.message || "无法获取当前页面快照"
      });
      return;
    }
    sendResponse({ ok: true, dataUrl });
  });
  return true;
});

async function setBadge(tabId, enabled) {
  await chrome.action.setBadgeBackgroundColor({
    tabId,
    color: enabled ? ENABLED_BADGE.color : "#666b70"
  });
  await chrome.action.setBadgeText({
    tabId,
    text: enabled ? ENABLED_BADGE.text : ""
  });
}
