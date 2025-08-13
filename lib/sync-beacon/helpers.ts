// File: /lib/sync-beacon/helpers.ts
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import crypto from 'crypto';

// Comprehensive validation schemas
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
  bearerToken: z.string().optional(),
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

// Unified response format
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

// Error tracking
export interface OperationError {
  operation: string;
  id?: string;
  error: string;
}

// Authentication error class
export class AuthError extends Error {
  constructor(message: string = 'Authentication failed') {
    super(message);
    this.name = 'AuthError';
  }
}

// Generate request ID for tracking
export function generateRequestId(): string {
  return crypto.randomUUID();
}

// CSRF Token Management
const CSRF_TOKEN_EXPIRY = 3600000; // 1 hour

export async function generateCsrfToken(
  supabase: SupabaseClient,
  userId: string
): Promise<string> {
  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + CSRF_TOKEN_EXPIRY);
  
  await supabase.from('csrf_tokens').insert({
    user_id: userId,
    token,
    expires_at: expiresAt.toISOString(),
    used: false
  });
  
  return token;
}

export async function validateAndConsumeCsrfToken(
  supabase: SupabaseClient,
  userId: string,
  token: string
): Promise<boolean> {
  if (!token) return false;
  
  try {
    // Use RPC for atomic validation and consumption
    const { data, error } = await supabase.rpc('validate_csrf_token', {
      p_user_id: userId,
      p_token: token
    });
    
    if (error) {
      console.error('CSRF validation error:', error);
      return false;
    }
    
    return data === true;
  } catch (error) {
    console.error('CSRF validation exception:', error);
    return false;
  }
}

// Audit logging function
export async function logAuditEvent(
  supabase: SupabaseClient,
  userId: string,
  projectId: string,
  action: string,
  details: any,
  requestId: string
): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      user_id: userId,
      project_id: projectId,
      action,
      details,
      request_id: requestId,
      created_at: new Date().toISOString(),
      ip_address: details.ip || 'beacon-api'
    });
  } catch (error) {
    console.error(`[${requestId}] Audit log failed:`, error);
    // Don't fail the main operation if audit fails
  }
}

// Batch operation options
export interface BatchOperationOptions {
  onConflict?: string | string[];
  ignoreDuplicates?: boolean;
}

// Enhanced batch insert with conflict handling
export async function batchInsert<T extends Record<string, any>>(
  supabase: SupabaseClient,
  table: string,
  records: T[],
  requestId: string,
  options?: BatchOperationOptions
): Promise<{ success: boolean; error?: string; count?: number }> {
  if (records.length === 0) return { success: true, count: 0 };
  
  try {
    let query = supabase.from(table).insert(records);
    
    // Handle upsert if onConflict is specified
    if (options?.onConflict) {
      query = supabase.from(table).upsert(records, {
        onConflict: Array.isArray(options.onConflict) 
          ? options.onConflict.join(',') 
          : options.onConflict,
        ignoreDuplicates: options.ignoreDuplicates
      });
    }
    
    const result = await query.select('id');
    
    if (result.error) {
      console.error(`[${requestId}] Batch insert to ${table} failed:`, result.error);
      return { success: false, error: result.error.message };
    }
    
    return { success: true, count: result.data?.length || records.length };
  } catch (error) {
    console.error(`[${requestId}] Batch insert to ${table} exception:`, error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Batch update operation
export async function batchUpdate<T extends Record<string, any>>(
  supabase: SupabaseClient,
  table: string,
  records: T[],
  projectId: string,
  requestId: string
): Promise<{ success: boolean; error?: string; count?: number }> {
  if (records.length === 0) return { success: true, count: 0 };
  
  try {
    // Use upsert for batch updates with conflict on id
    const result = await supabase
      .from(table)
      .upsert(
        records.map(record => ({
          ...record,
          updated_at: new Date().toISOString()
        })),
        { 
          onConflict: 'id',
          ignoreDuplicates: false 
        }
      )
      .eq('project_id', projectId)
      .select('id');
    
    if (result.error) {
      console.error(`[${requestId}] Batch update to ${table} failed:`, result.error);
      return { success: false, error: result.error.message };
    }
    
    return { success: true, count: result.data?.length || 0 };
  } catch (error) {
    console.error(`[${requestId}] Batch update to ${table} exception:`, error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Ensure project ownership for multiple records
export async function ensureProjectOwnership(
  supabase: SupabaseClient,
  table: string,
  ids: string[],
  projectId: string,
  requestId: string
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  
  try {
    // Use RPC for better performance with large ID lists
    const { data, error } = await supabase.rpc(`validate_${table}_ownership`, {
      p_ids: ids,
      p_project_id: projectId
    });
    
    if (error) {
      // Fallback to regular query if RPC doesn't exist
      const query = await supabase
        .from(table)
        .select('id')
        .in('id', ids)
        .eq('project_id', projectId);
      
      if (query.error) {
        console.error(`[${requestId}] Failed to verify ${table} ownership:`, query.error);
        return new Set();
      }
      
      return new Set(query.data?.map(item => item.id) || []);
    }
    
    return new Set(data || []);
  } catch (error) {
    console.error(`[${requestId}] Exception verifying ${table} ownership:`, error);
    return new Set();
  }
}

// Atomic project version update
export async function updateProjectVersion(
  supabase: SupabaseClient,
  projectId: string,
  userId: string,
  expectedVersion: number,
  requestId: string
): Promise<{ success: boolean; newVersion?: number; error?: string }> {
  try {
    // Use RPC for atomic version increment
    const { data, error } = await supabase.rpc('increment_project_version', {
      p_project_id: projectId,
      p_user_id: userId,
      p_expected_version: expectedVersion
    });
    
    if (error) {
      console.error(`[${requestId}] Version update failed:`, error);
      
      // Check if it's a version conflict
      if (error.code === '40001' || error.message.includes('conflict')) {
        return { success: false, error: 'Version conflict - please refresh and retry' };
      }
      
      return { success: false, error: error.message };
    }
    
    return { success: true, newVersion: data };
  } catch (error) {
    console.error(`[${requestId}] Version update exception:`, error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

// Execute sync operations in a transaction
export async function executeSyncTransaction(
  supabase: SupabaseClient,
  operations: {
    createdNodes?: NodeData[];
    updatedNodes?: NodeData[];
    deletedNodeIds?: string[];
    createdEdges?: EdgeData[];
    deletedEdgeIds?: string[];
  },
  projectId: string,
  userId: string,
  currentVersion: number,
  requestId: string
): Promise<{
  success: boolean;
  newVersion?: number;
  errors: OperationError[];
  successfulOps: string[];
}> {
  try {
    // Call RPC that handles all operations in a single transaction
    const { data, error } = await supabase.rpc('execute_sync_transaction', {
      p_project_id: projectId,
      p_user_id: userId,
      p_current_version: currentVersion,
      p_created_nodes: operations.createdNodes || [],
      p_updated_nodes: operations.updatedNodes || [],
      p_deleted_node_ids: operations.deletedNodeIds || [],
      p_created_edges: operations.createdEdges || [],
      p_deleted_edge_ids: operations.deletedEdgeIds || []
    });
    
    if (error) {
      console.error(`[${requestId}] Transaction failed:`, error);
      return {
        success: false,
        errors: [{ operation: 'TRANSACTION', error: error.message }],
        successfulOps: []
      };
    }
    
    return {
      success: true,
      newVersion: data.new_version,
      errors: [],
      successfulOps: data.operations || []
    };
  } catch (error) {
    console.error(`[${requestId}] Transaction exception:`, error);
    return {
      success: false,
      errors: [{ 
        operation: 'TRANSACTION', 
        error: error instanceof Error ? error.message : 'Unknown error' 
      }],
      successfulOps: []
    };
  }
}