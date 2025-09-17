function getVisibleTextFromNode(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const style = window.getComputedStyle(parent);
      if (style && (style.visibility === "hidden" || style.display === "none")) return NodeFilter.FILTER_REJECT;
      const text = node.nodeValue?.replace(/\s+/g, " ").trim();
      return text ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const parts = [];
  let current;
  while ((current = walker.nextNode())) {
    parts.push(current.nodeValue.replace(/\s+/g, " ").trim());
  }
  return parts.join("\n");
}

function extractBasicMetadata() {
  const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute('content') || "";
  const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content') || "";
  const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content') || "";
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || "";
  return {
    title: document.title || ogTitle || "",
    url: location.href,
    hostname: location.hostname,
    meta: {
      description: metaDesc || ogDesc || "",
      ogTitle,
      ogDescription: ogDesc,
      canonical,
    },
  };
}

function tryExtractTables() {
  const tables = Array.from(document.querySelectorAll("table"));
  return tables.slice(0, 5).map((table) => {
    const rows = Array.from(table.rows).map((tr) => Array.from(tr.cells).map((td) => td.innerText.replace(/\s+/g, " ").trim()));
    return rows;
  });
}

async function scrapePage() {
  const meta = extractBasicMetadata();
  const text = getVisibleTextFromNode(document.body);
  const tables = tryExtractTables();
  return { ...meta, text, tables };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SCRAPE_PAGE") {
    scrapePage().then(sendResponse);
    return true; // Keep the message channel open for async response
  }
  return undefined;
});


