// File: /types/sync-system.ts
// Complete type definitions for the enterprise-grade sync system

import type { Node as ReactFlowNode, Edge as ReactFlowEdge } from 'reactflow';

// Database schema types
export interface Project {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  version: number;
  locked: boolean;
  created_at: string;
  updated_at: string;
  last_sync_at?: string;
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface NodeContent {
  text?: string;
  color?: string;
  width?: number;
  height?: number;
  [key: string]: any; // Allow for extensibility
}

export interface DBNode {
  id: string;
  project_id: string;
  type: string;
  position: NodePosition;
  content: NodeContent;
  version: number;
  created_at: string;
  updated_at: string;
  created_by?: string;
  updated_by?: string;
}

export interface DBEdge {
  id: string;
  project_id: string;
  source_node_id: string;
  target_node_id: string;
  label?: string;
  created_at: string;
  updated_at: string;
  created_by?: string;
  updated_by?: string;
}

// Sync payload types
export interface SyncPayload {
  updatedNodes?: DBNode[];
  createdNodes?: DBNode[];
  deletedNodeIds?: string[];
  createdEdges?: DBEdge[];
  deletedEdgeIds?: string[];
}

export interface BeaconPayload extends SyncPayload {
  projectId: string;
  token?: string;
}

// API response types
export interface SyncResponse {
  success: boolean;
  message?: string;
  updatedAt?: string;
  version?: number;
  requestId: string;
  duration: number;
}

export interface SyncSuccessResponse extends SyncResponse {
  success: true;
  operations: string[];
  updatedAt: string;
  version: number;
}

export interface SyncErrorResponse extends SyncResponse {
  success: false;
  errors: OperationError[];
  message: string;
}

export interface SyncPartialResponse extends SyncResponse {
  success: false;
  message: string;
  successfulOperations: string[];
  errors: OperationError[];
}

export interface OperationError {
  operation: string;
  id?: string;
  error: string;
}

// Audit log types
export interface AuditLog {
  id: string;
  user_id: string;
  project_id?: string;
  action: AuditAction;
  details: Record<string, any>;
  request_id: string;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export type AuditAction = 
  | 'SYNC_BEACON_COMPLETED'
  | 'SYNC_BEACON_AUTH_FAILED'
  | 'SYNC_BEACON_ACCESS_DENIED'
  | 'SYNC_BEACON_RATE_LIMITED'
  | 'SYNC_BEACON_CRITICAL_ERROR'
  | 'PROJECT_CREATED'
  | 'PROJECT_UPDATED'
  | 'PROJECT_DELETED'
  | 'PROJECT_LOCKED'
  | 'PROJECT_UNLOCKED';

// Hook types
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface UseAutoSaveOptions {
  projectId: string;
  nodes: ReactFlowNode[];
  edges: ReactFlowEdge[];
  debounceMs?: number;
}

export interface UseAutoSaveReturn {
  saveStatus: SaveStatus;
  lastSaved: Date | null;
  forceSave: () => void;
  undo: () => void;
}

// Utility types
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Nullable<T> = T | null;

export type AsyncResult<T, E = Error> = 
  | { success: true; data: T }
  | { success: false; error: E };

// Validation schemas (for runtime validation)
export const NodeContentSchema = {
  text: { type: 'string', optional: true },
  color: { type: 'string', optional: true },
  width: { type: 'number', optional: true },
  height: { type: 'number', optional: true }
} as const;

export const NodePositionSchema = {
  x: { type: 'number', required: true },
  y: { type: 'number', required: true }
} as const;

// Constants
export const SYNC_CONSTANTS = {
  MAX_BEACON_SIZE: 55000, // 55KB
  RATE_LIMIT_REQUESTS: 100,
  RATE_LIMIT_WINDOW_MS: 60000, // 1 minute
  DEFAULT_DEBOUNCE_MS: 2000,
  STATUS_TIMEOUT_MS: {
    SAVED: 3000,
    ERROR: 5000
  },
  TOKEN_EXPIRY_BUFFER_MS: 60000, // 1 minute before expiry
  HISTORY_LIMIT: 50
} as const;

// Error types
export class SyncError extends Error {
  constructor(
    message: string,
    public code: string,
    public details?: any
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export class AuthenticationError extends SyncError {
  constructor(message: string = 'Authentication failed', details?: any) {
    super(message, 'AUTH_ERROR', details);
    this.name = 'AuthenticationError';
  }
}

export class ValidationError extends SyncError {
  constructor(message: string = 'Validation failed', details?: any) {
    super(message, 'VALIDATION_ERROR', details);
    this.name = 'ValidationError';
  }
}

export class RateLimitError extends SyncError {
  constructor(message: string = 'Rate limit exceeded', details?: any) {
    super(message, 'RATE_LIMIT_ERROR', details);
    this.name = 'RateLimitError';
  }
}

// Type guards
export function isDBNode(obj: any): obj is DBNode {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    typeof obj.id === 'string' &&
    typeof obj.project_id === 'string' &&
    typeof obj.type === 'string' &&
    typeof obj.position === 'object' &&
    typeof obj.position.x === 'number' &&
    typeof obj.position.y === 'number' &&
    typeof obj.content === 'object'
  );
}

export function isDBEdge(obj: any): obj is DBEdge {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    typeof obj.id === 'string' &&
    typeof obj.project_id === 'string' &&
    typeof obj.source_node_id === 'string' &&
    typeof obj.target_node_id === 'string'
  );
}

export function isSyncSuccessResponse(res: SyncResponse): res is SyncSuccessResponse {
  return res.success === true && 'operations' in res;
}

export function isSyncErrorResponse(res: SyncResponse): res is SyncErrorResponse {
  return res.success === false && 'errors' in res && !('successfulOperations' in res);
}

export function isSyncPartialResponse(res: SyncResponse): res is SyncPartialResponse {
  return res.success === false && 'successfulOperations' in res && 'errors' in res;
}

// Helper type for converting ReactFlow nodes to DB nodes
export function toDBNode(
  node: ReactFlowNode,
  projectId: string
): Omit<DBNode, 'created_at' | 'updated_at' | 'version'> {
  return {
    id: node.id,
    project_id: projectId,
    type: node.type || 'default',
    position: node.position,
    content: {
      text: node.data?.text || '',
      color: node.data?.color,
      width: node.data?.width,
      height: node.data?.height,
      ...node.data
    }
  };
}

// Helper type for converting ReactFlow edges to DB edges
export function toDBEdge(
  edge: ReactFlowEdge,
  projectId: string
): Omit<DBEdge, 'created_at' | 'updated_at'> {
  return {
    id: edge.id,
    project_id: projectId,
    source_node_id: edge.source,
    target_node_id: edge.target,
    label: edge.data?.label
  };
}