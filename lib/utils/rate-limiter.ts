//File: /lib/utils/rate-limiter.ts
// ============================================================================
// Enterprise-Grade Rate Limiter with Sliding Window Algorithm
// ============================================================================

import { LRUCache } from 'lru-cache';
import { createHash } from 'crypto';

/**
 * Rate limiter configuration options
 */
export interface RateLimiterOptions {
  /** Time window in milliseconds */
  windowMs: number;
  /** Maximum number of requests per window */
  maxRequests: number;
  /** Optional prefix for cache keys */
  keyPrefix?: string;
  /** Whether to use sliding window (true) or fixed window (false) algorithm */
  slidingWindow?: boolean;
  /** Custom key generator function */
  keyGenerator?: (req: any) => string;
  /** Skip rate limiting for certain conditions */
  skip?: (req: any) => boolean | Promise<boolean>;
  /** Handler for when rate limit is exceeded */
  onLimitReached?: (key: string, info: RateLimitInfo) => void | Promise<void>;
  /** Whether to count failed requests */
  skipFailedRequests?: boolean;
  /** Whether to count successful requests only */
  skipSuccessfulRequests?: boolean;
  /** Custom error message */
  message?: string | ((retryAfter: number) => string);
  /** HTTP status code when rate limit is exceeded */
  statusCode?: number;
  /** Additional headers to send when rate limited */
  headers?: Record<string, string>;
  /** Enable distributed rate limiting (requires Redis) */
  distributed?: boolean;
  /** Redis client for distributed rate limiting */
  redisClient?: any;
}

/**
 * Rate limit information
 */
export interface RateLimitInfo {
  /** Total number of requests in the current window */
  totalRequests: number;
  /** Remaining requests in the current window */
  remainingRequests: number;
  /** Time when the current window resets (ms) */
  resetTime: number;
  /** Time until the window resets (ms) */
  retryAfter: number;
  /** Whether the request is allowed */
  allowed: boolean;
}

/**
 * Request entry for sliding window tracking
 */
interface RequestEntry {
  timestamp: number;
  weight?: number;
}

/**
 * Window data structure
 */
interface WindowData {
  requests: RequestEntry[];
  firstRequestTime: number;
}

/**
 * Enterprise-grade rate limiter implementation
 */
export class RateLimiter {
  private readonly cache: LRUCache<string, WindowData>;
  private readonly options: Required<RateLimiterOptions>;
  private cleanupInterval?: NodeJS.Timeout;

  constructor(options: RateLimiterOptions) {
    this.options = {
      windowMs: options.windowMs,
      maxRequests: options.maxRequests,
      keyPrefix: options.keyPrefix || 'rate-limit',
      slidingWindow: options.slidingWindow ?? true,
      keyGenerator: options.keyGenerator || this.defaultKeyGenerator,
      skip: options.skip || (() => false),
      onLimitReached: options.onLimitReached || (() => {}),
      skipFailedRequests: options.skipFailedRequests ?? false,
      skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
      message: options.message || ((retryAfter) => 
        `Rate limit exceeded. Please retry after ${retryAfter} seconds.`
      ),
      statusCode: options.statusCode || 429,
      headers: options.headers || {},
      distributed: options.distributed ?? false,
      redisClient: options.redisClient || null,
    };

    // Initialize LRU cache with automatic cleanup
    this.cache = new LRUCache<string, WindowData>({
      max: 100000, // Maximum number of entries
      ttl: this.options.windowMs * 2, // Keep entries for 2x window time
      updateAgeOnGet: false,
      updateAgeOnHas: false,
    });

    // Start cleanup interval
    if (typeof window === 'undefined') {
      this.startCleanupInterval();
    }
  }

  /**
   * Check if a request is allowed under the rate limit
   */
  async checkLimit(
    identifier: string, 
    options?: { 
      weight?: number; 
      req?: any; 
      isSuccessful?: boolean;
    }
  ): Promise<RateLimitInfo> {
    const weight = options?.weight || 1;
    const req = options?.req;
    const isSuccessful = options?.isSuccessful ?? true;

    // Check skip conditions
    if (req && await this.options.skip(req)) {
      return this.createAllowedResponse(identifier);
    }

    // Skip counting based on request status
    if (this.options.skipFailedRequests && !isSuccessful) {
      return this.createAllowedResponse(identifier);
    }
    if (this.options.skipSuccessfulRequests && isSuccessful) {
      return this.createAllowedResponse(identifier);
    }

    // Generate cache key
    const key = this.generateCacheKey(identifier);

    // Use distributed rate limiting if enabled
    if (this.options.distributed && this.options.redisClient) {
      return this.checkDistributedLimit(key, weight);
    }

    // Local rate limiting
    return this.checkLocalLimit(key, weight);
  }

  /**
   * Check rate limit using local cache
   */
  private async checkLocalLimit(key: string, weight: number): Promise<RateLimitInfo> {
    const now = Date.now();
    const windowStart = now - this.options.windowMs;

    // Get or create window data
    let windowData = this.cache.get(key);
    if (!windowData) {
      windowData = {
        requests: [],
        firstRequestTime: now,
      };
    }

    // Clean old requests (sliding window)
    if (this.options.slidingWindow) {
      windowData.requests = windowData.requests.filter(
        req => req.timestamp > windowStart
      );
    } else {
      // Fixed window - check if window has expired
      if (windowData.firstRequestTime <= windowStart) {
        windowData = {
          requests: [],
          firstRequestTime: now,
        };
      }
    }

    // Calculate total weight
    const totalWeight = windowData.requests.reduce(
      (sum, req) => sum + (req.weight || 1), 
      0
    );

    // Check if limit would be exceeded
    if (totalWeight + weight > this.options.maxRequests) {
      const resetTime = this.options.slidingWindow
        ? Math.min(...windowData.requests.map(r => r.timestamp)) + this.options.windowMs
        : windowData.firstRequestTime + this.options.windowMs;

      const retryAfter = Math.ceil((resetTime - now) / 1000);
      
      const info: RateLimitInfo = {
        totalRequests: totalWeight,
        remainingRequests: 0,
        resetTime,
        retryAfter,
        allowed: false,
      };

      // Call limit reached handler
      await this.options.onLimitReached(key, info);

      return info;
    }

    // Add new request
    windowData.requests.push({
      timestamp: now,
      weight,
    });

    // Update cache
    this.cache.set(key, windowData);

    // Calculate remaining requests
    const newTotal = totalWeight + weight;
    const remaining = Math.max(0, this.options.maxRequests - newTotal);

    const resetTime = this.options.slidingWindow
      ? now + this.options.windowMs
      : windowData.firstRequestTime + this.options.windowMs;

    return {
      totalRequests: newTotal,
      remainingRequests: remaining,
      resetTime,
      retryAfter: 0,
      allowed: true,
    };
  }

  /**
   * Check rate limit using distributed cache (Redis)
   */
  private async checkDistributedLimit(key: string, weight: number): Promise<RateLimitInfo> {
    // This is a placeholder for Redis-based implementation
    // In production, implement with Redis Lua scripts for atomic operations
    throw new Error('Distributed rate limiting requires Redis implementation');
  }

  /**
   * Get current rate limit status without incrementing
   */
  async getStatus(identifier: string): Promise<RateLimitInfo> {
    const key = this.generateCacheKey(identifier);
    const now = Date.now();
    const windowStart = now - this.options.windowMs;

    const windowData = this.cache.get(key);
    if (!windowData) {
      return {
        totalRequests: 0,
        remainingRequests: this.options.maxRequests,
        resetTime: now + this.options.windowMs,
        retryAfter: 0,
        allowed: true,
      };
    }

    // Clean old requests
    const validRequests = this.options.slidingWindow
      ? windowData.requests.filter(req => req.timestamp > windowStart)
      : windowData.requests;

    const totalWeight = validRequests.reduce(
      (sum, req) => sum + (req.weight || 1), 
      0
    );

    const resetTime = this.options.slidingWindow
      ? Math.min(...validRequests.map(r => r.timestamp)) + this.options.windowMs
      : windowData.firstRequestTime + this.options.windowMs;

    return {
      totalRequests: totalWeight,
      remainingRequests: Math.max(0, this.options.maxRequests - totalWeight),
      resetTime,
      retryAfter: 0,
      allowed: totalWeight < this.options.maxRequests,
    };
  }

  /**
   * Reset rate limit for a specific identifier
   */
  async reset(identifier: string): Promise<void> {
    const key = this.generateCacheKey(identifier);
    this.cache.delete(key);
    
    if (this.options.distributed && this.options.redisClient) {
      await this.options.redisClient.del(key);
    }
  }

  /**
   * Reset all rate limits
   */
  async resetAll(): Promise<void> {
    this.cache.clear();
    
    if (this.options.distributed && this.options.redisClient) {
      const pattern = `${this.options.keyPrefix}:*`;
      const keys = await this.options.redisClient.keys(pattern);
      if (keys.length > 0) {
        await this.options.redisClient.del(...keys);
      }
    }
  }

  /**
   * Generate cache key
   */
  private generateCacheKey(identifier: string): string {
    // Hash long identifiers to prevent key length issues
    const hashedId = identifier.length > 100
      ? createHash('sha256').update(identifier).digest('hex')
      : identifier;
    
    return `${this.options.keyPrefix}:${hashedId}`;
  }

  /**
   * Default key generator
   */
  private defaultKeyGenerator(req: any): string {
    // Use IP address as default identifier
    return req.ip || 
           req.connection?.remoteAddress || 
           req.headers?.['x-forwarded-for']?.split(',')[0] || 
           'anonymous';
  }

  /**
   * Create allowed response
   */
  private createAllowedResponse(identifier: string): RateLimitInfo {
    return {
      totalRequests: 0,
      remainingRequests: this.options.maxRequests,
      resetTime: Date.now() + this.options.windowMs,
      retryAfter: 0,
      allowed: true,
    };
  }

  /**
   * Start cleanup interval
   */
  private startCleanupInterval(): void {
    // Clean up every minute
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000);

    // Ensure cleanup on process exit
    process.on('exit', () => this.destroy());
    process.on('SIGINT', () => this.destroy());
    process.on('SIGTERM', () => this.destroy());
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    // LRUCache handles TTL automatically, but we can force cleanup
    this.cache.purgeStale();
  }

  /**
   * Destroy the rate limiter
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = undefined;
    }
    this.cache.clear();
  }

  /**
   * Get rate limit headers
   */
  getRateLimitHeaders(info: RateLimitInfo): Record<string, string> {
    return {
      'X-RateLimit-Limit': String(this.options.maxRequests),
      'X-RateLimit-Remaining': String(info.remainingRequests),
      'X-RateLimit-Reset': String(Math.ceil(info.resetTime / 1000)),
      'Retry-After': String(info.retryAfter),
      ...this.options.headers,
    };
  }
}

/**
 * Factory function to create rate limiter with common presets
 */
export function createRateLimiter(preset: 'strict' | 'standard' | 'relaxed', overrides?: Partial<RateLimiterOptions>): RateLimiter {
  const presets: Record<string, RateLimiterOptions> = {
    strict: {
      windowMs: 60 * 1000, // 1 minute
      maxRequests: 10,
      slidingWindow: true,
    },
    standard: {
      windowMs: 60 * 60 * 1000, // 1 hour
      maxRequests: 100,
      slidingWindow: true,
    },
    relaxed: {
      windowMs: 60 * 60 * 1000, // 1 hour
      maxRequests: 1000,
      slidingWindow: false,
    },
  };

  return new RateLimiter({
    ...presets[preset],
    ...overrides,
  });
}