// File: /lib/supabase/config-browser.ts
// Browser-safe configuration for Supabase (only uses NEXT_PUBLIC_ variables)

import { ConfigurationError } from '@/lib/errors/configuration-error';

interface BrowserSupabaseConfig {
  url: string;
  anonKey: string;
}

// Cached after first successful validation
let cachedConfig: BrowserSupabaseConfig | null = null;

/**
 * Validates and returns browser-safe Supabase configuration
 * @throws {ConfigurationError} If required environment variables are missing or invalid
 */
export function getBrowserSupabaseConfig(): BrowserSupabaseConfig {
  // Return cached config if available
  if (cachedConfig) return cachedConfig;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Validate required variables
  if (!url) {
    throw new ConfigurationError(
      'Missing Supabase URL. Please set NEXT_PUBLIC_SUPABASE_URL in your environment variables.',
      'MISSING_URL'
    );
  }

  if (!anonKey) {
    throw new ConfigurationError(
      'Missing Supabase anonymous key. Please set NEXT_PUBLIC_SUPABASE_ANON_KEY in your environment variables.',
      'MISSING_ANON_KEY'
    );
  }

  // Validate URL format
  try {
    const urlObj = new URL(url);
    // Only warn in development about non-supabase URLs (supports custom domains)
    if (process.env.NODE_ENV === 'development' && !urlObj.hostname.includes('supabase')) {
      console.warn('Warning: URL does not appear to be a Supabase URL. This may be a custom domain.');
    }
  } catch {
    throw new ConfigurationError(
      `Invalid Supabase URL format: ${url}. Please ensure it's a valid URL.`,
      'INVALID_URL_FORMAT'
    );
  }

  // Validate key format (JWT tokens are typically 100+ characters)
  if (anonKey.length < 80) {
    throw new ConfigurationError(
      'Invalid Supabase anonymous key format. Key appears too short to be a valid JWT token.',
      'INVALID_ANON_KEY_FORMAT'
    );
  }

  // Cache the validated configuration
  cachedConfig = { url, anonKey };
  return cachedConfig;
}

/**
 * Reset the configuration cache (useful for testing)
 * @internal
 */
export function _resetBrowserConfigCache(): void {
  cachedConfig = null;
}

/**
 * Checks if code is running in development mode
 */
export function isDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * Checks if code is running in production mode
 */
export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/**
 * Get the current environment name
 */
export function getEnvironment(): 'development' | 'production' | 'test' {
  if (process.env.NODE_ENV === 'test') return 'test';
  if (process.env.NODE_ENV === 'production') return 'production';
  return 'development';
}

// Export application constants (not Supabase connection settings)
// Frozen to guarantee runtime immutability
export const APP_LIMITS = Object.freeze({
  // Timeouts
  DEFAULT_TIMEOUT: 30000, // 30 seconds
  UPLOAD_TIMEOUT: 300000, // 5 minutes for file uploads
  
  // Retry settings
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000, // 1 second
  
  // Rate limiting
  REQUESTS_PER_SECOND: 10,
  
  // Storage buckets
  BUCKETS: Object.freeze({
    PDFS: 'pdfs',
    AVATARS: 'avatars',
    EXPORTS: 'exports'
  })
} as const);