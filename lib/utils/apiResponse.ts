// File: /lib/utils/apiResponse.ts
import type { NextApiResponse } from 'next';
import { logger } from './logger';

/**
 * Standard error response format
 */
export interface ErrorResponse {
  error: string;
  code: string;
  status: number;
  message?: string;
  details?: unknown;
  requestId?: string;
}

/**
 * Standard success response format
 */
export interface SuccessResponse<T = any> {
  success: true;
  data?: T;
  message?: string;
  requestId?: string;
  [key: string]: any;
}

/**
 * Send standardized error response
 */
export function sendError(
  res: NextApiResponse,
  options: {
    code: string;
    status: number;
    message: string;
    details?: unknown;
    requestId?: string;
  }
): void {
  const { code, status, message, details, requestId } = options;
  
  // Log error
  logger.warn('API error response', {
    code,
    status,
    message,
    details,
    requestId,
  });
  
  // Build response object
  const response: ErrorResponse = {
    error: message,
    code,
    status,
  };
  
  // Add optional fields if they exist
  if (details !== undefined) {
    response.details = details;
  }
  
  if (requestId !== undefined) {
    response.requestId = requestId;
  }
  
  res.status(status).json(response);
}

/**
 * Send standardized success response with optional status code
 */
export function sendSuccess<T = any>(
  res: NextApiResponse,
  data: T & { requestId?: string },
  status: number = 200
): void {
  const { requestId, ...responseData } = data;
  
  // Build response object
  const response: SuccessResponse<typeof responseData> = {
    success: true,
    ...responseData,
  };
  
  // Add requestId if it exists
  if (requestId !== undefined) {
    response.requestId = requestId;
  }
  
  res.status(status).json(response);
}