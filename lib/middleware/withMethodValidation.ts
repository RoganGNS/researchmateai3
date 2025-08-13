// File: /lib/middleware/withMethodValidation.ts

import type { NextApiResponse } from 'next';
import { sendError } from '@/lib/utils/apiResponse';
import type { AuthenticatedRequest, ExtendedApiHandler } from '@/types/api';
import { ApiErrorCode } from '@/types/api';  // <-- 添加这行

/**
 * Method validation middleware factory
 */
export function withMethodValidation(
  allowedMethods: string | string[]
): (handler: ExtendedApiHandler) => ExtendedApiHandler {
  const methods = Array.isArray(allowedMethods) ? allowedMethods : [allowedMethods];
  
  return (handler: ExtendedApiHandler) => 
    async (req: AuthenticatedRequest, res: NextApiResponse, signal?: AbortSignal) => {
      if (!methods.includes(req.method || '')) {
        return sendError(res, {
          code: ApiErrorCode.METHOD_NOT_ALLOWED,  // <-- 改为使用枚举
          status: 405,
          message: 'Method not allowed',
          requestId: req.requestId,
        });
      }
      
      return handler(req, res, signal);
    };
}