// File: /lib/middleware/withAuth.ts
// ============================================================================
// Authentication Middleware (Updated to use new API)
// ============================================================================

import type { NextApiResponse } from 'next';
import { createPagesServerClient } from '@supabase/auth-helpers-nextjs';
import { logger } from '@/lib/utils/logger';
import { sendError } from '@/lib/utils/apiResponse';
import type { AuthenticatedRequest, ExtendedApiHandler } from '@/types/api';
import { ApiErrorCode } from '@/types/api';
import type { Database } from '@/types/supabase';

interface AuthResult {
  success: boolean;
  user?: {
    id: string;
    email?: string;
  };
  token?: string;
  sessionId?: string;
}

/**
 * Authentication middleware
 */
export function withAuth(handler: ExtendedApiHandler): ExtendedApiHandler {
  return async (req: AuthenticatedRequest, res: NextApiResponse, signal?: AbortSignal) => {
    const authResult = await authenticate(req, res);
    
    if (!authResult.success || !authResult.user) {
      return sendError(res, {
        code: ApiErrorCode.UNAUTHORIZED,
        status: 401,
        message: 'Authentication required',
        requestId: req.requestId,
      });
    }
    
    req.user = authResult.user;
    return handler(req, res, signal);
  };
}

/**
 * Authenticate request using Supabase (Updated to use new API)
 */
async function authenticate(
  req: AuthenticatedRequest,
  res: NextApiResponse
): Promise<AuthResult> {
  try {
    // Use the new createPagesServerClient
    const supabase = createPagesServerClient<Database>({ req, res });
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error || !session?.user) {
      logger.warn('Authentication failed', { error });
      return { success: false };
    }
    
    return {
      success: true,
      user: {
        id: session.user.id,
        email: session.user.email,
      },
      token: session.access_token,
      sessionId: session.refresh_token,
    };
  } catch (error) {
    logger.error('Authentication error', { error });
    return { success: false };
  }
}