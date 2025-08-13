// File: /utils/sanitizer.ts
// ============================================================================
// Security Sanitization Utilities - Enterprise Edition
// ============================================================================

import DOMPurify from 'isomorphic-dompurify';

// Logger type definition
interface Logger {
  error: (message: string, ...args: any[]) => void;
  warn: (message: string, ...args: any[]) => void;
  info: (message: string, ...args: any[]) => void;
  debug: (message: string, ...args: any[]) => void;
}

// Create a simple logger
const logger: Logger = {
  error: (message: string, ...args: any[]) => console.error(`[ERROR] ${message}`, ...args),
  warn: (message: string, ...args: any[]) => console.warn(`[WARN] ${message}`, ...args),
  info: (message: string, ...args: any[]) => console.info(`[INFO] ${message}`, ...args),
  debug: (message: string, ...args: any[]) => console.debug(`[DEBUG] ${message}`, ...args),
};

/**
 * Sanitize HTML content to prevent XSS attacks
 */
function sanitizeHtml(dirty: string | null | undefined): string {
  if (!dirty) return '';
  
  try {
    // Configure DOMPurify for strict sanitization
    const clean = DOMPurify.sanitize(dirty, {
      ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'br', 'p'],
      ALLOWED_ATTR: ['href', 'target', 'rel'],
      ALLOW_DATA_ATTR: false,
      ALLOW_UNKNOWN_PROTOCOLS: false,
      SAFE_FOR_TEMPLATES: true,
      RETURN_TRUSTED_TYPE: false,
      FORCE_BODY: true,
      SANITIZE_DOM: true,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
    });
    
    return clean;
  } catch (error) {
    logger.error('Sanitization failed:', error as Error);
    return '';
  }
}

/**
 * Validate and sanitize URLs
 */
function sanitizeUrl(url: string | null | undefined): string {
  if (!url) return '';
  
  try {
    const parsed = new URL(url);
    
    // Only allow http(s) protocols
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      logger.warn('Invalid URL protocol:', parsed.protocol);
      return '';
    }
    
    // Prevent javascript: and data: URLs
    const lowerUrl = url.toLowerCase();
    if (lowerUrl.includes('javascript:') || lowerUrl.includes('data:')) {
      logger.warn('Dangerous URL detected:', url);
      return '';
    }
    
    return parsed.toString();
  } catch (error) {
    logger.warn('Invalid URL:', url as string);
    return '';
  }
}

/**
 * Check if value is a plain object
 */
function isPlainObject(value: any): boolean {
  if (!value || typeof value !== 'object') {
    return false;
  }
  
  // Check for null
  if (value === null) {
    return false;
  }
  
  // Check for built-in object types
  const proto = Object.getPrototypeOf(value);
  if (!proto) {
    return true;
  }
  
  // Objects created by the Object constructor
  return proto === Object.prototype || proto === null;
}

/**
 * Sanitize node content for canvas
 */
function sanitizeNodeContent<T extends Record<string, any>>(content: T): T {
  const sanitized = { ...content };
  
  // List of fields to sanitize
  const htmlFields = ['title', 'abstract', 'summary', 'description', 'text'];
  const urlFields = ['url', 'pdf_url', 'link', 'href'];
  
  for (const key in sanitized) {
    const value = sanitized[key];
    
    if (htmlFields.includes(key) && typeof value === 'string') {
      sanitized[key] = sanitizeHtml(value) as any;
    } else if (urlFields.includes(key) && typeof value === 'string') {
      sanitized[key] = sanitizeUrl(value) as any;
    } else if (Array.isArray(value)) {
      // Recursively sanitize arrays
      sanitized[key] = value.map((item: any) => 
        isPlainObject(item) ? sanitizeNodeContent(item) : item
      ) as any;
    } else if (isPlainObject(value)) {
      // Recursively sanitize nested plain objects
      sanitized[key] = sanitizeNodeContent(value) as any;
    }
  }
  
  return sanitized;
}

/**
 * Validate and sanitize search results
 */
function sanitizeSearchResult(result: any): any {
  return {
    ...result,
    title: sanitizeHtml(result.title),
    abstract: sanitizeHtml(result.abstract),
    doi: sanitizeUrl(result.doi),
    authors: result.authors?.map((author: any) => ({
      ...author,
      name: sanitizeHtml(author.name),
    })) || [],
    aiSummary: result.aiSummary ? {
      ...result.aiSummary,
      researchQuestion: sanitizeHtml(result.aiSummary.researchQuestion),
      methodology: sanitizeHtml(result.aiSummary.methodology),
      keyFindings: sanitizeHtml(result.aiSummary.keyFindings),
    } : null,
  };
}

// Export all functions
export { sanitizeHtml, sanitizeUrl, sanitizeNodeContent, sanitizeSearchResult };