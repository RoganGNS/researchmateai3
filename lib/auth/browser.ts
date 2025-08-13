// File: /lib/auth/browser.ts
// ============================================================================
// Browser-side Authentication Helpers (Fixed to use auth-helpers)
// ============================================================================

import { createPagesBrowserClient as createSupabaseBrowserClient } from '@supabase/auth-helpers-nextjs';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';

// Global singleton client
let browserClient: SupabaseClient<Database> | undefined;

/**
 * Create a Supabase client for browser-side use
 * Using the auth-helpers package for proper session management
 */
export function createPagesBrowserClient(): SupabaseClient<Database> {
  if (browserClient) {
    return browserClient;
  }
  
  // Use the auth-helpers createPagesBrowserClient
  browserClient = createSupabaseBrowserClient<Database>();
  
  return browserClient;
}

/**
 * Alias functions for compatibility
 */
export function createBrowserSupabaseClient(): SupabaseClient<Database> {
  return createPagesBrowserClient();
}

export function getBrowserClient(): SupabaseClient<Database> {
  return createPagesBrowserClient();
}

/**
 * Clear the client (useful for testing or logout)
 */
export function clearBrowserClient(): void {
  browserClient = undefined;
}