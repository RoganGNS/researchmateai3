// File: /lib/constants/api.ts

/**
 * API version configuration
 */
export const API_VERSION = 'v1';

/**
 * Base API path
 */
export const API_BASE_PATH = '/api';

/**
 * Build versioned API path
 */
function buildApiPath(path: string): string {
  // Remove leading slash if present
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${API_BASE_PATH}/${cleanPath}`;
}

/**
 * API endpoint configuration
 * Centralized location for all API endpoints
 */
export const API_ENDPOINTS = {
  // Authentication endpoints
  auth: {
    login: buildApiPath('auth/login'),
    logout: buildApiPath('auth/logout'),
    register: buildApiPath('auth/register'),
    refresh: buildApiPath('auth/refresh'),
    session: buildApiPath('auth/session'),
    forgotPassword: buildApiPath('auth/forgot-password'),
    resetPassword: buildApiPath('auth/reset-password'),
    verifyEmail: buildApiPath('auth/verify-email'),
  },

  // Document endpoints (新增)
  documents: {
    list: buildApiPath('documents/list'),
    detail: (id: string) => buildApiPath(`documents/${id}`),
    create: buildApiPath('documents/create'),
    update: (id: string) => buildApiPath(`documents/${id}/update`),
    delete: (id: string) => buildApiPath(`documents/${id}/delete`),
    upload: buildApiPath('documents/upload'),
    process: (id: string) => buildApiPath(`documents/${id}/process`),
  },

  // Project endpoints
  projects: buildApiPath('projects'),
  listProjects: buildApiPath('projects'),
  createProject: buildApiPath('projects'),
  projectDetail: (id: string) => buildApiPath(`projects/${id}`),
  updateProject: (id: string) => buildApiPath(`projects/${id}`),
  deleteProject: (id: string) => buildApiPath(`projects/${id}`),
  projectStats: (id: string) => buildApiPath(`projects/${id}/stats`),
  
  // Project sync endpoints
  projectSync: (id: string) => buildApiPath(`projects/${id}/sync`),
  projectSyncBeacon: (id: string) => buildApiPath(`projects/${id}/sync-beacon`),
  
  // Node endpoints
  projectNodes: (projectId: string) => buildApiPath(`projects/${projectId}/nodes`),
  createNode: (projectId: string) => buildApiPath(`projects/${projectId}/nodes`),
  nodeDetail: (projectId: string, nodeId: string) => buildApiPath(`projects/${projectId}/nodes/${nodeId}`),
  updateNode: (projectId: string, nodeId: string) => buildApiPath(`projects/${projectId}/nodes/${nodeId}`),
  deleteNode: (projectId: string, nodeId: string) => buildApiPath(`projects/${projectId}/nodes/${nodeId}`),
  
  // Edge endpoints
  projectEdges: (projectId: string) => buildApiPath(`projects/${projectId}/edges`),
  createEdge: (projectId: string) => buildApiPath(`projects/${projectId}/edges`),
  edgeDetail: (projectId: string, edgeId: string) => buildApiPath(`projects/${projectId}/edges/${edgeId}`),
  updateEdge: (projectId: string, edgeId: string) => buildApiPath(`projects/${projectId}/edges/${edgeId}`),
  deleteEdge: (projectId: string, edgeId: string) => buildApiPath(`projects/${projectId}/edges/${edgeId}`),
  
  // User endpoints
  users: buildApiPath('users'),
  currentUser: buildApiPath('users/me'),
  userProfile: (id: string) => buildApiPath(`users/${id}`),
  updateProfile: buildApiPath('users/me'),
  userPreferences: buildApiPath('users/me/preferences'),
  updatePreferences: buildApiPath('users/me/preferences'),
  userNotifications: buildApiPath('users/me/notifications'),
  markNotificationRead: (id: string) => buildApiPath(`users/me/notifications/${id}/read`),
  
  // File upload endpoints
  upload: buildApiPath('upload'),
  uploadProjectFile: (projectId: string) => buildApiPath(`projects/${projectId}/upload`),
  
  // Export endpoints
  exportProject: (projectId: string) => buildApiPath(`projects/${projectId}/export`),
  exportProjectPDF: (projectId: string) => buildApiPath(`projects/${projectId}/export/pdf`),
  exportProjectJSON: (projectId: string) => buildApiPath(`projects/${projectId}/export/json`),
  
  // Health check
  health: buildApiPath('health'),
  healthDetailed: buildApiPath('health/detailed'),
} as const;

/**
 * WebSocket endpoints
 */
export const WS_ENDPOINTS = {
  base: process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3000',
  project: (projectId: string) => `/ws/projects/${projectId}`,
  notifications: '/ws/notifications',
} as const;

/**
 * External API endpoints (third-party services)
 */
export const EXTERNAL_ENDPOINTS = {
  github: {
    base: 'https://api.github.com',
    user: 'https://api.github.com/user',
    repos: 'https://api.github.com/user/repos',
  },
  stripe: {
    base: process.env.NEXT_PUBLIC_STRIPE_API_URL || 'https://api.stripe.com/v1',
    customers: '/customers',
    subscriptions: '/subscriptions',
  },
} as const;

/**
 * API timeout configurations (in milliseconds)
 */
export const API_TIMEOUTS = {
  default: 30000, // 30 seconds
  upload: 300000, // 5 minutes
  export: 120000, // 2 minutes
  longPoll: 60000, // 1 minute
} as const;

/**
 * API rate limits
 */
export const API_RATE_LIMITS = {
  default: {
    windowMs: 60000, // 1 minute
    maxRequests: 100,
  },
  auth: {
    windowMs: 900000, // 15 minutes
    maxRequests: 5,
  },
  upload: {
    windowMs: 3600000, // 1 hour
    maxRequests: 10,
  },
} as const;

/**
 * HTTP status codes
 */
export const HTTP_STATUS = {
  // Success
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  PARTIAL_CONTENT: 206,
  MULTI_STATUS: 207,
  
  // Redirection
  MOVED_PERMANENTLY: 301,
  FOUND: 302,
  NOT_MODIFIED: 304,
  
  // Client errors
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  GONE: 410,
  UNPROCESSABLE_ENTITY: 422,
  LOCKED: 423,
  TOO_MANY_REQUESTS: 429,
  
  // Server errors
  INTERNAL_SERVER_ERROR: 500,
  NOT_IMPLEMENTED: 501,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
  GATEWAY_TIMEOUT: 504,
} as const;

/**
 * API error codes
 */
export const API_ERROR_CODES = {
  // General errors
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_REQUEST: 'INVALID_REQUEST',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  
  // Auth errors
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  
  // Resource errors
  NOT_FOUND: 'NOT_FOUND',
  ALREADY_EXISTS: 'ALREADY_EXISTS',
  CONFLICT: 'CONFLICT',
  RESOURCE_LOCKED: 'RESOURCE_LOCKED',
  
  // Network errors
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  REQUEST_TIMEOUT: 'REQUEST_TIMEOUT',
  REQUEST_CANCELLED: 'REQUEST_CANCELLED',
  RATE_LIMITED: 'RATE_LIMITED',
  METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',
  
  // Project specific errors
  PROJECT_NOT_FOUND: 'PROJECT_NOT_FOUND',
  PROJECT_ACCESS_DENIED: 'PROJECT_ACCESS_DENIED',
  PROJECT_LOCKED: 'PROJECT_LOCKED',
  PROJECT_VERSION_CONFLICT: 'PROJECT_VERSION_CONFLICT',
  
  // Sync errors
  SYNC_FAILED: 'SYNC_FAILED',
  SYNC_CONFLICT: 'SYNC_CONFLICT',
  INVALID_SYNC_DATA: 'INVALID_SYNC_DATA',
} as const;

/**
 * Type definitions for API endpoints
 */
export type ApiEndpoint = typeof API_ENDPOINTS;
export type ApiErrorCode = typeof API_ERROR_CODES[keyof typeof API_ERROR_CODES];
export type HttpStatusCode = typeof HTTP_STATUS[keyof typeof HTTP_STATUS];