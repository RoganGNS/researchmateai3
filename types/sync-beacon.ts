// File: /types/sync-beacon.ts

import { z } from 'zod';

// Validation schemas
export const PositionSchema = z.object({
  x: z.number(),
  y: z.number()
});

export const ContentSchema = z.object({
  text: z.string().optional(),
  color: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional()
});

export const NodeDataSchema = z.object({
  id: z.string().uuid(),
  project_id: z.string().uuid(),
  type: z.string().min(1).max(50),
  position: PositionSchema,
  content: ContentSchema
});

export const EdgeDataSchema = z.object({
  id: z.string().uuid(),
  project_id: z.string().uuid(),
  source_node_id: z.string().uuid(),
  target_node_id: z.string().uuid(),
  label: z.string().optional()
});

export const BeaconPayloadSchema = z.object({
  projectId: z.string().uuid(),
  token: z.string().optional(),
  csrfToken: z.string().optional(),
  updatedNodes: z.array(NodeDataSchema).optional(),
  createdNodes: z.array(NodeDataSchema).optional(),
  deletedNodeIds: z.array(z.string().uuid()).optional(),
  createdEdges: z.array(EdgeDataSchema).optional(),
  deletedEdgeIds: z.array(z.string().uuid()).optional()
});

// Type definitions
export type BeaconPayload = z.infer<typeof BeaconPayloadSchema>;
export type NodeData = z.infer<typeof NodeDataSchema>;
export type EdgeData = z.infer<typeof EdgeDataSchema>;
export type Position = z.infer<typeof PositionSchema>;
export type Content = z.infer<typeof ContentSchema>;

// Database types
export interface ProjectData {
  id: string;
  user_id: string;
  version: number;
  locked: boolean;
}

// API response types
export interface SyncResponse {
  requestId: string;
  success: boolean;
  status: number;
  message?: string;
  operations?: string[];
  errors?: OperationError[];
  version?: number;
  updatedAt?: string;
  duration: number;
}

export interface OperationError {
  operation: string;
  id?: string;
  error: string;
}

export interface RateLimitResult {
  allowed: boolean;
  resetAt: number;
  remaining?: number;
  limit?: number;
}

// Custom error classes
export class AuthError extends Error {
  constructor(message: string = 'Authentication failed') {
    super(message);
    this.name = 'AuthError';
  }
}

export class VersionConflictError extends Error {
  constructor(message: string = 'Version conflict detected') {
    super(message);
    this.name = 'VersionConflictError';
  }
}

export class RateLimitError extends Error {
  constructor(public resetAt: number) {
    super('Rate limit exceeded');
    this.name = 'RateLimitError';
  }
}