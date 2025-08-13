// File: /lib/middleware/withRequestContext.ts

import type { NextApiRequest, NextApiResponse } from 'next';
import crypto from 'crypto';
import { logger } from '@/lib/utils/logger';
import { sendError } from '@/lib/utils/apiResponse';
import type { AuthenticatedRequest, ExtendedApiHandler } from '@/types/api';
import { ApiErrorCode } from '@/types/api';  // <-- 添加这行

/**
 * Request context middleware - adds request ID and signal
 */
export function withRequestContext(handler: ExtendedApiHandler): ExtendedApiHandler {
  return async (req: AuthenticatedRequest, res: NextApiResponse) => {
    // Add request ID
    req.requestId = crypto.randomUUID();
    res.setHeader('X-Request-ID', req.requestId);
    
    // Create AbortSignal for request cancellation
    const controller = new AbortController();
    const signal = controller.signal;
    
    // Handle client disconnect
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    
    try {
      await handler(req, res, signal);
    } catch (error) {
      logger.error('Unhandled API error', {
        requestId: req.requestId,
        error,
      });
      
      if (!res.headersSent) {
        sendError(res, {
          code: ApiErrorCode.INTERNAL_ERROR,  // <-- 改为使用枚举
          status: 500,
          message: 'Internal server error',
          requestId: req.requestId,
        });
      }
    }
  };
}