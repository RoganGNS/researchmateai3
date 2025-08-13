// File: /types/api/auth.ts

import type { NextApiRequest, NextApiResponse } from 'next';
import type { ApiErrorResponse } from './common';

/**
 * Authentication-related types for API routes
 * Note: AbortSignal is a global type in TypeScript 4.5+
 */

/**
 * Authenticated user information
 */
export interface AuthenticatedUser {
  /** User's unique identifier */
  id: string;
  /** User's email address */
  email?: string;
}

/**
 * Request interface for API routes
 * Base interface that adds request tracking capabilities
 */
export interface ApiRequest extends NextApiRequest {
  /** Unique request ID for tracing - guaranteed after withRequestContext */
  requestId?: string;
}

/**
 * Extended request interface for authenticated API routes
 * Inherits all ApiRequest properties and guarantees authentication
 */
export interface AuthenticatedRequest extends ApiRequest {
  /** Override to make requestId required after middleware chain */
  requestId: string;
  /** Authenticated user information - guaranteed after withAuth */
  user: AuthenticatedUser;
}

/**
 * API handler type for unauthenticated routes
 * 
 * @param req - API request object with optional requestId
 * @param res - API response object  
 * @param signal - AbortSignal passed by withRequestContext middleware for request cancellation
 * @returns void or Promise<void>
 */
export type ApiHandler<TResponse = ApiErrorResponse> = (
  req: ApiRequest,
  res: NextApiResponse<TResponse>,
  signal?: AbortSignal
) => void | Promise<void>;

/**
 * API handler type for authenticated routes
 * This is the standard handler type used across authenticated endpoints
 * 
 * @param req - Authenticated request with guaranteed user and requestId
 * @param res - API response object
 * @param signal - AbortSignal passed by withRequestContext middleware for request cancellation
 * @returns void or Promise<void>
 */
export type AuthenticatedApiHandler<TResponse = ApiErrorResponse> = (
  req: AuthenticatedRequest,
  res: NextApiResponse<TResponse>,
  signal?: AbortSignal
) => void | Promise<void>;

/**
 * Extended API handler type - legacy alias for compatibility
 * Used by existing middleware that handle AuthenticatedRequest
 * 
 * @deprecated Use AuthenticatedApiHandler instead
 */
export type ExtendedApiHandler = AuthenticatedApiHandler;