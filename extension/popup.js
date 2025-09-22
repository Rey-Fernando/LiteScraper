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

function formatTablesAsCSV(payload) {
  const tables = Array.isArray(payload.tables) ? payload.tables : [];
  if (tables.length === 0) return "";
  const parts = [];
  tables.forEach((table, idx) => {
    parts.push(`# Tabla ${idx + 1}`);
    (Array.isArray(table) ? table : []).forEach((row) => {
      const cells = (Array.isArray(row) ? row : []).map(escapeCSV).join(",");
      parts.push(cells);
    });
    parts.push("");
  });
  return parts.join("\n");
}

function formatAsMarkdown(payload) {
  const title = payload.title || "(sin título)";
  const url = payload.url || "";
  const text = payload.text || "";
  return `# ${title}\n\n> ${url}\n\n## Contenido\n\n${text}\n`;
}

function formatAsAIContext(payload) {
  const title = payload.title || "(sin título)";
  const url = payload.url || "";
  const text = payload.text || "";
  const tables = Array.isArray(payload.tables) ? payload.tables : [];
  
  let content = `# ${title}\n\n**URL:** ${url}\n\n**Fecha:** ${new Date().toISOString()}\n\n`;
  
  // Resumen del contenido
  const textLines = text.split('\n').filter(line => line.trim());
  const wordCount = text.split(/\s+/).length;
  content += `**Resumen:** ${textLines.length} líneas, ~${wordCount} palabras\n\n`;
  
  // Contenido principal
  content += `## Contenido principal\n\n${text}\n\n`;
  
  // Tablas si existen
  if (tables.length > 0) {
    content += `## Tablas encontradas (${tables.length})\n\n`;
    tables.forEach((table, idx) => {
      content += `### Tabla ${idx + 1}\n\n`;
      if (Array.isArray(table) && table.length > 0) {
        content += `| ${Array.isArray(table[0]) ? table[0].join(' | ') : ''} |\n`;
        content += `| ${Array.isArray(table[0]) ? table[0].map(() => '---').join(' | ') : ''} |\n`;
        table.slice(1).forEach(row => {
          if (Array.isArray(row)) {
            content += `| ${row.join(' | ')} |\n`;
          }
        });
      }
      content += '\n';
    });
  }
  
  return content;
}

function estimateTokens(text) {
  // Estimación aproximada: 1 token ≈ 4 caracteres en español
  return Math.ceil(text.length / 4);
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

async function saveLastFormat(format) {
  try {
    await chrome.storage.local.set({ lastFormat: format });
  } catch (e) {
    console.warn("No se pudo guardar el último formato:", e);
  }
}

async function loadLastFormat() {
  try {
    const result = await chrome.storage.local.get(['lastFormat']);
    return result.lastFormat || 'md';
  } catch (e) {
    console.warn("No se pudo cargar el último formato:", e);
    return 'md';
  }
}

// Cargar último formato al inicializar
document.addEventListener('DOMContentLoaded', async () => {
  const lastFormat = await loadLastFormat();
  const formatSelect = document.getElementById('format');
  if (formatSelect && lastFormat) {
    formatSelect.value = lastFormat;
  }
});

document.getElementById("scrape").addEventListener("click", async () => {
  const button = document.getElementById("scrape");
  const format = document.getElementById("format").value;
  await saveLastFormat(format);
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
    } else if (format === "csv_tables") {
      content = formatTablesAsCSV(data);
      mime = "text/csv;charset=utf-8";
      ext = "csv";
    } else if (format === "ai_context") {
      content = formatAsAIContext(data);
      mime = "text/markdown;charset=utf-8";
      ext = "md";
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

document.getElementById("copy").addEventListener("click", async () => {
  const button = document.getElementById("copy");
  const format = document.getElementById("format").value;
  button.disabled = true;
  try {
    const data = await scrapeCurrentTab();
    let content = "";
    if (format === "json") {
      content = formatAsJSON(data);
    } else if (format === "csv") {
      content = formatAsCSV(data);
    } else if (format === "csv_tables") {
      content = formatTablesAsCSV(data);
    } else if (format === "ai_context") {
      content = formatAsAIContext(data);
    } else {
      content = formatAsMarkdown(data);
    }
    if (typeof content !== "string") content = String(content ?? "");
    
    const sizeBytes = new TextEncoder().encode(content).length;
    const estimatedTokens = estimateTokens(content);
    const MAX_COPY_BYTES = 150 * 1024; // ~150KB
    
    if (sizeBytes > MAX_COPY_BYTES) {
      alert(`El contenido es grande para copiar (~${Math.round(sizeBytes/1024)}KB, ~${estimatedTokens} tokens). Te sugerimos descargarlo.`);
      return;
    }
    
    await navigator.clipboard.writeText(content);
    alert(`Contenido copiado al portapapeles (~${estimatedTokens} tokens, ${Math.round(sizeBytes/1024)}KB)`);
    window.close();
  } catch (err) {
    console.error(err);
    alert("Error al copiar: " + (err.message || err));
  } finally {
    button.disabled = false;
  }
});


