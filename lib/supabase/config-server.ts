// File: /lib/supabase/config-server.ts
// Server-side configuration for Supabase (includes service role key)

import { ConfigurationError } from '@/lib/errors/configuration-error';

interface ServerSupabaseConfig {
  url: string;
  serviceRoleKey: string;
}

// Cached after first successful validation
let cachedConfig: ServerSupabaseConfig | null = null;

/**
 * Validates and returns server-side Supabase configuration
 * @throws {ConfigurationError} If required environment variables are missing or invalid
 */
export function getServerSupabaseConfig(): ServerSupabaseConfig {
  // Security check: Prevent usage on client side
  if (typeof window !== 'undefined') {
    throw new Error(
      'SECURITY ERROR: Server configuration cannot be used in the browser. ' +
      'Use getBrowserSupabaseConfig() for client-side code.'
    );
  }

  // Return cached config if available
  if (cachedConfig) return cachedConfig;

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // Validate required variables
  if (!url) {
    throw new ConfigurationError(
      'Missing Supabase URL. Please set SUPABASE_URL in your environment variables.',
      'MISSING_URL'
    );
  }

  if (!serviceRoleKey) {
    throw new ConfigurationError(
      'Missing Supabase service role key. Please set SUPABASE_SERVICE_ROLE_KEY in your environment variables.',
      'MISSING_SERVICE_KEY'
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
  if (serviceRoleKey.length < 80) {
    throw new ConfigurationError(
      'Invalid Supabase service role key format. Key appears too short to be a valid JWT token.',
      'INVALID_SERVICE_KEY_FORMAT'
    );
  }

  // Cache the validated configuration
  cachedConfig = { url, serviceRoleKey };
  return cachedConfig;
}

/**
 * Reset the configuration cache (useful for testing)
 * @internal
 */
export function _resetServerConfigCache(): void {
  cachedConfig = null;
}

/**
 * Checks if code is running on the server side
 */
export function isServer(): boolean {
  return typeof window === 'undefined';
}

// Re-export utility functions from browser config
export { isDevelopment, isProduction, getEnvironment, APP_LIMITS } from './config-browser';