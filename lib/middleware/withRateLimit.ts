//File: /lib/middleware/withRateLimit.ts
// ============================================================================
// Enterprise-Grade Rate Limiting Middleware
// ============================================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { LRUCache } from 'lru-cache';
import { logger } from '@/lib/utils/logger';
import type { AuthenticatedRequest, ExtendedApiHandler } from '@/types/api';

/**
 * Rate limit configuration interface
 */
interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  keyGenerator?: (req: AuthenticatedRequest) => string;
  handler?: (req: AuthenticatedRequest, res: NextApiResponse) => void;
  onLimitReached?: (req: AuthenticatedRequest, res: NextApiResponse) => void;
}

/**
 * Rate limit store entry
 */
interface RateLimitEntry {
  count: number;
  resetTime: number;
}

/**
 * User roles for rate limiting
 */
type UserRole = 'admin' | 'premium' | 'standard';

/**
 * Extended user interface with role
 */
interface UserWithRole {
  id: string;
  email?: string;
  role?: UserRole;
}

/**
 * Default rate limit configurations by user role
 */
const RATE_LIMIT_PRESETS: Record<UserRole | 'default', Partial<RateLimitConfig>> = {
  admin: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 1000,   // Very high limit for admins
  },
  premium: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 100,    // Higher limit for premium users
  },
  standard: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 30,     // Standard limit
  },
  default: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 20,     // Conservative default
  },
};

/**
 * Create LRU cache for rate limiting
 */
const rateLimitCache = new LRUCache<string, RateLimitEntry>({
  max: 10000, // Maximum number of keys to store
  ttl: 15 * 60 * 1000, // 15 minutes TTL
  updateAgeOnGet: false,
  updateAgeOnHas: false,
});

/**
 * Generate rate limit key for request
 */
function generateKey(req: AuthenticatedRequest, customGenerator?: (req: AuthenticatedRequest) => string): string {
  if (customGenerator) {
    return customGenerator(req);
  }

  // Use user ID if authenticated
  if (req.user?.id) {
    return `user:${req.user.id}`;
  }

  // Fallback to IP address
  const forwarded = req.headers['x-forwarded-for'];
  const ip = forwarded 
    ? (Array.isArray(forwarded) ? forwarded[0] : forwarded).split(',')[0].trim()
    : req.socket?.remoteAddress || 'unknown';

  return `ip:${ip}`;
}

/**
 * Get rate limit configuration based on user role
 */
function getRateLimitConfig(req: AuthenticatedRequest, config?: Partial<RateLimitConfig>): RateLimitConfig {
  // Type guard for user with role
  const userWithRole = req.user as UserWithRole | undefined;
  const userRole = userWithRole?.role;
  
  // Select preset based on user role
  let preset: Partial<RateLimitConfig>;
  if (userRole === 'admin') {
    preset = RATE_LIMIT_PRESETS.admin;
  } else if (userRole === 'premium') {
    preset = RATE_LIMIT_PRESETS.premium;
  } else if (userRole === 'standard') {
    preset = RATE_LIMIT_PRESETS.standard;
  } else {
    preset = RATE_LIMIT_PRESETS.default;
  }

  // Merge configurations
  return {
    windowMs: config?.windowMs ?? preset.windowMs ?? 60000,
    maxRequests: config?.maxRequests ?? preset.maxRequests ?? 20,
    skipSuccessfulRequests: config?.skipSuccessfulRequests ?? false,
    skipFailedRequests: config?.skipFailedRequests ?? false,
    keyGenerator: config?.keyGenerator,
    handler: config?.handler,
    onLimitReached: config?.onLimitReached,
  };
}

/**
 * Check if request should be rate limited
 */
function checkRateLimit(key: string, config: RateLimitConfig): {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetTime: number;
} {
  const now = Date.now();
  const entry = rateLimitCache.get(key);

  if (!entry || now > entry.resetTime) {
    // Create new entry
    const resetTime = now + config.windowMs;
    rateLimitCache.set(key, { count: 1, resetTime });
    
    return {
      allowed: true,
      limit: config.maxRequests,
      remaining: config.maxRequests - 1,
      resetTime,
    };
  }

  // Check if limit exceeded
  if (entry.count >= config.maxRequests) {
    return {
      allowed: false,
      limit: config.maxRequests,
      remaining: 0,
      resetTime: entry.resetTime,
    };
  }

  // Increment counter
  entry.count++;
  rateLimitCache.set(key, entry);

  return {
    allowed: true,
    limit: config.maxRequests,
    remaining: config.maxRequests - entry.count,
    resetTime: entry.resetTime,
  };
}

/**
 * Set rate limit headers on response
 */
function setRateLimitHeaders(res: NextApiResponse, info: {
  limit: number;
  remaining: number;
  resetTime: number;
}): void {
  res.setHeader('X-RateLimit-Limit', info.limit.toString());
  res.setHeader('X-RateLimit-Remaining', info.remaining.toString());
  res.setHeader('X-RateLimit-Reset', new Date(info.resetTime).toISOString());
  res.setHeader('Retry-After', Math.ceil((info.resetTime - Date.now()) / 1000).toString());
}

/**
 * Rate limiting middleware factory
 */
export function withRateLimit(
  handler: ExtendedApiHandler,
  config?: Partial<RateLimitConfig>
): ExtendedApiHandler {
  return async (req: AuthenticatedRequest, res: NextApiResponse, signal?: AbortSignal): Promise<void> => {
    // Get configuration for this request
    const rateLimitConfig = getRateLimitConfig(req, config);
    
    // Generate rate limit key
    const key = generateKey(req, rateLimitConfig.keyGenerator);
    
    // Check rate limit
    const rateLimitInfo = checkRateLimit(key, rateLimitConfig);
    
    // Set headers
    setRateLimitHeaders(res, rateLimitInfo);
    
    // If rate limit exceeded
    if (!rateLimitInfo.allowed) {
      logger.warn('Rate limit exceeded', {
        key,
        requestId: req.requestId,
        userId: req.user?.id,
        limit: rateLimitInfo.limit,
      });

      // Call custom limit reached handler if provided
      if (rateLimitConfig.onLimitReached) {
        rateLimitConfig.onLimitReached(req, res);
        return;
      }

      // Default rate limit response
      res.status(429).json({
        error: 'Too Many Requests',
        message: 'Rate limit exceeded. Please try again later.',
        retryAfter: Math.ceil((rateLimitInfo.resetTime - Date.now()) / 1000),
      });
      return;
    }

    // Track response status for conditional counting
    let responseStatus: number | undefined;
    
    if (rateLimitConfig.skipSuccessfulRequests || rateLimitConfig.skipFailedRequests) {
      // Override res.end to capture status
      const originalEnd = res.end.bind(res);
      
      // Create a wrapper function that handles all overload signatures
      const wrappedEnd = function (
        this: NextApiResponse,
        ...args: any[]
      ): NextApiResponse {
        responseStatus = res.statusCode;
        
        // Conditionally decrement counter
        if (
          (rateLimitConfig.skipSuccessfulRequests && responseStatus && responseStatus < 400) ||
          (rateLimitConfig.skipFailedRequests && responseStatus && responseStatus >= 400)
        ) {
          const entry = rateLimitCache.get(key);
          if (entry && entry.count > 0) {
            entry.count--;
            rateLimitCache.set(key, entry);
          }
        }
        
        // Apply the original end function with the correct context and arguments
        // TypeScript will handle the overload resolution internally
        return originalEnd.apply(this, args as any);
      };
      
      // Assign the wrapped function to res.end
      // This preserves all overload signatures while avoiding TypeScript errors
      res.end = wrappedEnd as any;
    }

    // Call the handler
    try {
      await handler(req, res, signal);
    } catch (error) {
      logger.error('Handler error in rate limit middleware', {
        error,
        key,
        requestId: req.requestId,
      });
      throw error;
    }
  };
}

/**
 * Create rate limiter with preset configuration
 */
export function createRateLimiter(
  preset: 'strict' | 'standard' | 'relaxed' | 'api' = 'standard'
): (handler: ExtendedApiHandler) => ExtendedApiHandler {
  const configs: Record<string, Partial<RateLimitConfig>> = {
    strict: { windowMs: 60000, maxRequests: 10 },
    standard: { windowMs: 60000, maxRequests: 30 },
    relaxed: { windowMs: 60000, maxRequests: 100 },
    api: { windowMs: 60000, maxRequests: 60, skipSuccessfulRequests: true },
  };

  return (handler: ExtendedApiHandler) => withRateLimit(handler, configs[preset]);
}

/**
 * Export preset configurations for reuse
 */
export { RATE_LIMIT_PRESETS };

/**
 * Clear rate limit cache (useful for testing)
 */
export function clearRateLimitCache(): void {
  rateLimitCache.clear();
}

/**
 * Get current rate limit status for a key
 */
export function getRateLimitStatus(req: AuthenticatedRequest): {
  key: string;
  count: number;
  resetTime: number;
} | null {
  const key = generateKey(req);
  const entry = rateLimitCache.get(key);
  
  if (!entry) return null;
  
  return {
    key,
    count: entry.count,
    resetTime: entry.resetTime,
  };
}