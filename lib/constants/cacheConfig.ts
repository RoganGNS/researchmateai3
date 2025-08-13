// File: /lib/constants/cacheConfig.ts

/**
 * Cache configuration interface for type safety
 */
export interface CacheConfig {
  // Projects cache settings
  PROJECTS_STALE_TIME: number;
  PROJECTS_GC_TIME: number;
  
  // User/Auth cache settings
  USER_STALE_TIME: number;
  USER_GC_TIME: number;
  SESSION_STALE_TIME: number;
  SESSION_GC_TIME: number;
  
  // Node/Edge cache settings
  NODES_STALE_TIME: number;
  NODES_GC_TIME: number;
  
  // General settings
  MAX_RETRY_ATTEMPTS: number;
  RETRY_DELAY: number;
  
  // Large number for "infinite" cache (instead of Infinity)
  INFINITE_STALE_TIME: number;
  INFINITE_GC_TIME: number;
}

/**
 * Parse and validate environment variable as number
 */
function parseEnvNumber(key: string, defaultValue: number): number {
  const value = process.env[key];
  if (!value) return defaultValue;
  
  const parsed = parseInt(value, 10);
  if (isNaN(parsed) || parsed < 0) {
    console.warn(`Invalid value for ${key}: ${value}, using default: ${defaultValue}`);
    return defaultValue;
  }
  
  return parsed;
}

/**
 * Centralized cache configuration for React Query
 * All timing values are in milliseconds
 * Can be overridden via environment variables
 */
export const CACHE_CONFIG: CacheConfig = {
  // Projects cache settings
  PROJECTS_STALE_TIME: parseEnvNumber('CACHE_PROJECTS_STALE_TIME', 30_000), // 30 seconds
  PROJECTS_GC_TIME: parseEnvNumber('CACHE_PROJECTS_GC_TIME', 5 * 60_000), // 5 minutes
  
  // User/Auth cache settings
  USER_STALE_TIME: parseEnvNumber('CACHE_USER_STALE_TIME', 60_000), // 1 minute
  USER_GC_TIME: parseEnvNumber('CACHE_USER_GC_TIME', 10 * 60_000), // 10 minutes
  SESSION_STALE_TIME: parseEnvNumber('CACHE_SESSION_STALE_TIME', 5 * 60_000), // 5 minutes
  SESSION_GC_TIME: parseEnvNumber('CACHE_SESSION_GC_TIME', 30 * 60_000), // 30 minutes
  
  // Node/Edge cache settings (for project details)
  NODES_STALE_TIME: parseEnvNumber('CACHE_NODES_STALE_TIME', 10_000), // 10 seconds
  NODES_GC_TIME: parseEnvNumber('CACHE_NODES_GC_TIME', 2 * 60_000), // 2 minutes
  
  // General settings
  MAX_RETRY_ATTEMPTS: parseEnvNumber('CACHE_MAX_RETRY_ATTEMPTS', 3),
  RETRY_DELAY: parseEnvNumber('CACHE_RETRY_DELAY', 1000), // 1 second base delay
  
  // Large number instead of Infinity for JSON serialization compatibility
  INFINITE_STALE_TIME: 24 * 60 * 60_000 * 365, // 1 year
  INFINITE_GC_TIME: parseEnvNumber('CACHE_INFINITE_GC_TIME', 24 * 60 * 60_000), // 24 hours
} as const;

/**
 * Default query options that can be used across all queries
 */
export const DEFAULT_QUERY_OPTIONS = {
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchOnMount: true,
} as const;

/**
 * Helper function to determine if we should retry based on error
 * 
 * @param failureCount - Number of times the request has failed (starts from 0)
 * @param error - The error that occurred
 * @returns Whether to retry the request
 * 
 * @example
 * ```ts
 * useQuery({
 *   queryKey: ['data'],
 *   queryFn: fetchData,
 *   retry: shouldRetryQuery,
 * })
 * ```
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  // Don't retry beyond max attempts
  if (failureCount >= CACHE_CONFIG.MAX_RETRY_ATTEMPTS) {
    return false;
  }
  
  // Don't retry on client errors (4xx)
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: number }).status;
    if (status && status >= 400 && status < 500) {
      return false;
    }
  }
  
  // Retry for other errors
  return true;
}

/**
 * Calculate exponential backoff delay for retries
 * 
 * @param attemptIndex - Zero-based index of the retry attempt (0 = first retry)
 * @returns Delay in milliseconds, capped at 30 seconds
 * 
 * @example
 * ```ts
 * getRetryDelay(0) // 1000ms (1s)
 * getRetryDelay(1) // 2000ms (2s)
 * getRetryDelay(2) // 4000ms (4s)
 * getRetryDelay(10) // 30000ms (30s) - capped
 * ```
 */
export function getRetryDelay(attemptIndex: number): number {
  // Exponential backoff: 1s, 2s, 4s, 8s...
  const exponentialDelay = CACHE_CONFIG.RETRY_DELAY * Math.pow(2, attemptIndex);
  
  // Cap at 30 seconds
  return Math.min(exponentialDelay, 30_000);
}