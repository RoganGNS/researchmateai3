// File: /hooks/useProcessedDocuments.ts
// ============================================================================

import useSWR from 'swr';
import type { DocumentListResponse } from '@/types/api/documents';
import type { UseProcessedDocumentsReturn, ApiError } from '@/types/hooks';
import { getHookStatus } from '@/lib/utils/hooks';
import { API_ENDPOINTS } from '@/lib/constants/api';

// Import the SWR configuration constants
import type { SWRConfiguration } from 'swr';
import { ERROR_RETRY_INTERVALS, REFRESH_INTERVALS, FALLBACK_DATA } from '@/lib/constants/swrConfig';

/**
 * Documents-specific SWR configuration
 * Defined locally to ensure type compatibility
 */
const DOCUMENTS_SWR_CONFIG: SWRConfiguration<DocumentListResponse, ApiError> = {
  // Disable automatic revalidation on window focus
  revalidateOnFocus: false,
  
  // Enable revalidation when reconnecting to network
  revalidateOnReconnect: true,
  
  // Dedupe requests within 5 seconds
  dedupingInterval: 5000,
  
  // Retry failed requests configuration
  errorRetryCount: 3,
  errorRetryInterval: ERROR_RETRY_INTERVALS.SLOW,
  
  // Keep previous data while revalidating
  keepPreviousData: true,
  
  // Addition: Empty list as initial state
  fallbackData: FALLBACK_DATA.EMPTY_DOCUMENT_LIST,
  
  // Addition: Auto-refresh to show new documents
  refreshInterval: REFRESH_INTERVALS.FREQUENT,
} as const;

/**
 * Enterprise-grade fetcher function using native fetch
 * Ensures maximum compatibility and type safety
 */
const documentsFetcher = async (url: string): Promise<DocumentListResponse> => {
  try {
    // Use native fetch API - this fixes the type compatibility issue
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        // Add authentication headers if needed
        // 'Authorization': `Bearer ${getAuthToken()}`,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    
    // Type guard to ensure the result matches DocumentListResponse interface
    if (
      result && 
      typeof result === 'object' && 
      result !== null &&
      'documents' in result &&
      Array.isArray(result.documents)
    ) {
      return result as DocumentListResponse;
    }
    
    // Fallback to empty document list if response is malformed
    return { documents: [] };
  } catch (error) {
    // Re-throw with proper error structure
    throw error;
  }
};

/**
 * Custom hook to fetch processed PDF documents list.
 * 
 * Provides both raw data access and convenient shortcuts.
 * Uses status field for UI state management.
 * 
 * @returns {UseProcessedDocumentsReturn} Hook state and methods
 * 
 * @example
 * ```tsx
 * const { 
 *   documents, 
 *   data, 
 *   status, 
 *   error, 
 *   mutate, 
 *   isLoading, 
 *   isValidating
 * } = useProcessedDocuments();
 * 
 * // Use status for clean UI state management
 * switch (status) {
 *   case 'idle':
 *     return null;
 *   case 'loading':
 *     return <DocumentsSkeleton />;
 *   case 'error':
 *     return (
 *       <Alert severity="error">
 *         {error?.message || 'Failed to load documents'}
 *         {error?.status === 401 && <LoginLink />}
 *         <Button onClick={() => mutate()}>Retry</Button>
 *       </Alert>
 *     );
 *   case 'success':
 *     return (
 *       <>
 *         <DocumentGrid documents={documents} />
 *         <Text>Showing {documents.length} documents</Text>
 *         {isValidating && <RefreshIndicator />}
 *       </>
 *     );
 * }
 * 
 * // Optimistic updates with proper typing
 * const handleAdd = async (newDoc: ProcessedDocument) => {
 *   // Get current documents from hook
 *   const currentDocs = documents;
 *   
 *   // Optimistically update UI
 *   await mutate(
 *     { documents: [...currentDocs, newDoc] }, 
 *     false // Skip server revalidation
 *   );
 *   
 *   // Then sync with server
 *   try {
 *     await createDocument(newDoc);
 *     mutate(); // Revalidate
 *   } catch (error) {
 *     // Rollback on error
 *     mutate();
 *   }
 * };
 * ```
 */
export function useProcessedDocuments(): UseProcessedDocumentsReturn {
  const { 
    data, 
    error, 
    mutate, 
    isLoading,
    isValidating 
  } = useSWR<DocumentListResponse, ApiError>(
    API_ENDPOINTS.documents.list,
    documentsFetcher,
    DOCUMENTS_SWR_CONFIG
  );

  const status = getHookStatus(data, error, isValidating);

  return {
    // Raw response for advanced use cases
    data,
    // Document array with default
    documents: data?.documents ?? [],
    // State management
    status,
    isLoading,
    isValidating,
    // Error and mutation
    error,
    mutate,
  };
}

/**
 * @deprecated Use useProcessedDocuments instead
 * Legacy alias maintained for backward compatibility
 */
export const useDocuments = useProcessedDocuments;