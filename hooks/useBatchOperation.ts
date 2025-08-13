// File: /hooks/useBatchOperation.ts
// ============================================================================

import { useState, useCallback, useRef } from 'react';

interface BatchOperationOptions<T, R> {
  batchSize?: number;
  onProgress?: (completed: number, total: number) => void;
  onBatchComplete?: (batchIndex: number, result: R) => void;
  onBatchError?: (batchIndex: number, error: any) => void;
}

interface BatchOperationResult<T, R> {
  execute: (items: T[], operation: (batch: T[]) => Promise<R>) => Promise<{
    successful: R[];
    failed: Array<{ batch: T[]; error: any }>;
  }>;
  isProcessing: boolean;
  progress: { completed: number; total: number };
  cancel: () => void;
}

/**
 * Hook for handling batch operations with progress tracking
 */
export function useBatchOperation<T, R>(
  options: BatchOperationOptions<T, R> = {}
): BatchOperationResult<T, R> {
  const {
    batchSize = 5,
    onProgress,
    onBatchComplete,
    onBatchError,
  } = options;

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const cancelRef = useRef(false);

  const execute = useCallback(async (
    items: T[],
    operation: (batch: T[]) => Promise<R>
  ) => {
    setIsProcessing(true);
    cancelRef.current = false;
    
    const successful: R[] = [];
    const failed: Array<{ batch: T[]; error: any }> = [];
    
    // Group items into batches
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, Math.min(i + batchSize, items.length)));
    }
    
    setProgress({ completed: 0, total: batches.length });
    
    // Process batches sequentially
    for (let i = 0; i < batches.length; i++) {
      if (cancelRef.current) {
        break;
      }
      
      const batch = batches[i];
      
      try {
        const result = await operation(batch);
        successful.push(result);
        onBatchComplete?.(i, result);
      } catch (error) {
        failed.push({ batch, error });
        onBatchError?.(i, error);
      }
      
      const newProgress = { completed: i + 1, total: batches.length };
      setProgress(newProgress);
      onProgress?.(newProgress.completed, newProgress.total);
    }
    
    setIsProcessing(false);
    return { successful, failed };
  }, [batchSize, onProgress, onBatchComplete, onBatchError]);

  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  return {
    execute,
    isProcessing,
    progress,
    cancel,
  };
}