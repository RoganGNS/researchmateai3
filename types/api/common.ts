// File: /types/api/common.ts

/**
 * Common API response types
 */

/**
 * Standard error codes used across the API
 * These must cover all codes used by sendError utility
 */
export enum ApiErrorCode {
  // Authentication errors
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_TOKEN = 'INVALID_TOKEN',
  
  // Request errors
  METHOD_NOT_ALLOWED = 'METHOD_NOT_ALLOWED',
  
  // Rate limiting
  RATE_LIMITED = 'RATE_LIMITED',
  
  // Server errors
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
}

/**
 * Standard API error response format
 * Matches sendError utility: HTTP status set via res.status(), JSON body uses 'error' and 'code'
 */
export interface ApiErrorResponse {
  /** Error message for display */
  error: string;
  /** Error code for client-side handling - always provided */
  code: ApiErrorCode;
  /** 
   * Additional error details for debugging
   * Only included in non-production environments to prevent information leakage
   */
  details?: unknown;
  /** Request ID for tracing */
  requestId?: string;
}