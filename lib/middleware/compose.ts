// File: /lib/middleware/compose.ts
import type { NextApiResponse } from 'next';
import type { AuthenticatedRequest, ExtendedApiHandler } from '@/types/api';

/**
 * Compose multiple middleware functions into a single handler
 * @param middlewares Array of middleware functions
 * @returns Composed handler
 */
export function compose(
  ...middlewares: Array<(handler: ExtendedApiHandler) => ExtendedApiHandler>
): (handler: ExtendedApiHandler) => ExtendedApiHandler {
  return (handler: ExtendedApiHandler) => 
    middlewares.reduceRight((acc, middleware) => middleware(acc), handler);
}