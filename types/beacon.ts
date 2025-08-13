// File: /types/beacon.ts
import type { z } from 'zod';
import type { 
  BeaconPayloadSchema, 
  NodeDataSchema, 
  EdgeDataSchema,
  PositionSchema,
  ContentSchema 
} from '@/schemas/beacon';

// Export inferred types from schemas
export type Position = z.infer<typeof PositionSchema>;
export type Content = z.infer<typeof ContentSchema>;
export type NodeData = z.infer<typeof NodeDataSchema>;
export type EdgeData = z.infer<typeof EdgeDataSchema>;
export type BeaconPayload = z.infer<typeof BeaconPayloadSchema>;

/**
 * Operation error tracking
 */
export interface OperationError {
  operation: string;
  id?: string;
  error: string;
}

/**
 * Sync operation result
 */
export interface SyncResult {
  success: boolean;
  status: number;
  message?: string;
  operations?: string[];
  errors?: OperationError[];
  version?: number;
  updatedAt?: string;
}