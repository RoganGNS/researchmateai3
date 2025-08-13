// File: /lib/utils/clipboard.ts
// ============================================================================
// Clipboard Utilities - Enterprise Edition with Security & Fallbacks
// ============================================================================

import { logger } from '@/lib/utils/logger';

/**
 * Result type for clipboard operations
 */
export interface ClipboardResult {
  success: boolean;
  error?: string;
  method?: 'modern' | 'legacy' | 'fallback';
}

/**
 * Security configuration for clipboard operations
 */
export interface ClipboardSecurityConfig {
  /** Maximum text length to copy (default: 100KB) */
  maxLength?: number;
  /** Allow copying in insecure contexts (default: false) */
  allowInsecureContext?: boolean;
  /** Sanitize content before copying (default: true) */
  sanitize?: boolean;
  /** Custom sanitizer function */
  sanitizer?: (text: string) => string;
}

/**
 * Default security configuration
 */
const DEFAULT_SECURITY_CONFIG: Required<ClipboardSecurityConfig> = {
  maxLength: 100 * 1024, // 100KB
  allowInsecureContext: false,
  sanitize: true,
  sanitizer: (text: string) => {
    // Remove zero-width characters and control characters
    return text
      .replace(/[\u200B-\u200D\uFEFF]/g, '') // Zero-width chars
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ''); // Control chars
  },
};

/**
 * Check if clipboard API is available and secure
 */
export function isClipboardAvailable(): boolean {
  // Check for secure context (HTTPS or localhost)
  const isSecureContext = window.isSecureContext || 
    window.location.protocol === 'https:' || 
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  // Check for clipboard API support
  const hasClipboardAPI = 'clipboard' in navigator && 
    typeof navigator.clipboard?.writeText === 'function';

  return isSecureContext && hasClipboardAPI;
}

/**
 * Modern clipboard copy using Clipboard API
 */
async function copyModern(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

/**
 * Legacy clipboard copy using execCommand
 */
function copyLegacy(text: string): boolean {
  const textarea = document.createElement('textarea');
  
  // Security: Set attributes to prevent XSS
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.cssText = `
    position: absolute;
    left: -9999px;
    top: -9999px;
    opacity: 0;
    pointer-events: none;
  `;
  
  document.body.appendChild(textarea);
  
  try {
    // iOS compatibility
    const range = document.createRange();
    range.selectNodeContents(textarea);
    const selection = window.getSelection();
    
    if (!selection) {
      document.body.removeChild(textarea);
      return false;
    }
    
    selection.removeAllRanges();
    selection.addRange(range);
    textarea.setSelectionRange(0, text.length);
    
    const success = document.execCommand('copy');
    selection.removeAllRanges();
    
    return success;
  } finally {
    // Always clean up
    document.body.removeChild(textarea);
  }
}

/**
 * Copy text to clipboard with multiple fallback methods
 * 
 * @param text - Text to copy
 * @param config - Security configuration
 * @returns Promise resolving to operation result
 * 
 * @example
 * ```ts
 * const result = await copyToClipboard('Hello, World!');
 * if (result.success) {
 *   console.log('Copied using:', result.method);
 * } else {
 *   console.error('Copy failed:', result.error);
 * }
 * ```
 */
export async function copyToClipboard(
  text: string,
  config?: ClipboardSecurityConfig
): Promise<ClipboardResult> {
  const securityConfig = { ...DEFAULT_SECURITY_CONFIG, ...config };
  
  try {
    // Security checks
    if (!text || typeof text !== 'string') {
      return {
        success: false,
        error: 'Invalid text: must be a non-empty string',
      };
    }
    
    if (text.length > securityConfig.maxLength) {
      return {
        success: false,
        error: `Text exceeds maximum length of ${securityConfig.maxLength} characters`,
      };
    }
    
    // Sanitize if enabled
    const finalText = securityConfig.sanitize 
      ? securityConfig.sanitizer(text)
      : text;
    
    // Check secure context
    if (!isClipboardAvailable()) {
      if (!securityConfig.allowInsecureContext) {
        logger.warn('Clipboard API not available in insecure context');
        
        // Try legacy method as fallback
        const legacySuccess = copyLegacy(finalText);
        return {
          success: legacySuccess,
          method: legacySuccess ? 'legacy' : undefined,
          error: legacySuccess ? undefined : 'Clipboard access denied in insecure context',
        };
      }
    }
    
    // Try modern Clipboard API first
    if (isClipboardAvailable()) {
      try {
        await copyModern(finalText);
        logger.debug('Text copied using modern Clipboard API');
        return {
          success: true,
          method: 'modern',
        };
      } catch (modernError) {
        logger.debug('Modern clipboard failed, trying legacy', { error: modernError });
      }
    }
    
    // Fallback to legacy method
    const legacySuccess = copyLegacy(finalText);
    
    if (legacySuccess) {
      logger.debug('Text copied using legacy method');
      return {
        success: true,
        method: 'legacy',
      };
    }
    
    // All methods failed
    return {
      success: false,
      error: 'All clipboard methods failed',
    };
    
  } catch (error) {
    logger.error('Clipboard operation failed', { error });
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Read text from clipboard
 * 
 * @param config - Security configuration
 * @returns Promise resolving to clipboard text or null
 */
export async function readFromClipboard(
  config?: ClipboardSecurityConfig
): Promise<string | null> {
  const securityConfig = { ...DEFAULT_SECURITY_CONFIG, ...config };
  
  try {
    if (!isClipboardAvailable()) {
      if (!securityConfig.allowInsecureContext) {
        logger.warn('Cannot read clipboard in insecure context');
        return null;
      }
    }
    
    const text = await navigator.clipboard.readText();
    
    // Apply sanitization if enabled
    if (securityConfig.sanitize && text) {
      return securityConfig.sanitizer(text);
    }
    
    return text;
  } catch (error) {
    logger.error('Failed to read from clipboard', { error });
    return null;
  }
}

/**
 * Copy formatted content (HTML) to clipboard
 * 
 * @param text - Plain text version
 * @param html - HTML formatted version
 * @returns Promise resolving to operation result
 */
export async function copyFormattedToClipboard(
  text: string,
  html: string
): Promise<ClipboardResult> {
  try {
    if (!isClipboardAvailable()) {
      // Fallback to plain text
      return copyToClipboard(text);
    }
    
    // Create ClipboardItem with multiple formats
    const clipboardItem = new ClipboardItem({
      'text/plain': new Blob([text], { type: 'text/plain' }),
      'text/html': new Blob([html], { type: 'text/html' }),
    });
    
    await navigator.clipboard.write([clipboardItem]);
    
    logger.debug('Formatted content copied to clipboard');
    return {
      success: true,
      method: 'modern',
    };
  } catch (error) {
    logger.warn('Failed to copy formatted content, falling back to plain text', { error });
    
    // Fallback to plain text
    return copyToClipboard(text);
  }
}

/**
 * Utility function to copy JSON data
 * 
 * @param data - Data to copy as JSON
 * @param pretty - Whether to format JSON (default: true)
 * @returns Promise resolving to operation result
 */
export async function copyJsonToClipboard(
  data: any,
  pretty: boolean = true
): Promise<ClipboardResult> {
  try {
    const json = pretty 
      ? JSON.stringify(data, null, 2)
      : JSON.stringify(data);
    
    return copyToClipboard(json);
  } catch (error) {
    logger.error('Failed to serialize JSON for clipboard', { error });
    return {
      success: false,
      error: 'Failed to serialize data to JSON',
    };
  }
}

// Export convenience instance
export const clipboard = {
  copy: copyToClipboard,
  read: readFromClipboard,
  copyFormatted: copyFormattedToClipboard,
  copyJson: copyJsonToClipboard,
  isAvailable: isClipboardAvailable,
};