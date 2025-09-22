// Sistema de validación y sanitización de datos
import { CONFIG } from './config.js';

export class DataValidator {
  constructor() {
    this.errors = [];
    this.warnings = [];
  }
  
  // Validar datos extraídos
  validateExtractedData(data) {
    this.errors = [];
    this.warnings = [];
    
    // Validar estructura básica
    this._validateBasicStructure(data);
    
    // Validar título
    this._validateTitle(data.title);
    
    // Validar URL
    this._validateUrl(data.url);
    
    // Validar texto
    this._validateText(data.text);
    
    // Validar tablas
    this._validateTables(data.tables);
    
    // Validar metadatos
    this._validateMetadata(data.meta);
    
    return {
      isValid: this.errors.length === 0,
      errors: this.errors,
      warnings: this.warnings,
      score: this._calculateQualityScore(data)
    };
  }
  
  _validateBasicStructure(data) {
    if (!data || typeof data !== 'object') {
      this.errors.push('Invalid data structure');
      return;
    }
    
    const requiredFields = ['title', 'url', 'text'];
    for (const field of requiredFields) {
      if (!(field in data)) {
        this.errors.push(`Missing required field: ${field}`);
      }
    }
  }
  
  _validateTitle(title) {
    if (!title || typeof title !== 'string') {
      this.errors.push('Invalid title');
      return;
    }
    
    const cleanTitle = title.trim();
    if (cleanTitle.length === 0) {
      this.warnings.push('Empty title');
    } else if (cleanTitle.length > 200) {
      this.warnings.push('Title too long');
    }
    
    // Detectar títulos genéricos
    const genericTitles = ['untitled', 'sin título', 'page', 'document'];
    if (genericTitles.includes(cleanTitle.toLowerCase())) {
      this.warnings.push('Generic title detected');
    }
  }
  
  _validateUrl(url) {
    if (!url || typeof url !== 'string') {
      this.errors.push('Invalid URL');
      return;
    }
    
    try {
      const urlObj = new URL(url);
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        this.errors.push('Invalid URL protocol');
      }
    } catch (e) {
      this.errors.push('Malformed URL');
    }
  }
  
  _validateText(text) {
    if (!text || typeof text !== 'string') {
      this.errors.push('Invalid text content');
      return;
    }
    
    const textLength = text.length;
    
    if (textLength === 0) {
      this.warnings.push('Empty text content');
    } else if (textLength > CONFIG.LIMITS.MAX_TEXT_LENGTH) {
      this.errors.push(`Text too large: ${textLength} > ${CONFIG.LIMITS.MAX_TEXT_LENGTH}`);
    } else if (textLength < 100) {
      this.warnings.push('Very short text content');
    }
    
    // Detectar contenido sospechoso
    this._detectSuspiciousContent(text);
  }
  
  _validateTables(tables) {
    if (!Array.isArray(tables)) {
      this.errors.push('Tables must be an array');
      return;
    }
    
    if (tables.length > CONFIG.LIMITS.MAX_TABLES) {
      this.errors.push(`Too many tables: ${tables.length} > ${CONFIG.LIMITS.MAX_TABLES}`);
    }
    
    tables.forEach((table, index) => {
      if (!Array.isArray(table)) {
        this.errors.push(`Table ${index + 1} is not an array`);
        return;
      }
      
      if (table.length > CONFIG.LIMITS.MAX_TABLE_ROWS) {
        this.warnings.push(`Table ${index + 1} has too many rows: ${table.length}`);
      }
      
      // Validar estructura de filas
      table.forEach((row, rowIndex) => {
        if (!Array.isArray(row)) {
          this.errors.push(`Table ${index + 1}, row ${rowIndex + 1} is not an array`);
        }
      });
    });
  }
  
  _validateMetadata(meta) {
    if (!meta || typeof meta !== 'object') {
      this.warnings.push('Missing metadata');
      return;
    }
    
    // Validar descripción
    if (meta.description && meta.description.length > 500) {
      this.warnings.push('Description too long');
    }
  }
  
  _detectSuspiciousContent(text) {
    // Detectar contenido que podría ser spam o no relevante
    const suspiciousPatterns = [
      /advertisement/i,
      /sponsored/i,
      /click here/i,
      /buy now/i,
      /free download/i
    ];
    
    for (const pattern of suspiciousPatterns) {
      if (pattern.test(text)) {
        this.warnings.push('Suspicious content detected');
        break;
      }
    }
    
    // Detectar contenido muy repetitivo
    const words = text.toLowerCase().split(/\s+/);
    const wordCounts = {};
    words.forEach(word => {
      wordCounts[word] = (wordCounts[word] || 0) + 1;
    });
    
    const maxRepetition = Math.max(...Object.values(wordCounts));
    if (maxRepetition > words.length * 0.1) {
      this.warnings.push('Highly repetitive content detected');
    }
  }
  
  _calculateQualityScore(data) {
    let score = 100;
    
    // Penalizar por errores
    score -= this.errors.length * 20;
    
    // Penalizar por warnings
    score -= this.warnings.length * 5;
    
    // Bonificar por contenido rico
    if (data.text && data.text.length > 1000) score += 10;
    if (data.tables && data.tables.length > 0) score += 15;
    if (data.meta && data.meta.description) score += 5;
    
    return Math.max(0, Math.min(100, score));
  }
}

// Sanitizador de datos
export class DataSanitizer {
  static sanitizeText(text) {
    if (typeof text !== 'string') return '';
    
    return text
      .replace(/\r\n/g, '\n')           // Normalizar saltos de línea
      .replace(/\r/g, '\n')              // Normalizar retornos de carro
      .replace(/\n{3,}/g, '\n\n')       // Limitar saltos de línea múltiples
      .replace(/[^\x20-\x7E\u00A0-\uFFFF]/g, '') // Remover caracteres no imprimibles
      .trim();
  }
  
  static sanitizeTitle(title) {
    if (typeof title !== 'string') return '';
    
    return title
      .replace(/[<>:"/\\|?*]/g, '')     // Remover caracteres inválidos para archivos
      .replace(/\s+/g, ' ')              // Normalizar espacios
      .trim()
      .slice(0, 200);                   // Limitar longitud
  }
  
  static sanitizeUrl(url) {
    if (typeof url !== 'string') return '';
    
    try {
      const urlObj = new URL(url);
      return urlObj.toString();
    } catch (e) {
      return '';
    }
  }
  
  static sanitizeTable(table) {
    if (!Array.isArray(table)) return [];
    
    return table.map(row => {
      if (!Array.isArray(row)) return [];
      
      return row.map(cell => {
        if (typeof cell !== 'string') return '';
        
        return cell
          .replace(/\s+/g, ' ')          // Normalizar espacios
          .replace(/[^\x20-\x7E\u00A0-\uFFFF]/g, '') // Remover caracteres no imprimibles
          .trim()
          .slice(0, 1000);               // Limitar longitud de celda
      });
    });
  }
  
  static sanitizeExtractedData(data) {
    if (!data || typeof data !== 'object') return data;
    
    return {
      ...data,
      title: this.sanitizeTitle(data.title),
      url: this.sanitizeUrl(data.url),
      text: this.sanitizeText(data.text),
      tables: Array.isArray(data.tables) ? 
        data.tables.map(table => this.sanitizeTable(table)) : [],
      meta: data.meta ? {
        ...data.meta,
        description: this.sanitizeText(data.meta.description || ''),
        ogTitle: this.sanitizeTitle(data.meta.ogTitle || ''),
        ogDescription: this.sanitizeText(data.meta.ogDescription || '')
      } : {}
    };
  }
}

