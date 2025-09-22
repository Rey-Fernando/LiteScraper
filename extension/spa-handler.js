// Manejo inteligente de SPAs y contenido dinámico
import { CONFIG } from './config.js';
import { TimeoutManager } from './config.js';

export class SPAHandler {
  constructor() {
    this.observers = new Map();
    this.detectedFramework = null;
  }
  
  // Detectar si la página es una SPA
  detectSPA() {
    const indicators = CONFIG.SPA_INDICATORS;
    
    // Detectar por atributos
    for (const attr of indicators.ATTRIBUTES) {
      if (document.querySelector(`[${attr}]`)) {
        this.detectedFramework = attr.split('-')[0];
        return true;
      }
    }
    
    // Detectar por clases
    for (const className of indicators.CLASSES) {
      if (document.querySelector(`.${className}`)) {
        this.detectedFramework = className.split('-')[0];
        return true;
      }
    }
    
    // Detectar por scripts
    const scripts = Array.from(document.scripts);
    for (const script of scripts) {
      for (const framework of indicators.FRAMEWORKS) {
        if (script.src.includes(framework) || script.textContent.includes(framework)) {
          this.detectedFramework = framework;
          return true;
        }
      }
    }
    
    return false;
  }
  
  // Esperar a que aparezca contenido específico
  async waitForContent(selectors, timeout = CONFIG.TIMEOUTS.SPA_WAIT) {
    const selectorList = Array.isArray(selectors) ? selectors : [selectors];
    
    return TimeoutManager.withTimeout(
      new Promise((resolve, reject) => {
        // Verificar si ya existe
        for (const selector of selectorList) {
          const element = document.querySelector(selector);
          if (element && this.isElementVisible(element)) {
            resolve(element);
            return;
          }
        }
        
        // Configurar observer
        const observer = new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
              if (node.nodeType === Node.ELEMENT_NODE) {
                for (const selector of selectorList) {
                  const element = node.querySelector ? node.querySelector(selector) : 
                                 (node.matches && node.matches(selector) ? node : null);
                  
                  if (element && this.isElementVisible(element)) {
                    observer.disconnect();
                    resolve(element);
                    return;
                  }
                }
              }
            }
          }
        });
        
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'id', 'data-*']
        });
        
        // Cleanup en timeout
        setTimeout(() => {
          observer.disconnect();
          reject(new Error(`Timeout waiting for selectors: ${selectorList.join(', ')}`));
        }, timeout);
        
      }),
      timeout,
      'SPA content wait'
    );
  }
  
  // Verificar si un elemento es visible
  isElementVisible(element) {
    if (!element) return false;
    
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && 
           style.visibility !== 'hidden' && 
           style.opacity !== '0' &&
           element.offsetWidth > 0 && 
           element.offsetHeight > 0;
  }
  
  // Esperar a que se estabilice el contenido
  async waitForStableContent(timeout = CONFIG.TIMEOUTS.SPA_WAIT) {
    return TimeoutManager.withTimeout(
      new Promise((resolve) => {
        let lastChange = Date.now();
        let stabilityTimer;
        
        const observer = new MutationObserver(() => {
          lastChange = Date.now();
          clearTimeout(stabilityTimer);
          
          stabilityTimer = setTimeout(() => {
            observer.disconnect();
            resolve();
          }, 1000); // 1s de estabilidad
        });
        
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true
        });
        
        // Timeout de seguridad
        setTimeout(() => {
          observer.disconnect();
          resolve();
        }, timeout);
        
      }),
      timeout,
      'Content stability wait'
    );
  }
  
  // Obtener estrategia de extracción basada en el framework detectado
  getExtractionStrategy() {
    const strategies = {
      react: {
        waitSelectors: ['[data-reactroot]', '.react-app'],
        contentSelectors: ['main', '[role="main"]', '.content'],
        tableSelectors: ['table', '.table', '[role="table"]']
      },
      vue: {
        waitSelectors: ['[v-app]', '.vue-app'],
        contentSelectors: ['main', '.content', '#app'],
        tableSelectors: ['table', '.table']
      },
      angular: {
        waitSelectors: ['[ng-app]', '.angular-app'],
        contentSelectors: ['main', '.content', '[ng-view]'],
        tableSelectors: ['table', '.table']
      },
      default: {
        waitSelectors: ['main', '.content', 'body'],
        contentSelectors: ['main', '.content', 'body'],
        tableSelectors: ['table']
      }
    };
    
    return strategies[this.detectedFramework] || strategies.default;
  }
  
  // Limpiar observers
  cleanup() {
    for (const [key, observer] of this.observers) {
      observer.disconnect();
    }
    this.observers.clear();
  }
}

