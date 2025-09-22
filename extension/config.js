// Configuración centralizada para LiteScraper
export const CONFIG = {
  // Timeouts en milisegundos
  TIMEOUTS: {
    SCRAPING_OPERATION: 30000,    // 30s para operación completa
    CONTENT_INJECTION: 5000,      // 5s para inyección de script
    MESSAGE_COMMUNICATION: 10000, // 10s para comunicación entre componentes
    SPA_WAIT: 5000,              // 5s para esperar contenido dinámico
    RETRY_DELAY: 150             // 150ms delay base para reintentos
  },
  
  // Límites de seguridad
  LIMITS: {
    MAX_TEXT_LENGTH: 2 * 1024 * 1024,  // 2MB de texto
    MAX_TABLES: 10,                    // Máximo 10 tablas
    MAX_TABLE_ROWS: 1000,             // Máximo 1000 filas por tabla
    MAX_COPY_BYTES: 150 * 1024,       // 150KB para copiado
    CHUNK_SIZE: 1000,                 // Procesar en chunks de 1000 nodos
    MAX_RETRIES: 3                     // Máximo 3 reintentos
  },
  
  // Selectores de respaldo para elementos críticos
  FALLBACK_SELECTORS: {
    TITLE: ['title', 'h1', '[data-title]', '.title', '.page-title'],
    MAIN_CONTENT: ['main', '[role="main"]', '.content', '.main-content', '#content'],
    TABLES: ['table', '.table', '[role="table"]']
  },
  
  // Patrones para detectar SPAs
  SPA_INDICATORS: {
    FRAMEWORKS: ['react', 'vue', 'angular', 'svelte'],
    ATTRIBUTES: ['data-reactroot', 'ng-app', 'v-app', 'svelte-app'],
    CLASSES: ['react-app', 'vue-app', 'angular-app']
  }
};

// Utilidades de timeout
export class TimeoutManager {
  static async withTimeout(promise, timeoutMs, operation = 'operation') {
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${operation} timeout after ${timeoutMs}ms`)), timeoutMs);
    });
    
    return Promise.race([promise, timeoutPromise]);
  }
  
  static createTimeoutPromise(timeoutMs, operation = 'operation') {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${operation} timeout after ${timeoutMs}ms`)), timeoutMs);
    });
  }
}

