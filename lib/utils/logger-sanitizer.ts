// File: /lib/utils/logger-sanitizer.ts
// ============================================================================

import { logger } from '@/lib/utils/logger';

// Sensitive fields that should be sanitized
const SENSITIVE_FIELDS = [
  'password',
  'token',
  'apiKey',
  'api_key',
  'secret',
  'authorization',
  'cookie',
  'session',
  'credit_card',
  'ssn',
];

// Fields that need partial masking
const PARTIAL_MASK_FIELDS: Record<string, (value: string) => string> = {
  email: (value: string) => {
    const [username, domain] = value.split('@');
    if (!domain) return '***';
    return `${username.substring(0, 2)}***@${domain}`;
  },
  userId: (value: string) => value.substring(0, 8) + '***',
  projectId: (value: string) => value.substring(0, 8) + '***',
  phone: (value: string) => {
    if (value.length < 4) return '***';
    return value.substring(0, 3) + '***' + value.substring(value.length - 2);
  },
};

/**
 * Sanitize sensitive data for logging
 * This is a wrapper around the logger that automatically sanitizes data
 */
export function sanitizeForLogging(data: any): any {
  if (!data) return data;
  
  const sanitize = (obj: any): any => {
    if (typeof obj !== 'object' || obj === null) return obj;
    
    if (Array.isArray(obj)) {
      return obj.map(sanitize);
    }
    
    const sanitized: any = {};
    
    for (const key in obj) {
      const lowerKey = key.toLowerCase();
      
      // Check if field is sensitive
      const isSensitive = SENSITIVE_FIELDS.some(field => 
        lowerKey.includes(field.toLowerCase())
      );
      
      if (isSensitive) {
        sanitized[key] = '***REDACTED***';
      } else {
        // Check for partial mask
        const partialMaskKey = Object.keys(PARTIAL_MASK_FIELDS).find(
          field => lowerKey.includes(field.toLowerCase())
        );
        
        if (partialMaskKey && typeof obj[key] === 'string') {
          sanitized[key] = PARTIAL_MASK_FIELDS[partialMaskKey](obj[key]);
        } else if (typeof obj[key] === 'object') {
          sanitized[key] = sanitize(obj[key]);
        } else {
          sanitized[key] = obj[key];
        }
      }
    }
    
    return sanitized;
  };
  
  return sanitize(data);
}

/**
 * Create a sanitizing logger
 */
export const sanitizedLogger = {
  debug: (message: string, context?: any) => 
    logger.debug(message, sanitizeForLogging(context)),
  info: (message: string, context?: any) => 
    logger.info(message, sanitizeForLogging(context)),
  warn: (message: string, context?: any) => 
    logger.warn(message, sanitizeForLogging(context)),
  error: (message: string, context?: any) => 
    logger.error(message, sanitizeForLogging(context)),
  child: (context: any) => 
    logger.child(sanitizeForLogging(context)),
};