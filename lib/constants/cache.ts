// File: /lib/constants/cache.ts

/**
 * Cache control header presets for API responses
 */

/**
 * No cache - always fetch fresh data
 */
export const NO_CACHE = 'no-cache, no-store, must-revalidate';

/**
 * Private cache for authenticated endpoints - 30 seconds
 */
export const PRIVATE_CACHE_30S = 'private, max-age=30';

/**
 * Private cache for authenticated endpoints - 5 minutes
 */
export const PRIVATE_CACHE_5M = 'private, max-age=300';

/**
 * Private cache for authenticated endpoints - 1 hour
 */
export const PRIVATE_CACHE_1H = 'private, max-age=3600';

/**
 * Public cache for non-authenticated endpoints - 1 minute
 */
export const PUBLIC_CACHE_1M = 'public, max-age=60, s-maxage=60';

/**
 * Public cache for non-authenticated endpoints - 5 minutes
 */
export const PUBLIC_CACHE_5M = 'public, max-age=300, s-maxage=300';

/**
 * Public cache for non-authenticated endpoints - 1 hour
 */
export const PUBLIC_CACHE_1H = 'public, max-age=3600, s-maxage=3600';

/**
 * Cache configuration interface
 */
export interface CacheConfig {
  /** Cache control header value */
  cacheControl: string;
  /** Whether to add ETag support (handler must generate actual ETag) */
  etag?: boolean;
  /** Whether to add Last-Modified support (handler must set actual date) */
  lastModified?: boolean;
  /** Custom Vary header values */
  vary?: string[];
}

/**
 * API endpoint cache presets
 */
export const CACHE_PRESETS: Record<string, CacheConfig> = {
  // Documents endpoints
  DOCUMENTS_LIST: {
    cacheControl: PRIVATE_CACHE_30S,
    vary: ['Authorization', 'Accept'],
  },
  DOCUMENTS_DETAIL: {
    cacheControl: PRIVATE_CACHE_5M,
    etag: true,
    vary: ['Authorization', 'Accept'],
  },
  
  // Projects endpoints
  PROJECTS_LIST: {
    cacheControl: PRIVATE_CACHE_30S,
    vary: ['Authorization', 'Accept'],
  },
  PROJECTS_DETAIL: {
    cacheControl: PRIVATE_CACHE_5M,
    etag: true,
    vary: ['Authorization', 'Accept'],
  },
  
  // Public endpoints
  HEALTH_CHECK: {
    cacheControl: NO_CACHE,
    // No vary needed for health check
  },
  PUBLIC_STATS: {
    cacheControl: PUBLIC_CACHE_5M,
    // No vary needed for public stats
  },
} as const;

/**
 * Apply cache headers to response
 * 
 * IMPORTANT: When etag is true, the handler MUST set a proper ETag value
 * based on actual content. This function only indicates that ETag should be used.
 * 
 * @example
 * ```ts
 * applyCacheHeaders(res, CACHE_PRESETS.DOCUMENTS_LIST);
 * // If config.etag is true, handler must then set:
 * // res.setHeader('ETag', `W/"${generateContentHash(data)}"`);
 * ```
 */
export function applyCacheHeaders(
  res: { setHeader: (name: string, value: string) => void },
  config: CacheConfig
): void {
  // Always set Cache-Control
  res.setHeader('Cache-Control', config.cacheControl);
  
  // Set Vary header - default to Accept for all responses
  const defaultVary = ['Accept'];
  const varyHeaders = config.vary && config.vary.length > 0 
    ? config.vary 
    : defaultVary;
  res.setHeader('Vary', varyHeaders.join(', '));
  
  // Note: ETag and Last-Modified must be set by the handler based on actual content
}