// File: /lib/types/api.ts
// ========================================

// Modular meta interfaces for extensibility
export interface ApiMetaPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiMetaUsage {
  tokens?: number;
  cost_usd?: number;
  duration_ms?: number;
}

export interface ApiMeta {
  request_id: string; // Required for tracing
  pagination?: ApiMetaPagination;
  usage?: ApiMetaUsage;
  timestamp?: string;
}

export type ApiSuccess<T> = { 
  data: T; 
  meta: ApiMeta; // Always required
  error?: undefined;
};

export type ApiError = { 
  data?: undefined;
  meta: ApiMeta; // Even errors have meta for tracing
  error: string;
  error_code?: string;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// Type guards
export function isApiError(response: ApiResponse<any>): response is ApiError {
  return !!response.error;
}

export function isApiSuccess<T>(response: ApiResponse<T>): response is ApiSuccess<T> {
  return !response.error && response.data !== undefined;
}
