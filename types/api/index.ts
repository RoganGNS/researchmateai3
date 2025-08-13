// File: /types/api/index.ts
// ============================================================================

/**
 * Central export point for commonly used API types
 * Only exports types that are used in multiple files
 */

// Authentication types - used by all middleware and handlers
export type {
  AuthenticatedUser,
  ApiRequest,
  AuthenticatedRequest,
  ApiHandler,
  AuthenticatedApiHandler,
  ExtendedApiHandler, // Legacy export for backward compatibility
} from './auth';

// Document types - only what's currently used
export type {
  ProcessedDocument,
  DocumentListItem,
  DocumentListResponse,
} from './documents';

// Common types - used across API
export type {
  ApiErrorResponse,
} from './common';

// Error codes enum - used everywhere
export { ApiErrorCode } from './common';