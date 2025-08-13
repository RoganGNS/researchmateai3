// File: /lib/utils/error.ts

import { ApiClientError } from '@/lib/apiClient';
import { API_ERROR_CODES } from '@/lib/constants/api';
import { UI_MESSAGES, getMessage } from '@/lib/constants/messages';
import { logger } from '@/lib/utils/logger';

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

/**
 * Error context information
 */
export interface ErrorContext {
  /** User ID if available */
  userId?: string;
  /** Request ID for tracing */
  requestId?: string;
  /** Additional metadata */
  metadata?: Record<string, any>;
  /** Error timestamp */
  timestamp: string;
  /** Error location/component */
  location?: string;
}

/**
 * Enhanced error information
 */
export interface EnhancedError {
  /** Original error */
  error: Error | ApiClientError | unknown;
  /** User-friendly message */
  userMessage: string;
  /** Technical message for debugging */
  technicalMessage: string;
  /** Error code */
  code: string;
  /** Error severity */
  severity: ErrorSeverity;
  /** Whether the error is recoverable */
  isRecoverable: boolean;
  /** Suggested actions for the user */
  suggestedActions?: string[];
  /** Error context */
  context?: ErrorContext;
}

/**
 * Get user-friendly error message from various error types
 * 
 * @param error - The error to process
 * @param fallbackMessage - Optional fallback message
 * @returns User-friendly error message
 * 
 * @example
 * ```ts
 * try {
 *   await someApiCall();
 * } catch (error) {
 *   const message = getUserFriendlyError(error);
 *   toast.error(message);
 * }
 * ```
 */
export function getUserFriendlyError(
  error: unknown,
  fallbackMessage?: string
): string {
  // Handle ApiClientError
  if (error instanceof ApiClientError) {
    return getApiClientErrorMessage(error);
  }

  // Handle standard Error
  if (error instanceof Error) {
    return getStandardErrorMessage(error);
  }

  // Handle string errors
  if (typeof error === 'string') {
    return error;
  }

  // Handle object errors with message property
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }

  // Return fallback or generic message
  return fallbackMessage || getMessage('COMMON.ERROR');
}

/**
 * Get enhanced error information
 * 
 * @param error - The error to enhance
 * @param context - Additional context information
 * @returns Enhanced error object
 */
export function getEnhancedError(
  error: unknown,
  context?: Partial<ErrorContext>
): EnhancedError {
  const timestamp = new Date().toISOString();
  const fullContext: ErrorContext = {
    ...context,
    timestamp,
  };

  // Handle ApiClientError
  if (error instanceof ApiClientError) {
    return enhanceApiClientError(error, fullContext);
  }

  // Handle standard Error
  if (error instanceof Error) {
    return enhanceStandardError(error, fullContext);
  }

  // Handle unknown errors
  return {
    error,
    userMessage: getUserFriendlyError(error),
    technicalMessage: String(error),
    code: API_ERROR_CODES.UNKNOWN_ERROR,
    severity: ErrorSeverity.MEDIUM,
    isRecoverable: true,
    context: fullContext,
  };
}

/**
 * Get message for ApiClientError
 */
function getApiClientErrorMessage(error: ApiClientError): string {
  // Use the built-in getUserMessage method
  const baseMessage = error.getUserMessage();

  // Check for specific error codes and return appropriate messages
  switch (error.code) {
    case API_ERROR_CODES.SESSION_EXPIRED:
      return getMessage('AUTH.SESSION_EXPIRED');
    
    case API_ERROR_CODES.UNAUTHORIZED:
      return getMessage('AUTH.UNAUTHORIZED');
    
    case API_ERROR_CODES.FORBIDDEN:
      return getMessage('AUTH.FORBIDDEN');
    
    case API_ERROR_CODES.RATE_LIMITED:
      return getMessage('NETWORK.RATE_LIMITED');
    
    case API_ERROR_CODES.NETWORK_ERROR:
      return getMessage('NETWORK.OFFLINE');
    
    case API_ERROR_CODES.TIMEOUT:
    case API_ERROR_CODES.REQUEST_TIMEOUT:
      return getMessage('NETWORK.TIMEOUT');
    
    case API_ERROR_CODES.PROJECT_NOT_FOUND:
    case API_ERROR_CODES.NOT_FOUND:
      return 'The requested resource was not found.';
    
    case API_ERROR_CODES.PROJECT_ACCESS_DENIED:
      return 'You do not have access to this project.';
    
    case API_ERROR_CODES.PROJECT_LOCKED:
      return 'This project is currently locked and cannot be modified.';
    
    case API_ERROR_CODES.PROJECT_VERSION_CONFLICT:
      return 'The project has been modified by another user. Please refresh and try again.';
    
    case API_ERROR_CODES.VALIDATION_ERROR:
      return getMessage('FORM.VALIDATION_ERROR');
    
    case API_ERROR_CODES.ALREADY_EXISTS:
      return 'A resource with this name already exists.';
    
    case API_ERROR_CODES.SYNC_FAILED:
      return 'Failed to synchronize data. Please try again.';
    
    case API_ERROR_CODES.SYNC_CONFLICT:
      return 'Sync conflict detected. Please resolve conflicts and try again.';
    
    default:
      return baseMessage;
  }
}

/**
 * Get message for standard Error
 */
function getStandardErrorMessage(error: Error): string {
  // Check for specific error types
  if (error.name === 'AbortError') {
    return 'Operation was cancelled.';
  }

  if (error.name === 'TypeError' && error.message.includes('fetch')) {
    return getMessage('NETWORK.OFFLINE');
  }

  // Check for network-related messages
  if (error.message.toLowerCase().includes('network')) {
    return getMessage('NETWORK.OFFLINE');
  }

  if (error.message.toLowerCase().includes('timeout')) {
    return getMessage('NETWORK.TIMEOUT');
  }

  // Return sanitized error message
  return sanitizeErrorMessage(error.message);
}

/**
 * Enhance ApiClientError with additional information
 */
function enhanceApiClientError(
  error: ApiClientError,
  context: ErrorContext
): EnhancedError {
  const severity = getErrorSeverity(error.status, error.code);
  const isRecoverable = error.status !== 401 && error.status !== 403;
  const suggestedActions = getSuggestedActions(error.code, error.status);

  return {
    error,
    userMessage: getApiClientErrorMessage(error),
    technicalMessage: error.message,
    code: error.code,
    severity,
    isRecoverable,
    suggestedActions,
    context: {
      ...context,
      requestId: error.requestId || context.requestId,
    },
  };
}

/**
 * Enhance standard Error with additional information
 */
function enhanceStandardError(
  error: Error,
  context: ErrorContext
): EnhancedError {
  const code = inferErrorCode(error);
  const severity = getErrorSeverity(0, code);
  const suggestedActions = getSuggestedActions(code, 0);

  return {
    error,
    userMessage: getStandardErrorMessage(error),
    technicalMessage: error.message,
    code,
    severity,
    isRecoverable: true,
    suggestedActions,
    context,
  };
}

/**
 * Infer error code from standard Error
 */
function inferErrorCode(error: Error): string {
  if (error.name === 'AbortError') {
    return API_ERROR_CODES.REQUEST_CANCELLED;
  }

  if (error.message.toLowerCase().includes('network')) {
    return API_ERROR_CODES.NETWORK_ERROR;
  }

  if (error.message.toLowerCase().includes('timeout')) {
    return API_ERROR_CODES.TIMEOUT;
  }

  return API_ERROR_CODES.UNKNOWN_ERROR;
}

/**
 * Get error severity based on status and code
 */
function getErrorSeverity(status: number, code: string): ErrorSeverity {
  // Critical errors
  if (status >= 500 || code === API_ERROR_CODES.INTERNAL_ERROR) {
    return ErrorSeverity.CRITICAL;
  }

  // High severity errors
  if (
    status === 401 ||
    status === 403 ||
    code === API_ERROR_CODES.SESSION_EXPIRED ||
    code === API_ERROR_CODES.PROJECT_LOCKED
  ) {
    return ErrorSeverity.HIGH;
  }

  // Medium severity errors
  if (
    status >= 400 ||
    code === API_ERROR_CODES.VALIDATION_ERROR ||
    code === API_ERROR_CODES.SYNC_CONFLICT
  ) {
    return ErrorSeverity.MEDIUM;
  }

  // Low severity errors
  return ErrorSeverity.LOW;
}

/**
 * Get suggested actions for specific error types
 */
function getSuggestedActions(code: string, status: number): string[] {
  const actions: string[] = [];

  switch (code) {
    case API_ERROR_CODES.SESSION_EXPIRED:
    case API_ERROR_CODES.UNAUTHORIZED:
      actions.push('Please log in again');
      break;

    case API_ERROR_CODES.NETWORK_ERROR:
      actions.push('Check your internet connection');
      actions.push('Try again in a few moments');
      break;

    case API_ERROR_CODES.RATE_LIMITED:
      actions.push('Wait a few moments before trying again');
      break;

    case API_ERROR_CODES.PROJECT_VERSION_CONFLICT:
    case API_ERROR_CODES.SYNC_CONFLICT:
      actions.push('Refresh the page');
      actions.push('Review and merge changes');
      break;

    case API_ERROR_CODES.VALIDATION_ERROR:
      actions.push('Check your input and try again');
      break;

    default:
      if (status >= 500) {
        actions.push('Try again later');
        actions.push('Contact support if the problem persists');
      } else {
        actions.push('Try again');
      }
  }

  return actions;
}

/**
 * Sanitize error message for user display
 */
function sanitizeErrorMessage(message: string): string {
  // Remove technical details
  const sanitized = message
    .replace(/\b(stack|trace|at\s+\w+)\b.*$/gi, '')
    .replace(/\b(error:|exception:)\s*/gi, '')
    .trim();

  // Capitalize first letter
  return sanitized.charAt(0).toUpperCase() + sanitized.slice(1);
}

/**
 * Log error with context
 */
export function logError(
  error: unknown,
  context?: Partial<ErrorContext>,
  additionalInfo?: Record<string, any>
): void {
  const enhancedError = getEnhancedError(error, context);

  const logContext = {
    code: enhancedError.code,
    severity: enhancedError.severity,
    isRecoverable: enhancedError.isRecoverable,
    context: enhancedError.context,
    ...additionalInfo,
  };

  // Log based on severity
  switch (enhancedError.severity) {
    case ErrorSeverity.CRITICAL:
      logger.error(enhancedError.technicalMessage, {
        ...logContext,
        stack: error instanceof Error ? error.stack : undefined,
      });
      break;

    case ErrorSeverity.HIGH:
      logger.error(enhancedError.technicalMessage, logContext);
      break;

    case ErrorSeverity.MEDIUM:
      logger.warn(enhancedError.technicalMessage, logContext);
      break;

    case ErrorSeverity.LOW:
      logger.info(enhancedError.technicalMessage, logContext);
      break;
  }
}

/**
 * Create a custom error with additional context
 */
export function createError(
  message: string,
  code: string = API_ERROR_CODES.UNKNOWN_ERROR,
  details?: any
): ApiClientError {
  return new ApiClientError(message, 0, code, details);
}

/**
 * Type guard to check if error is ApiClientError
 */
export function isApiClientError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError;
}

/**
 * Type guard to check if error is a network error
 */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.isNetworkError();
  }

  if (error instanceof Error) {
    return (
      error.name === 'TypeError' && error.message.includes('fetch') ||
      error.message.toLowerCase().includes('network')
    );
  }

  return false;
}

/**
 * Type guard to check if error is a timeout error
 */
export function isTimeoutError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.code === API_ERROR_CODES.TIMEOUT || 
           error.code === API_ERROR_CODES.REQUEST_TIMEOUT;
  }

  if (error instanceof Error) {
    return error.message.toLowerCase().includes('timeout');
  }

  return false;
}

/**
 * Type guard to check if error is an authentication error
 */
export function isAuthError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.status === 401 || 
           error.code === API_ERROR_CODES.UNAUTHORIZED ||
           error.code === API_ERROR_CODES.SESSION_EXPIRED;
  }

  return false;
}

/**
 * Type guard to check if error is a permission error
 */
export function isPermissionError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.status === 403 || 
           error.code === API_ERROR_CODES.FORBIDDEN ||
           error.code === API_ERROR_CODES.PROJECT_ACCESS_DENIED;
  }

  return false;
}