// File: /lib/supabase/client.ts
// Type-safe Supabase client for frontend use

import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { getBrowserSupabaseConfig } from './config-browser';
import { ConfigurationError } from '@/lib/errors/configuration-error';

// Get validated configuration
let config: ReturnType<typeof getBrowserSupabaseConfig>;

try {
  config = getBrowserSupabaseConfig();
} catch (error) {
  if (error instanceof ConfigurationError) {
    // In development, log the error but don't crash the app
    if (process.env.NODE_ENV === 'development') {
      console.error(`Supabase configuration error: ${error.message}`);
      // Create a dummy client that will fail on use
      config = { url: 'https://dummy.supabase.co', anonKey: 'dummy-key' };
    } else {
      // In production, throw the error
      throw error;
    }
  } else {
    throw error;
  }
}

// Create the typed Supabase client
export const supabase = createClient<Database>(config.url, config.anonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    flowType: 'pkce' // More secure than implicit flow
  },
  global: {
    headers: {
      'x-application-name': 'researchmateai'
    }
  },
  db: {
    schema: 'public'
  }
});

// Export default for backward compatibility
export default supabase;

// Type exports for convenience
export type SupabaseBrowserClient = typeof supabase;