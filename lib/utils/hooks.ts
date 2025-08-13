// File: /lib/utils/hooks.ts

import type { ApiError, HookStatus } from '@/types/hooks';

/**
 * Helper to create ApiError from unknown error
 * Preserves original error in details.raw
 * Stack traces are only included in development
 */
export function createApiError(error: unknown, requestId?: string): ApiError {
  const isDevelopment = process.env.NODE_ENV === 'development';
  
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      status: (error as any).status,
      code: (error as any).code,
      details: {
        raw: error,
        requestId,
        // Only include stack in development
        ...(isDevelopment && { stack: error.stack }),
        ...(error as any).details,
      },
    };
  }
  
  // Handle non-Error objects
  if (error && typeof error === 'object') {
    const err = error as any;
    return {
      name: err.name || 'ApiError',
      message: err.message || String(error),
      status: err.status,
      code: err.code,
      details: {
        raw: error,
        requestId,
        ...(isDevelopment && err.stack && { stack: err.stack }),
        ...err.details,
      },
    };
  }
  
  // Handle primitives
  return {
    name: 'UnknownError',
    message: String(error),
    details: {
      raw: error,
      requestId,
    },
  };
}

/**
 * Determine hook status based on SWR state
 */
export function getHookStatus(
  data: unknown,
  error: unknown,
  isValidating: boolean
): HookStatus {
  if (error) return 'error';
  if (!data && isValidating) return 'loading';
  if (data) return 'success';
  return 'idle';
}