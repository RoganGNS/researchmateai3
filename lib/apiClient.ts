//File: /lib/apiClient.ts

import { logger } from '@/lib/utils/logger';
import { supabase } from '@/lib/supabase/client';

/**
 * API response type for successful responses
 */
export interface ApiResponse<T = any> {
  data: T;
  status: number;
  headers: Record<string, string>;
}

/**
 * API error class with detailed error information
 */
export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: any;
  public readonly requestId?: string;
  public readonly timestamp: string;

  constructor(
    message: string,
    status: number,
    code: string = 'UNKNOWN_ERROR',
    details?: any,
    requestId?: string
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.timestamp = new Date().toISOString();

    // Maintain proper prototype chain
    Object.setPrototypeOf(this, ApiClientError.prototype);
  }

  /**
   * Check if error is a network error
   */
  isNetworkError(): boolean {
    return this.status === 0 || this.code === 'NETWORK_ERROR';
  }

  /**
   * Check if error is a client error (4xx)
   */
  isClientError(): boolean {
    return this.status >= 400 && this.status < 500;
  }

  /**
   * Check if error is a server error (5xx)
   */
  isServerError(): boolean {
    return this.status >= 500;
  }

  /**
   * Get a user-friendly error message
   */
  getUserMessage(): string {
    if (this.isNetworkError()) {
      return 'Network connection error. Please check your internet connection.';
    }
    if (this.status === 401) {
      return 'Authentication required. Please log in.';
    }
    if (this.status === 403) {
      return 'You do not have permission to perform this action.';
    }
    if (this.status === 404) {
      return 'The requested resource was not found.';
    }
    if (this.status === 429) {
      return 'Too many requests. Please try again later.';
    }
    if (this.isServerError()) {
      return 'Server error. Please try again later.';
    }
    return this.message || 'An unexpected error occurred.';
  }

  /**
   * Convert to plain object for serialization
   */
  toJSON(): Record<string, any> {
    return {
      name: this.name,
      message: this.message,
      status: this.status,
      code: this.code,
      details: this.details,
      requestId: this.requestId,
      timestamp: this.timestamp,
      stack: this.stack,
    };
  }
}

/**
 * Request configuration options
 */
export interface RequestConfig {
  /** Request headers */
  headers?: Record<string, string>;
  /** Request timeout in milliseconds */
  timeout?: number;
  /** Abort signal for request cancellation */
  signal?: AbortSignal;
  /** Retry configuration */
  retry?: {
    /** Number of retry attempts */
    attempts?: number;
    /** Delay between retries in milliseconds */
    delay?: number;
    /** Custom retry condition */
    shouldRetry?: (error: ApiClientError, attempt: number) => boolean;
  };
  /** Custom request ID */
  requestId?: string;
  /** Include credentials in request */
  credentials?: RequestCredentials;
  /** Request mode */
  mode?: RequestMode;
  /** Skip authentication (for public endpoints) */
  skipAuth?: boolean;
}

/**
 * HTTP methods supported by the API client
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

/**
 * Default request configuration
 */
const DEFAULT_CONFIG: Required<Pick<RequestConfig, 'timeout' | 'credentials' | 'mode'>> = {
  timeout: 30000, // 30 seconds
  credentials: 'include',
  mode: 'cors',
};

/**
 * Get base URL for API requests
 */
function getBaseUrl(): string {
  // Check for API URL first (for backward compatibility)
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  
  // Use APP URL as fallback
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }

  // For server-side requests
  if (typeof window === 'undefined') {
    return process.env.API_URL || process.env.APP_URL || 'http://localhost:3000';
  }

  // For client-side requests in production, use window.location.origin
  // This ensures the app works correctly when deployed
  if (typeof window !== 'undefined' && window.location) {
    return window.location.origin;
  }

  // Fallback to localhost for development
  return 'http://localhost:3000';
}

/**
 * Get authentication token from Supabase
 */
async function getAuthToken(): Promise<string | null> {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error) {
      logger.warn('Failed to get auth session', { error });
      return null;
    }
    
    if (!session) {
      return null;
    }
    
    return session.access_token;
  } catch (error) {
    logger.error('Error getting auth token', { error });
    return null;
  }
}

/**
 * Create a unique request ID
 */
function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Build full URL with query parameters
 */
function buildUrl(endpoint: string, params?: Record<string, any>): string {
  const baseUrl = getBaseUrl();
  
  // Ensure baseUrl is valid
  if (!baseUrl) {
    throw new TypeError('Base URL is not configured. Please set NEXT_PUBLIC_APP_URL in your environment variables.');
  }
  
  try {
    const url = new URL(endpoint, baseUrl);

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value));
        }
      });
    }

    return url.toString();
  } catch (error) {
    // Provide more helpful error message
    logger.error('Failed to build URL', { baseUrl, endpoint, error });
    throw new TypeError(`Failed to construct URL with base: "${baseUrl}" and endpoint: "${endpoint}"`);
  }
}

/**
 * Parse response based on content type
 */
async function parseResponse(response: Response): Promise<any> {
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return response.json();
  }

  if (contentType.includes('text/')) {
    return response.text();
  }

  if (contentType.includes('application/octet-stream')) {
    return response.blob();
  }

  // Default to text
  return response.text();
}

/**
 * Handle API response and errors
 */
async function handleResponse<T>(response: Response, requestId: string): Promise<T> {
  const responseData = await parseResponse(response);

  if (!response.ok) {
    // Extract error information from response
    let errorMessage = 'Request failed';
    let errorCode = 'UNKNOWN_ERROR';
    let errorDetails: any;

    if (typeof responseData === 'object' && responseData !== null) {
      errorMessage = responseData.message || responseData.error || errorMessage;
      errorCode = responseData.code || errorCode;
      errorDetails = responseData.details;
    } else if (typeof responseData === 'string') {
      errorMessage = responseData;
    }

    throw new ApiClientError(
      errorMessage,
      response.status,
      errorCode,
      errorDetails,
      requestId
    );
  }

  return responseData as T;
}

/**
 * Execute request with retry logic
 */
async function executeWithRetry<T>(
  requestFn: () => Promise<T>,
  config: RequestConfig,
  requestId: string
): Promise<T> {
  const maxAttempts = config.retry?.attempts || 1;
  const retryDelay = config.retry?.delay || 1000;
  const shouldRetry = config.retry?.shouldRetry || ((error, attempt) => {
    // Default retry logic: retry on network errors and 5xx errors
    return attempt < maxAttempts && (error.isNetworkError() || error.isServerError());
  });

  let lastError: ApiClientError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await requestFn();
    } catch (error) {
      if (error instanceof ApiClientError) {
        lastError = error;

        if (shouldRetry(error, attempt) && attempt < maxAttempts) {
          logger.warn('Request failed, retrying', {
            requestId,
            attempt,
            maxAttempts,
            error: error.toJSON(),
          });

          // Exponential backoff
          const delay = retryDelay * Math.pow(2, attempt - 1);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
      }

      throw error;
    }
  }

  throw lastError || new ApiClientError('Request failed after retries', 0, 'RETRY_EXHAUSTED');
}

/**
 * Main API client function
 * 
 * @template T The expected response type
 * @param endpoint API endpoint path
 * @param method HTTP method
 * @param data Request body data
 * @param config Request configuration
 * @returns Promise resolving to the response data
 * 
 * @example
 * ```ts
 * // Simple GET request
 * const users = await callApi<User[]>('/api/users', 'GET');
 * 
 * // POST request with data
 * const newUser = await callApi<User>('/api/users', 'POST', { name: 'John' });
 * 
 * // Request with custom config
 * const data = await callApi<Data>('/api/data', 'GET', undefined, {
 *   signal: abortController.signal,
 *   retry: { attempts: 3 },
 * });
 * ```
 */
export async function callApi<T = any>(
  endpoint: string,
  method: HttpMethod,
  data?: any,
  config: RequestConfig = {}
): Promise<T> {
  const requestId = config.requestId || generateRequestId();
  const requestConfig: RequestConfig = {
    ...DEFAULT_CONFIG,
    ...config,
  };

  // Create request logger context
  const logContext = {
    requestId,
    endpoint,
    method,
    hasData: !!data,
    timeout: requestConfig.timeout,
  };

  logger.debug('API request initiated', logContext);

  const requestFn = async (): Promise<T> => {
    // Get authentication token unless explicitly skipped
    let authToken: string | null = null;
    if (!requestConfig.skipAuth) {
      authToken = await getAuthToken();
      
      // For protected endpoints, fail early if no auth token
      if (!authToken && !endpoint.includes('/auth') && !endpoint.includes('/public')) {
        throw new ApiClientError(
          'Authentication required',
          401,
          'NO_AUTH_TOKEN',
          undefined,
          requestId
        );
      }
    }

    // Create timeout signal
    const timeoutId = requestConfig.timeout
      ? setTimeout(() => {
          if (controller && !controller.signal.aborted) {
            controller.abort();
          }
        }, requestConfig.timeout)
      : null;

    // Combine timeout signal with user-provided signal
    const controller = new AbortController();
    if (requestConfig.signal) {
      requestConfig.signal.addEventListener('abort', () => {
        controller.abort();
      });
    }

    try {
      // Prepare request headers
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Request-ID': requestId,
        ...requestConfig.headers,
      };

      // Add authentication header if we have a token
      if (authToken) {
        headers['Authorization'] = `Bearer ${authToken}`;
      }

      // Prepare request options
      const fetchOptions: RequestInit = {
        method,
        headers,
        credentials: requestConfig.credentials,
        mode: requestConfig.mode,
        signal: controller.signal,
      };

      // Add body for non-GET requests
      if (data && method !== 'GET') {
        fetchOptions.body = JSON.stringify(data);
      }

      // Build URL (include data as query params for GET requests)
      const url = method === 'GET' && data 
        ? buildUrl(endpoint, data)
        : buildUrl(endpoint);

      // Make the request
      const response = await fetch(url, fetchOptions);

      // Clear timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      // Handle response
      const responseData = await handleResponse<T>(response, requestId);

      logger.debug('API request successful', {
        ...logContext,
        status: response.status,
      });

      return responseData;

    } catch (error) {
      // Clear timeout
      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      // Handle different error types
      if (error instanceof ApiClientError) {
        throw error;
      }

      if (error instanceof TypeError) {
        // Provide more specific error for URL construction failures
        if (error.message.includes('Failed to construct')) {
          throw new ApiClientError(
            error.message,
            0,
            'INVALID_URL',
            { originalError: error.message },
            requestId
          );
        }
        
        if (error.message === 'Failed to fetch') {
          throw new ApiClientError(
            'Network request failed',
            0,
            'NETWORK_ERROR',
            undefined,
            requestId
          );
        }
      }

      if (error instanceof Error && error.name === 'AbortError') {
        if (requestConfig.signal?.aborted) {
          throw new ApiClientError(
            'Request cancelled',
            0,
            'REQUEST_CANCELLED',
            undefined,
            requestId
          );
        }
        throw new ApiClientError(
          'Request timeout',
          0,
          'REQUEST_TIMEOUT',
          undefined,
          requestId
        );
      }

      // Unknown error
      logger.error('Unexpected API error', {
        ...logContext,
        error,
      });

      throw new ApiClientError(
        error instanceof Error ? error.message : 'Unknown error',
        0,
        'UNKNOWN_ERROR',
        error,
        requestId
      );
    }
  };

  // Execute with retry if configured
  return executeWithRetry(requestFn, requestConfig, requestId);
}

/**
 * Convenience methods for common HTTP methods
 */
export const apiClient = {
  get: <T = any>(endpoint: string, params?: any, config?: RequestConfig) =>
    callApi<T>(endpoint, 'GET', params, config),

  post: <T = any>(endpoint: string, data?: any, config?: RequestConfig) =>
    callApi<T>(endpoint, 'POST', data, config),

  put: <T = any>(endpoint: string, data?: any, config?: RequestConfig) =>
    callApi<T>(endpoint, 'PUT', data, config),

  patch: <T = any>(endpoint: string, data?: any, config?: RequestConfig) =>
    callApi<T>(endpoint, 'PATCH', data, config),

  delete: <T = any>(endpoint: string, config?: RequestConfig) =>
    callApi<T>(endpoint, 'DELETE', undefined, config),
};

// Export for backward compatibility
export default apiClient;