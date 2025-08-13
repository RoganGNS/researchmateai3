// File: /types/hooks.ts
// ============================================================================

import type { KeyedMutator } from 'swr';
import type { DocumentListItem, DocumentListResponse } from '@/types/api/documents';

/**
 * Custom API error type with additional metadata
 * All fields are readonly to prevent accidental mutation
 * 
 * Note: stack trace is only included in development environment
 */
export interface ApiError {
  readonly name: string;
  readonly message: string;
  readonly status?: number;
  readonly code?: string;
  readonly details?: Readonly<{
    raw?: unknown; // Original error object
    requestId?: string; // Request tracking ID
    /** Stack trace - only available in development */
    stack?: string;
    [key: string]: unknown;
  }>;
}

/**
 * Hook status union type for precise state management
 * 
 * States:
 * - 'idle': Initial state, no request made yet
 * - 'loading': First request in progress (isLoading = true)
 * - 'success': Data loaded successfully
 * - 'error': Request failed with error
 * 
 * Note: During revalidation, status remains 'success' or 'error'
 * while isValidating = true
 */
export type HookStatus = 'idle' | 'loading' | 'success' | 'error';

/**
 * Base hook return type for data fetching
 * @template TData - The shape of the data being fetched
 */
export interface BaseHookReturn<TData> {
  /** The fetched data, undefined while loading */
  data?: TData;
  /** Hook status for UI state management */
  status: HookStatus;
  /** Error object if fetch failed */
  error?: ApiError;
  /** SWR mutate function for manual updates */
  mutate: KeyedMutator<TData>;
}

/**
 * Extended base hook return with loading indicators
 */
export interface ExtendedHookReturn<TData> extends BaseHookReturn<TData> {
  /** True only during initial load */
  isLoading: boolean;
  /** True during any fetch (initial or revalidation) */
  isValidating: boolean;
}

/**
 * Return type for useProcessedDocuments hook
 * Specialized for document list operations
 */
export interface UseProcessedDocumentsReturn extends ExtendedHookReturn<DocumentListResponse> {
  /** Document list items (always defined, defaults to []) */
  documents: DocumentListItem[];
}

/**
 * Generic list hook return type with proper constraints
 * @template TItem - The type of items in the list
 * @template TResponse - The shape of the API response (must contain items array)
 * 
 * Note: Reserved for future use when implementing paginated lists
 */
export interface UseListReturn<
  TItem,
  TResponse extends { items: TItem[] }
> extends ExtendedHookReturn<TResponse> {
  /** List items (always defined, defaults to []) */
  items: TItem[];
  /** Current page item count */
  currentCount: number;
  /** Total count from server if available */
  totalCount?: number;
  /** Pagination info if available */
  pagination?: {
    page: number;
    pageSize: number;
    hasMore: boolean;
  };
}