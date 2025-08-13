//File: /lib/constants/swrConfig.ts
// ============================================================================

import type { SWRConfiguration } from 'swr';
import type { DocumentListResponse, DocumentListItem } from '@/types/api/documents';
import type { ApiError } from '@/types/hooks';

/**
 * Error retry intervals for different scenarios
 */
export const ERROR_RETRY_INTERVALS = {
  FAST: 3000,    // 3 seconds for critical data
  DEFAULT: 5000, // 5 seconds for normal requests
  SLOW: 8000,    // 8 seconds for non-critical lists
  OFFLINE: 15000 // 15 seconds when offline
} as const;

/**
 * Refresh intervals for different data types
 */
export const REFRESH_INTERVALS = {
  REALTIME: 5000,    // 5 seconds
  FREQUENT: 30000,   // 30 seconds
  MODERATE: 60000,   // 1 minute
  INFREQUENT: 300000 // 5 minutes
} as const;

/**
 * Type-safe fallback data factory functions
 * Ensures proper type inference while maintaining immutability
 */
const createEmptyDocumentList = (): DocumentListResponse => ({
  documents: [] as DocumentListItem[]
});

const createEmptyPagination = <T>() => ({
  items: [] as T[],
  total: 0,
  page: 1,
  pageSize: 20
});

/**
 * Common fallback data patterns
 * Using factory functions to ensure proper type safety and prevent mutation
 */
export const FALLBACK_DATA = {
  /** Empty document list matching DocumentListResponse interface */
  EMPTY_DOCUMENT_LIST: createEmptyDocumentList(),
  
  /** 
   * Generic empty paginated response
   * Reserved for future pagination implementation
   */
  EMPTY_PAGINATION: createEmptyPagination<unknown>(),
} as const;

/**
 * Base SWR configuration properties without type-specific callbacks
 * This ensures type compatibility when extending for specific data types
 */
const SWR_BASE_CONFIG = {
  // Disable automatic revalidation on window focus
  revalidateOnFocus: false,
  
  // Enable revalidation when reconnecting to network
  revalidateOnReconnect: true,
  
  // Dedupe requests within 5 seconds
  dedupingInterval: 5000,
  
  // Retry failed requests configuration
  errorRetryCount: 3,
  errorRetryInterval: ERROR_RETRY_INTERVALS.DEFAULT,
  
  // Keep previous data while revalidating
  keepPreviousData: true,
} as const;

/**
 * Default SWR configuration for all hooks
 * Base configuration that other configs extend
 * Uses unknown instead of any for better type safety
 */
export const SWR_DEFAULT_CONFIG: SWRConfiguration<unknown, ApiError> = {
  ...SWR_BASE_CONFIG,
} as const;

/**
 * Document list specific SWR configuration
 * 
 * Overrides from default:
 * - errorRetryInterval: 8s (slower) vs 5s default
 * 
 * Additions:
 * - fallbackData: Empty document list
 * - refreshInterval: 30s auto-refresh
 * 
 * @example
 * ```tsx
 * // Using with typed response and error
 * const { data, error } = useSWR<DocumentListResponse, ApiError>(
 *   API_ENDPOINTS.documents.list, 
 *   fetcher, 
 *   DOCUMENTS_SWR_CONFIG
 * );
 * // data: DocumentListResponse | undefined
 * // data?.documents: DocumentListItem[]
 * // error: ApiError | undefined
 * ```
 */
export const DOCUMENTS_SWR_CONFIG: SWRConfiguration<DocumentListResponse, ApiError> = {
  // Inherit base configuration properties
  ...SWR_BASE_CONFIG,
  
  // Override: Slower retry for non-critical list endpoint
  errorRetryInterval: ERROR_RETRY_INTERVALS.SLOW,
  
  // Addition: Empty list as initial state
  fallbackData: FALLBACK_DATA.EMPTY_DOCUMENT_LIST,
  
  // Addition: Auto-refresh to show new documents
  refreshInterval: REFRESH_INTERVALS.FREQUENT,
} as const;

/**
 * User profile specific SWR configuration
 * 
 * Overrides from default:
 * - revalidateOnFocus: true (always fresh) vs false default
 * - errorRetryCount: 1 vs 3 default
 * - errorRetryInterval: 3s (faster) vs 5s default
 * 
 * @example
 * ```tsx
 * const { data, error } = useSWR<UserProfile, ApiError>(
 *   API_ENDPOINTS.currentUser, 
 *   fetcher, 
 *   USER_SWR_CONFIG
 * );
 * // data: UserProfile | undefined
 * // error: ApiError | undefined
 * ```
 */
export const USER_SWR_CONFIG: SWRConfiguration<unknown, ApiError> = {
  // Inherit base configuration properties
  ...SWR_BASE_CONFIG,
  
  // Override: Always get fresh user data on focus
  revalidateOnFocus: true,
  
  // Override: Avoid auth retry loops
  errorRetryCount: 1,
  
  // Override: Faster retry for auth issues
  errorRetryInterval: ERROR_RETRY_INTERVALS.FAST,
} as const;

/**
 * Real-time data SWR configuration
 * 
 * Overrides from default:
 * - dedupingInterval: 2s vs 5s default
 * - revalidateOnFocus: true vs false default
 * - keepPreviousData: false vs true default
 * - errorRetryInterval: 3s vs 5s default
 * 
 * Additions:
 * - refreshInterval: 5s for real-time updates
 * 
 * @example
 * ```tsx
 * const { data, error } = useSWR<NotificationList, ApiError>(
 *   API_ENDPOINTS.userNotifications, 
 *   fetcher, 
 *   REALTIME_SWR_CONFIG
 * );
 * ```
 */
export const REALTIME_SWR_CONFIG: SWRConfiguration<unknown, ApiError> = {
  // Inherit base configuration properties
  ...SWR_BASE_CONFIG,
  
  // Override: More aggressive deduplication
  dedupingInterval: 2000,
  
  // Override: Always fresh on focus
  revalidateOnFocus: true,
  
  // Override: No stale data for real-time
  keepPreviousData: false,
  
  // Override: Fast retry for real-time data
  errorRetryInterval: ERROR_RETRY_INTERVALS.FAST,
  
  // Addition: Frequent auto-refresh
  refreshInterval: REFRESH_INTERVALS.REALTIME,
} as const;

/**
 * Static data SWR configuration
 * 
 * For rarely changing data (config, settings)
 * Most conservative refresh strategy
 * 
 * Overrides from default:
 * - revalidateOnFocus: false (same as default)
 * - revalidateOnReconnect: false vs true default
 * - dedupingInterval: 30s vs 5s default
 * 
 * Additions:
 * - refreshInterval: 5min for static data
 */
export const STATIC_SWR_CONFIG: SWRConfiguration<unknown, ApiError> = {
  // Inherit base configuration properties
  ...SWR_BASE_CONFIG,
  
  // Override: No automatic revalidation
  revalidateOnReconnect: false,
  
  // Override: Very long deduplication
  dedupingInterval: 30000,
  
  // Addition: Very infrequent refresh
  refreshInterval: REFRESH_INTERVALS.INFREQUENT,
} as const;

/**
 * Project-specific SWR configuration
 * 
 * For project data that needs moderate refresh rate
 * 
 * @example
 * ```tsx
 * const { data, error } = useSWR<ProjectList, ApiError>(
 *   API_ENDPOINTS.listProjects, 
 *   fetcher, 
 *   PROJECT_SWR_CONFIG
 * );
 * ```
 */
export const PROJECT_SWR_CONFIG: SWRConfiguration<unknown, ApiError> = {
  // Inherit base configuration properties
  ...SWR_BASE_CONFIG,
  
  // Override: Moderate refresh interval
  refreshInterval: REFRESH_INTERVALS.MODERATE,
  
  // Override: Slightly longer deduping for project data
  dedupingInterval: 10000,
} as const;

// Export type definitions for external use
export type { SWRConfiguration } from 'swr';
export type { ApiError } from '@/types/hooks';
export type { DocumentListResponse } from '@/types/api/documents';