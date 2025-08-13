// File: /lib/middleware/withCors.ts

import type { NextApiResponse } from 'next';
import type { AuthenticatedRequest, ExtendedApiHandler } from '@/types/api';

/**
 * CORS middleware
 */
export function withCors(handler: ExtendedApiHandler): ExtendedApiHandler {
  const corsMiddleware: ExtendedApiHandler = async (
    req: AuthenticatedRequest, 
    res: NextApiResponse, 
    signal?: AbortSignal
  ): Promise<void> => {
    // Use whitelist in production
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [];
    const origin = req.headers.origin || '';
    
    const allowedOrigin = process.env.NODE_ENV === 'development' 
      ? '*' 
      : (allowedOrigins.includes(origin) ? origin : allowedOrigins[0] || 'https://yourdomain.com');
    
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    
    if (req.method === 'OPTIONS') {
      res.status(204).end();  // <-- 改为 204
      return;
    }
    
    return handler(req, res, signal);
  };
  
  return corsMiddleware;
}