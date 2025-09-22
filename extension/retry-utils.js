// Utilidades de reintentos con backoff exponencial
import { CONFIG } from './config.js';

export class RetryManager {
  static async retryWithBackoff(fn, maxRetries = CONFIG.LIMITS.MAX_RETRIES, baseDelay = CONFIG.TIMEOUTS.RETRY_DELAY) {
    let lastError;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        
        if (attempt === maxRetries - 1) {
          throw new Error(`Failed after ${maxRetries} attempts. Last error: ${error.message}`);
        }
        
        const delay = baseDelay * Math.pow(2, attempt);
        console.log(`Attempt ${attempt + 1} failed, retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    throw lastError;
  }
  
  static async retryWithCondition(fn, condition, maxRetries = CONFIG.LIMITS.MAX_RETRIES) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const result = await fn();
        if (condition(result)) {
          return result;
        }
        throw new Error('Condition not met');
      } catch (error) {
        if (attempt === maxRetries - 1) {
          throw error;
        }
        
        const delay = CONFIG.TIMEOUTS.RETRY_DELAY * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
}

// Wrapper para operaciones críticas
export function withRetry(fn, options = {}) {
  return async (...args) => {
    const { maxRetries = CONFIG.LIMITS.MAX_RETRIES, baseDelay = CONFIG.TIMEOUTS.RETRY_DELAY } = options;
    return RetryManager.retryWithBackoff(() => fn(...args), maxRetries, baseDelay);
  };
}

