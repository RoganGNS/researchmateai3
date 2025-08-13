// File: /lib/server/request.ts

/**
 * Server-side request utilities
 * These functions should only be imported in API routes, not in client code
 */

import crypto from 'crypto';

/**
 * Generate a unique request ID using crypto.randomUUID
 * This is cryptographically secure and suitable for distributed systems
 */
export function generateRequestId(): string {
  return crypto.randomUUID();
}

/**
 * Generate a shorter request ID for logs
 * Format: timestamp-random (e.g., "kq3x2-a7b9c")
 */
export function generateShortRequestId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 7);
  return `${timestamp}-${random}`;
}

/**
 * Extract request ID from headers or generate new one
 * Checks common header variations: x-request-id, X-Request-Id, X-Request-ID
 */
export function getRequestId(headers: Record<string, string | string[] | undefined>): string {
  // Normalize header lookup
  const headerNames = ['x-request-id', 'X-Request-Id', 'X-Request-ID'];
  
  for (const headerName of headerNames) {
    const value = headers[headerName];
    if (value) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  
  // Check if headers object has case-insensitive lookup
  const lowerHeaders = Object.keys(headers).reduce((acc, key) => {
    acc[key.toLowerCase()] = headers[key];
    return acc;
  }, {} as Record<string, string | string[] | undefined>);
  
  const requestId = lowerHeaders['x-request-id'];
  if (requestId) {
    return Array.isArray(requestId) ? requestId[0] : requestId;
  }
  
  return generateRequestId();
}

/**
 * Parse bearer token from Authorization header
 * Returns null if header is missing or malformed
 */
export function parseBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) {
    return null;
  }
  
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return null;
  }
  
  return parts[1];
}

/**
 * Get client IP address from request headers
 * Checks various proxy headers in order of reliability
 */
export function getClientIp(headers: Record<string, string | string[] | undefined>): string | null {
  // Check common proxy headers in order of preference
  const proxyHeaders = [
    'x-real-ip',
    'x-forwarded-for',
    'x-client-ip',
    'x-cluster-client-ip',
    'cf-connecting-ip', // Cloudflare
    'fastly-client-ip', // Fastly
    'true-client-ip', // Akamai
    'x-forwarded',
    'forwarded-for',
    'forwarded',
  ];
  
  for (const header of proxyHeaders) {
    const value = headers[header];
    if (value) {
      // Handle array of headers
      const ip = Array.isArray(value) ? value[0] : value;
      // Extract first IP if comma-separated list
      const firstIp = ip.split(',')[0].trim();
      // Basic IP validation (v4 or v6)
      if (firstIp && /^[\d.]+$|^[a-fA-F0-9:]+$/.test(firstIp)) {
        return firstIp;
      }
    }
  }
  
  return null;
}

/**
 * Get user agent from request headers
 */
export function getUserAgent(headers: Record<string, string | string[] | undefined>): string | null {
  const userAgent = headers['user-agent'] || headers['User-Agent'];
  
  if (!userAgent) {
    return null;
  }
  
  return Array.isArray(userAgent) ? userAgent[0] : userAgent;
}

/**
 * Create request context for logging
 */
export interface RequestContext {
  requestId: string;
  method?: string;
  url?: string;
  ip?: string | null;
  userAgent?: string | null;
  userId?: string;
}

/**
 * Extract request context from NextApiRequest-like object
 * 
 * @example
 * ```ts
 * const context = extractRequestContext(req);
 * logger.info('Processing request', context);
 * ```
 */
export function extractRequestContext(req: {
  headers: Record<string, string | string[] | undefined>;
  method?: string;
  url?: string;
  user?: { id: string };
}): RequestContext {
  return {
    requestId: getRequestId(req.headers),
    method: req.method,
    url: req.url,
    ip: getClientIp(req.headers),
    userAgent: getUserAgent(req.headers),
    userId: req.user?.id,
  };
}

/**
 * Create AbortSignal from request for graceful shutdown
 * 
 * @example
 * ```ts
 * const signal = createRequestSignal(req);
 * // Pass signal to async operations
 * await fetch(url, { signal });
 * ```
 */
export function createRequestSignal(req: { 
  socket?: { destroyed?: boolean };
  on?: (event: string, handler: () => void) => void;
}): AbortSignal {
  const controller = new AbortController();
  
  // Listen for client disconnect
  if (req.on) {
    req.on('close', () => {
      if (!req.socket?.destroyed) {
        controller.abort();
      }
    });
  }
  
  return controller.signal;
}