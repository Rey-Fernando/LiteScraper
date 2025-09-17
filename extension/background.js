chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "DOWNLOAD_FILE") {
    const { filename, mime, content } = message.payload || {};
    try {
      // Use data URL (base64) for MV3 service worker compatibility
      const m = mime || "application/octet-stream;charset=utf-8";
      const base64 = btoa(unescape(encodeURIComponent(String(content ?? ""))));
      const url = `data:${m};base64,${base64}`;
      chrome.downloads.download({ url, filename, saveAs: true }).then(
        (id) => {
          sendResponse({ ok: true, id });
        },
        (err) => {
          sendResponse({ ok: false, error: String(err) });
        }
      );
    } catch (e) {
      sendResponse({ ok: false, error: String(e) });
    }
    return true; // async response
  }
  return undefined;
});


