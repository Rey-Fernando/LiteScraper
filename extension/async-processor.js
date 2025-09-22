// Procesamiento asíncrono para contenido grande
import { CONFIG } from './config.js';
import { TimeoutManager } from './config.js';

export class AsyncProcessor {
  constructor() {
    this.isProcessing = false;
    this.progressCallback = null;
  }
  
  // Procesar texto en chunks para evitar bloqueo de UI
  async extractTextInChunks(root, options = {}) {
    const {
      chunkSize = CONFIG.LIMITS.CHUNK_SIZE,
      maxLength = CONFIG.LIMITS.MAX_TEXT_LENGTH,
      onProgress = null
    } = options;
    
    this.isProcessing = true;
    this.progressCallback = onProgress;
    
    try {
      return await TimeoutManager.withTimeout(
        this._processTextChunks(root, chunkSize, maxLength),
        CONFIG.TIMEOUTS.SCRAPING_OPERATION,
        'Text extraction'
      );
    } finally {
      this.isProcessing = false;
      this.progressCallback = null;
    }
  }
  
  async _processTextChunks(root, chunkSize, maxLength) {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          
          const style = window.getComputedStyle(parent);
          if (style.visibility === 'hidden' || style.display === 'none') {
            return NodeFilter.FILTER_REJECT;
          }
          
          const text = node.nodeValue?.replace(/\s+/g, ' ').trim();
          return text ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      }
    );
    
    const chunks = [];
    let currentChunk = [];
    let nodeCount = 0;
    let totalLength = 0;
    
    while (walker.nextNode()) {
      const text = walker.currentNode.nodeValue.replace(/\s+/g, ' ').trim();
      currentChunk.push(text);
      nodeCount++;
      totalLength += text.length;
      
      // Verificar límite de longitud
      if (totalLength > maxLength) {
        console.warn(`Text extraction stopped at ${totalLength} characters (limit: ${maxLength})`);
        break;
      }
      
      // Procesar chunk cuando alcance el tamaño
      if (nodeCount % chunkSize === 0) {
        chunks.push(currentChunk.join(' '));
        currentChunk = [];
        
        // Reportar progreso
        if (this.progressCallback) {
          this.progressCallback({
            processed: nodeCount,
            totalLength,
            chunks: chunks.length
          });
        }
        
        // Yield control para mantener UI responsiva
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    
    // Procesar chunk final
    if (currentChunk.length > 0) {
      chunks.push(currentChunk.join(' '));
    }
    
    return chunks.join('\n');
  }
  
  // Procesar tablas de forma asíncrona
  async extractTablesAsync(options = {}) {
    const {
      maxTables = CONFIG.LIMITS.MAX_TABLES,
      maxRows = CONFIG.LIMITS.MAX_TABLE_ROWS,
      onProgress = null
    } = options;
    
    const tables = Array.from(document.querySelectorAll('table'));
    const results = [];
    
    for (let i = 0; i < Math.min(tables.length, maxTables); i++) {
      const table = tables[i];
      
      try {
        const rows = await this._processTableRows(table, maxRows);
        results.push(rows);
        
        if (onProgress) {
          onProgress({
            processed: i + 1,
            total: Math.min(tables.length, maxTables),
            currentTable: table
          });
        }
        
        // Yield control
        await new Promise(resolve => setTimeout(resolve, 0));
        
      } catch (error) {
        console.warn(`Error processing table ${i + 1}:`, error);
        results.push([]); // Tabla vacía como fallback
      }
    }
    
    return results;
  }
  
  async _processTableRows(table, maxRows) {
    const rows = Array.from(table.rows);
    const processedRows = [];
    
    for (let i = 0; i < Math.min(rows.length, maxRows); i++) {
      const row = rows[i];
      const cells = Array.from(row.cells).map(cell => 
        cell.innerText.replace(/\s+/g, ' ').trim()
      );
      processedRows.push(cells);
      
      // Yield cada 100 filas
      if (i % 100 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    
    return processedRows;
  }
  
  // Validar tamaño de datos antes de procesar
  validateDataSize(data) {
    const errors = [];
    
    if (data.text && data.text.length > CONFIG.LIMITS.MAX_TEXT_LENGTH) {
      errors.push(`Text too large: ${data.text.length} > ${CONFIG.LIMITS.MAX_TEXT_LENGTH}`);
    }
    
    if (data.tables && data.tables.length > CONFIG.LIMITS.MAX_TABLES) {
      errors.push(`Too many tables: ${data.tables.length} > ${CONFIG.LIMITS.MAX_TABLES}`);
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings: errors.length > 0 ? ['Data size limits exceeded'] : []
    };
  }
  
  // Cancelar procesamiento
  cancel() {
    this.isProcessing = false;
  }
}

