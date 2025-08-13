// File: /lib/auth/server.ts
// ============================================================================
// Server-side Authentication Helpers
// ============================================================================

import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import type { NextApiRequest, NextApiResponse } from 'next';
import type { GetServerSidePropsContext } from 'next';
import type { Database } from '@/types/supabase';

/**
 * Create a server-side Supabase client for API routes
 * Using the new createPagesServerClient function
 */
export function createServerSupabaseClient(
  context: { req: NextApiRequest; res: NextApiResponse } | GetServerSidePropsContext
) {
  return createPagesServerClient<Database>(context);
}

/**
 * Alias for backward compatibility
 */
export function createServerClient(
  req: NextApiRequest,
  res: NextApiResponse
) {
  return createPagesServerClient<Database>({ req, res });
}