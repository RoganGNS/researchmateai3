// File: /utils/errorHandler.ts
// ============================================================================
// Canvas Error Handler - Enterprise Error Management
// ============================================================================

import { showToast } from '@/utils/toastManager';

export enum CanvasErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  PERMISSION_ERROR = 'PERMISSION_ERROR',
  SYNC_ERROR = 'SYNC_ERROR',
  DUPLICATE_ERROR = 'DUPLICATE_ERROR',
  NOT_FOUND_ERROR = 'NOT_FOUND_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
}

export class CanvasError extends Error {
  type: CanvasErrorType;
  isRetryable: boolean;
  context?: any;

  constructor(
    type: CanvasErrorType,
    message: string,
    context?: any,
    isRetryable: boolean = true
  ) {
    super(message);
    this.name = 'CanvasError';
    this.type = type;
    this.isRetryable = isRetryable;
    this.context = context;
  }
}

export function handleCanvasError(
  error: any,
  context?: any
): CanvasError {
  // If it's already a CanvasError, return it
  if (error instanceof CanvasError) {
    return error;
  }

  // Network errors
  if (error.name === 'NetworkError' || error.message?.includes('network')) {
    return new CanvasError(
      CanvasErrorType.NETWORK_ERROR,
      'Network connection error. Please check your internet connection.',
      context,
      true
    );
  }

  // Permission errors
  if (error.status === 403 || error.message?.includes('permission')) {
    return new CanvasError(
      CanvasErrorType.PERMISSION_ERROR,
      'You do not have permission to perform this action.',
      context,
      false
    );
  }

  // Not found errors
  if (error.status === 404) {
    return new CanvasError(
      CanvasErrorType.NOT_FOUND_ERROR,
      'The requested resource was not found.',
      context,
      false
    );
  }

  // Validation errors
  if (error.status === 400 || error.message?.includes('validation')) {
    return new CanvasError(
      CanvasErrorType.VALIDATION_ERROR,
      error.message || 'Invalid data provided.',
      context,
      false
    );
  }

  // Default to unknown error
  return new CanvasError(
    CanvasErrorType.UNKNOWN_ERROR,
    error.message || 'An unexpected error occurred.',
    context,
    true
  );
}

export function showCanvasError(
  error: CanvasError,
  options?: {
    onRetry?: () => void;
  }
): void {
  const message = error.message;
  const action = error.isRetryable && options?.onRetry
    ? {
        label: 'Retry',
        onClick: options.onRetry,
      }
    : undefined;

  showToast.error(message, { action });
}