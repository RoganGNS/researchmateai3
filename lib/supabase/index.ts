// File: /lib/supabase/index.ts
// Central export point for Supabase utilities

// Client exports (browser-safe)
export { default as supabase, type SupabaseBrowserClient } from './client';
export { 
  getBrowserSupabaseConfig,
  isDevelopment,
  isProduction,
  getEnvironment,
  APP_LIMITS,
  _resetBrowserConfigCache
} from './config-browser';

// Server exports (only import these in server-side code)
export { default as supabaseAdmin, type SupabaseAdminClient, getSupabaseAdmin } from './admin';
export { getServerSupabaseConfig, isServer, _resetServerConfigCache } from './config-server';

// Type exports
export type { Database } from '@/types/supabase';

// Error exports
export { ConfigurationError } from '@/lib/errors/configuration-error';