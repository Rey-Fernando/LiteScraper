// Importar utilidades mejoradas
import { CONFIG, TimeoutManager } from './config.js';
import { SPAHandler } from './spa-handler.js';
import { AsyncProcessor } from './async-processor.js';
import { DataValidator, DataSanitizer } from './validation.js';
import { withRetry } from './retry-utils.js';

// Instancias globales
const spaHandler = new SPAHandler();
const asyncProcessor = new AsyncProcessor();
const validator = new DataValidator();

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

async function tryExtractTables() {
  const tables = Array.from(document.querySelectorAll("table"));
  const limitedTables = tables.slice(0, CONFIG.LIMITS.MAX_TABLES);
  
  return await asyncProcessor.extractTablesAsync({
    maxTables: CONFIG.LIMITS.MAX_TABLES,
    maxRows: CONFIG.LIMITS.MAX_TABLE_ROWS,
    onProgress: (progress) => {
      console.log(`Processing table ${progress.processed}/${progress.total}`);
    }
  });
}

async function scrapePage() {
  try {
    // Detectar si es SPA y esperar contenido
    const isSPA = spaHandler.detectSPA();
    if (isSPA) {
      console.log(`SPA detected: ${spaHandler.detectedFramework}`);
      const strategy = spaHandler.getExtractionStrategy();
      
      // Esperar a que aparezca contenido principal
      await spaHandler.waitForContent(strategy.contentSelectors);
      await spaHandler.waitForStableContent();
    }
    
    // Extraer metadatos básicos
    const meta = extractBasicMetadata();
    
    // Extraer texto de forma asíncrona
    const text = await asyncProcessor.extractTextInChunks(document.body, {
      onProgress: (progress) => {
        console.log(`Text extraction progress: ${progress.processed} nodes, ${progress.chunks} chunks`);
      }
    });
    
    // Extraer tablas de forma asíncrona
    const tables = await tryExtractTables();
    
    // Crear objeto de datos
    const data = { ...meta, text, tables };
    
    // Validar y sanitizar datos
    const validation = validator.validateExtractedData(data);
    if (!validation.isValid) {
      console.warn('Data validation failed:', validation.errors);
    }
    
    const sanitizedData = DataSanitizer.sanitizeExtractedData(data);
    
    return {
      ...sanitizedData,
      _validation: {
        isValid: validation.isValid,
        score: validation.score,
        warnings: validation.warnings
      }
    };
    
  } catch (error) {
    console.error('Error in scrapePage:', error);
    throw new Error(`Scraping failed: ${error.message}`);
  } finally {
    // Limpiar recursos
    spaHandler.cleanup();
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SCRAPE_PAGE") {
    scrapePage().then(sendResponse);
    return true; // Keep the message channel open for async response
  }
  return undefined;
});


