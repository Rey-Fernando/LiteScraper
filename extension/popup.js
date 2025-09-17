async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function formatAsJSON(payload) {
  return JSON.stringify(payload, null, 2);
}

function escapeCSV(value) {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return '"' + str.replaceAll('"', '""') + '"';
  }
  return str;
}

function formatAsCSV(payload) {
  const lines = (payload.text || "").split(/\r?\n/).filter(Boolean);
  const rows = ["line"].concat(lines);
  return rows.map(escapeCSV).join("\n");
}

function formatAsMarkdown(payload) {
  const title = payload.title || "(sin título)";
  const url = payload.url || "";
  const text = payload.text || "";
  return `# ${title}\n\n> ${url}\n\n## Contenido\n\n${text}\n`;
}

function buildFilename(base, ext) {
  const truncated = (base || "page").slice(0, 60);
  const safeBase = truncated.replace(/[^a-z0-9-_]+/gi, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `${safeBase || "page"}-${timestamp}.${ext}`;
}

async function ensureContentInjected(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"],
    });
  } catch (_) {
    // Ignore if already injected or not needed
  }
}

function isRestrictedUrl(url) {
  return /^chrome:|^edge:|^about:|^chrome-extension:|^https?:\/\/chrome\.google\.com\//i.test(url || "");
}

async function scrapeCurrentTab() {
  const tab = await getActiveTab();
  if (!tab?.id) throw new Error("No se encontró la pestaña activa");
  if (isRestrictedUrl(tab.url)) {
    throw new Error("Esta página no permite inyección. Probá en un sitio http/https.");
  }
  await ensureContentInjected(tab.id);
  try {
    return await chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_PAGE" });
  } catch (e) {
    // Reintento breve por si todavía no registró el listener
    await new Promise(r => setTimeout(r, 150));
    await ensureContentInjected(tab.id);
    return await chrome.tabs.sendMessage(tab.id, { type: "SCRAPE_PAGE" });
  }
}

async function downloadContent(filename, mime, content) {
  const res = await chrome.runtime.sendMessage({
    type: "DOWNLOAD_FILE",
    payload: { filename, mime, content },
  });
  if (!res?.ok) throw new Error(res?.error || "Fallo al descargar");
}

document.getElementById("scrape").addEventListener("click", async () => {
  const button = document.getElementById("scrape");
  const format = document.getElementById("format").value;
  button.disabled = true;
  try {
    const data = await scrapeCurrentTab();
    let content = "";
    let mime = "text/plain;charset=utf-8";
    let ext = "txt";
    if (format === "json") {
      content = formatAsJSON(data);
      mime = "application/json;charset=utf-8";
      ext = "json";
    } else if (format === "csv") {
      content = formatAsCSV(data);
      mime = "text/csv;charset=utf-8";
      ext = "csv";
    } else {
      content = formatAsMarkdown(data);
      mime = "text/markdown;charset=utf-8";
      ext = "md";
    }
    const base = (data.hostname || data.title || "page");
    const filename = buildFilename(base, ext);
    await downloadContent(filename, mime, content);
    window.close();
  } catch (err) {
    console.error(err);
    alert("Error: " + (err.message || err));
  } finally {
    button.disabled = false;
  }
});


