//File: /lib/api/helpers.ts
// ============================================================================
// API Route Helpers - Security & Authentication
// ============================================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { logger } from '@/lib/utils/logger';

/**
 * CORS configuration
 */
const CORS_CONFIG = {
  allowedOrigins: [
    'http://localhost:3000',
    'http://localhost:3001',
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.ALLOWED_ORIGIN,
  ].filter(Boolean) as string[],
  allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-CSRF-Token'],
  credentials: true,
  maxAge: 86400, // 24 hours
};

/**
 * Set CORS headers on response
 */
export function setCorsHeaders(req: NextApiRequest, res: NextApiResponse<any>): void {
  const origin = req.headers.origin;
  
  // Check if origin is allowed
  if (origin && CORS_CONFIG.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  
  // Set other CORS headers
  res.setHeader('Access-Control-Allow-Methods', CORS_CONFIG.allowedMethods.join(', '));
  res.setHeader('Access-Control-Allow-Headers', CORS_CONFIG.allowedHeaders.join(', '));
  res.setHeader('Access-Control-Max-Age', CORS_CONFIG.maxAge.toString());
}

/**
 * Set security headers on response
 */
export function setSecurityHeaders(res: NextApiResponse<any>): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
}

/**
 * Generate or extract request ID
 */
export function getRequestId(req: NextApiRequest): string {
  const existingId = req.headers['x-request-id'];
  if (typeof existingId === 'string') {
    return existingId;
  }
  return nanoid();
}

/**
 * Authenticate request and get user
 */
export async function authenticateRequest(req: NextApiRequest, res: NextApiResponse<any>) {
  try {
    // Create authenticated Supabase client
    const supabase = createPagesServerClient({ req, res });
    
    // Get the session
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error) {
      logger.warn('Supabase auth error', { error });
      return { user: null, error };
    }
    
    if (!session) {
      return { user: null, error: new Error('No session found') };
    }
    
    // Verify the session is valid
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    
    if (userError || !user) {
      logger.warn('Failed to get user from session', { error: userError });
      return { user: null, error: userError || new Error('Invalid session') };
    }
    
    return { user, error: null };
  } catch (error) {
    logger.error('Authentication error', { error });
    return { user: null, error };
  }
}

/**
 * Context type for API handlers
 */
export interface ApiContext {
  requestId: string;
  user?: any;
}

/**
 * API handler type
 */
export type ApiHandler<T = any> = (
  req: NextApiRequest,
  res: NextApiResponse<T>,
  context: ApiContext
) => Promise<void> | void;

/**
 * API handler options
 */
export interface ApiHandlerOptions {
  requireAuth?: boolean;
  allowedMethods?: string[];
}

/**
 * API handler wrapper with security features
 */
export function withApiHandler<T = any>(
  handler: ApiHandler<T>,
  options: ApiHandlerOptions = {}
): (req: NextApiRequest, res: NextApiResponse<T>) => Promise<void> {
  const { requireAuth = true, allowedMethods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] } = options;
  
  return async (req: NextApiRequest, res: NextApiResponse<T>): Promise<void> => {
    // Generate request ID
    const requestId = getRequestId(req);
    res.setHeader('X-Request-ID', requestId);
    
    // Set security headers
    setSecurityHeaders(res);
    setCorsHeaders(req, res);
    
    // Handle preflight requests
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    
    // Check allowed methods
    if (!allowedMethods.includes(req.method || '')) {
      logger.warn('Method not allowed', { method: req.method, requestId });
      res.status(405).json({ error: 'Method not allowed' } as any);
      return;
    }
    
    // Create context
    const context: ApiContext = { requestId };
    
    // Authenticate if required
    if (requireAuth) {
      const { user, error } = await authenticateRequest(req, res);
      
      if (error || !user) {
        logger.warn('Authentication failed', { error, requestId });
        res.status(401).json({ error: 'Authentication required' } as any);
        return;
      }
      
      context.user = user;
    }
    
    // Log request
    logger.info('API request', {
      method: req.method,
      url: req.url,
      requestId,
      userId: context.user?.id,
    });
    
    try {
      // Call the actual handler
      await handler(req, res, context);
      
      // Log successful response
      logger.info('API response', {
        method: req.method,
        url: req.url,
        requestId,
        status: res.statusCode,
      });
    } catch (error) {
      // Log error
      logger.error('API handler error', {
        error,
        method: req.method,
        url: req.url,
        requestId,
      });
      
      // Send error response if not already sent
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error',
          requestId,
        } as any);
      }
    }
  };
}

/**
 * Validate request body with Zod schema
 */
export async function validateRequestBody<T>(
  req: NextApiRequest,
  schema: z.ZodSchema<T>
): Promise<{ data: T; error: null } | { data: null; error: z.ZodError }> {
  try {
    const data = await schema.parseAsync(req.body);
    return { data, error: null };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { data: null, error };
    }
    throw error;
  }
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message?: string;
}

/**
 * Simple in-memory rate limiter (for production, use Redis or similar)
 */
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

/**
 * Rate limiting middleware
 */
export function withRateLimit(config: RateLimitConfig) {
  const { windowMs = 60000, max = 100, message = 'Too many requests' } = config;
  
  return function rateLimit(req: NextApiRequest, res: NextApiResponse<any>, context: ApiContext): boolean {
    const key = `${context.user?.id || req.headers['x-forwarded-for'] || req.socket.remoteAddress}`;
    const now = Date.now();
    
    const record = rateLimitStore.get(key);
    
    if (!record || record.resetTime < now) {
      rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
      return true;
    }
    
    if (record.count >= max) {
      res.status(429).json({ error: message });
      return false;
    }
    
    record.count++;
    return true;
  };
}

/**
 * Clean up expired rate limit records periodically
 */
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (record.resetTime < now) {
      rateLimitStore.delete(key);
    }
  }
}, 60000); // Clean up every minute