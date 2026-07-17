globalThis.chrome = globalThis.chrome || {};
chrome.runtime = chrome.runtime || {};
chrome.runtime.onMessage = chrome.runtime.onMessage || { addListener() {} };
chrome.runtime.sendMessage = chrome.runtime.sendMessage || (async () => ({ ok: false }));
