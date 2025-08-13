// File: /pages/api/projects/[projectId]/sync.ts
// ============================================================================
import { NextApiRequest, NextApiResponse } from 'next';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { nanoid } from 'nanoid';

// ============================================================================
// Request validation schemas with Zod

const NodePositionSchema = z.object({
  x: z.number(),
  y: z.number()
});

const NodeContentSchema = z.object({
  text: z.string().optional(),
  color: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional()
}).strict(); // Reject unknown fields

const NodeUpdateSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  position: NodePositionSchema,
  content: NodeContentSchema
}).strict();

const NodeCreateSchema = z.object({
  id: z.string().min(1),
  project_id: z.string().min(1),
  type: z.string().min(1),
  position: NodePositionSchema,
  content: NodeContentSchema
}).strict();

const EdgeCreateSchema = z.object({
  id: z.string().min(1),
  project_id: z.string().min(1),
  source_node_id: z.string().min(1),
  target_node_id: z.string().min(1)
}).strict();

const EdgeUpdateSchema = z.object({
  id: z.string().min(1),
  type: z.string().optional(),
  data: z.record(z.string(), z.any()).optional(),
  label: z.string().optional()
}).strict();

const SyncRequestSchema = z.object({
  updatedNodes: z.array(NodeUpdateSchema).optional(),
  createdNodes: z.array(NodeCreateSchema).optional(),
  deletedNodeIds: z.array(z.string().min(1)).optional(),
  updatedEdges: z.array(EdgeUpdateSchema).optional(),
  createdEdges: z.array(EdgeCreateSchema).optional(),
  deletedEdgeIds: z.array(z.string().min(1)).optional()
}).strict();

// ============================================================================
// Types
type SyncRequest = z.infer<typeof SyncRequestSchema>;
type NodeUpdate = z.infer<typeof NodeUpdateSchema>;
type NodeCreate = z.infer<typeof NodeCreateSchema>;
type EdgeCreate = z.infer<typeof EdgeCreateSchema>;
type EdgeUpdate = z.infer<typeof EdgeUpdateSchema>;

interface OperationResult {
  operation: string;
  count: number;
  errors?: Array<{ id: string; error: string }>;
}

interface ApiResponse {
  success: boolean;
  message?: string;
  operations?: OperationResult[];
  errors?: string[];
  timestamp?: string;
  requestId?: string;
  version?: number;
}

// Custom error class for auth errors
class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

// ============================================================================
// Environment configuration

const getSupabaseConfig = () => {
  // Use server-specific env vars, not NEXT_PUBLIC
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return { supabaseUrl, supabaseServiceKey };
};

// ============================================================================
// Supabase client management

let supabaseInstance: SupabaseClient | null = null;

function getServerSupabaseClient(): SupabaseClient {
  if (!supabaseInstance) {
    const { supabaseUrl, supabaseServiceKey } = getSupabaseConfig();
    supabaseInstance = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  return supabaseInstance;
}

// ============================================================================
// Authentication

async function getAuthenticatedUser(req: NextApiRequest, supabase: SupabaseClient) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    throw new AuthError('No authorization token provided');
  }

  const { data: { user }, error } = await supabase.auth.getUser(token);
  
  if (error || !user) {
    throw new AuthError('Invalid or expired token');
  }

  return user;
}

// ============================================================================
// Generic RPC executor with error handling

interface RpcOperation<T extends { id?: string }> {
  name: string;
  items: T[];
  mapper: (item: T) => Record<string, any>;
}

async function executeRpcOperations<T extends { id?: string }>(
  supabase: SupabaseClient,
  operation: RpcOperation<T>
): Promise<OperationResult> {
  const { name, items, mapper } = operation;
  
  if (!items || items.length === 0) {
    return { operation: name, count: 0 };
  }

  const errors: Array<{ id: string; error: string }> = [];
  let successCount = 0;

  // Execute in parallel for better performance
  const results = await Promise.allSettled(
    items.map(async (item) => {
      const params = mapper(item);
      const { error } = await supabase.rpc(name, params);
      
      if (error) {
        const itemId = item.id || 'unknown';
        errors.push({ id: itemId, error: error.message });
        throw error;
      }
      
      return item;
    })
  );

  // Count successes
  results.forEach((result) => {
    if (result.status === 'fulfilled') {
      successCount++;
    }
  });

  return {
    operation: name,
    count: successCount,
    ...(errors.length > 0 && { errors })
  };
}

// ============================================================================
// Main handler

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  const requestId = req.headers['x-request-id'] as string || nanoid();
  const startTime = Date.now();

  // Set response headers
  res.setHeader('X-Request-ID', requestId);

  // Only allow PATCH method
  if (req.method !== 'PATCH') {
    return res.status(405).json({
      success: false,
      message: 'Method not allowed',
      requestId
    });
  }

  const supabase = getServerSupabaseClient();

  try {
    // Authenticate user
    let user;
    try {
      user = await getAuthenticatedUser(req, supabase);
    } catch (error) {
      if (error instanceof AuthError) {
        return res.status(401).json({
          success: false,
          message: error.message,
          requestId
        });
      }
      throw error;
    }

    // Validate project ID
    const { projectId } = req.query;
    if (!projectId || typeof projectId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid project ID',
        requestId
      });
    }

    // Validate request body
const validation = SyncRequestSchema.safeParse(req.body);
if (!validation.success) {
  // 使用 issues 而不是 errors
  const formattedErrors = validation.error.issues.map(issue => {
    // issue.path 是 (string | number)[] 类型
    const pathString = issue.path.length > 0 
      ? issue.path.map(segment => String(segment)).join('.') 
      : 'root';
    return `${pathString}: ${issue.message}`;
  });

  return res.status(400).json({
    success: false,
    message: 'Invalid request payload',
    errors: formattedErrors,
    requestId
  });
}

    const body = validation.data;

    // Verify project ownership
    const { data: project, error: projectError } = await supabase
      .from('projects')
      .select('id, user_id, version')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found or access denied',
        requestId
      });
    }

    // Log the sync operation
    console.log(`[${requestId}] Sync operation for project ${projectId} by user ${user.id}`);

    // Execute operations in parallel groups for better performance
    const operations: OperationResult[] = [];

    // Group 1: Node operations
    const nodeOperations = await Promise.all([
      // Update nodes
      executeRpcOperations<NodeUpdate>(supabase, {
        name: 'update_project_node',
        items: body.updatedNodes || [],
        mapper: (node) => ({
          node_id: node.id,
          node_type: node.type,
          node_position: node.position,
          node_content: node.content,
          p_project_id: projectId,
          p_user_id: user.id
        })
      }),

      // Create nodes
      executeRpcOperations<NodeCreate>(supabase, {
        name: 'create_project_node',
        items: body.createdNodes || [],
        mapper: (node) => ({
          node_id: node.id,
          node_type: node.type,
          node_position: node.position,
          node_content: node.content,
          p_project_id: projectId,
          p_user_id: user.id
        })
      }),

      // Delete nodes
      executeRpcOperations<{ id: string }>(supabase, {
        name: 'delete_project_node',
        items: (body.deletedNodeIds || []).map(id => ({ id })),
        mapper: (item) => ({
          node_id: item.id,
          p_project_id: projectId,
          p_user_id: user.id
        })
      })
    ]);

    operations.push(...nodeOperations);

    // Group 2: Edge operations (after nodes to ensure referential integrity)
    const edgeOperations = await Promise.all([
      // Update edges
      executeRpcOperations<EdgeUpdate>(supabase, {
        name: 'update_project_edge',
        items: body.updatedEdges || [],
        mapper: (edge) => ({
          edge_id: edge.id,
          edge_type: edge.type,
          edge_data: edge.data,
          edge_label: edge.label,
          p_project_id: projectId,
          p_user_id: user.id
        })
      }),

      // Create edges
      executeRpcOperations<EdgeCreate>(supabase, {
        name: 'create_project_edge',
        items: body.createdEdges || [],
        mapper: (edge) => ({
          edge_id: edge.id,
          p_source_node_id: edge.source_node_id,
          p_target_node_id: edge.target_node_id,
          p_project_id: projectId,
          p_user_id: user.id
        })
      }),

      // Delete edges
      executeRpcOperations<{ id: string }>(supabase, {
        name: 'delete_project_edge',
        items: (body.deletedEdgeIds || []).map(id => ({ id })),
        mapper: (item) => ({
          edge_id: item.id,
          p_project_id: projectId,
          p_user_id: user.id
        })
      })
    ]);

    operations.push(...edgeOperations);

    // Update project timestamp and version
    const newVersion = (project.version || 0) + 1;
    const { error: timestampError } = await supabase.rpc('update_project_timestamp', {
      p_project_id: projectId,
      p_user_id: user.id
    });

    if (timestampError) {
      console.error(`[${requestId}] Failed to update project timestamp:`, timestampError);
    }

    // Check if any operations had errors
    const hasErrors = operations.some(op => op.errors && op.errors.length > 0);
    const totalErrors = operations.reduce((sum, op) => sum + (op.errors?.length || 0), 0);
    const totalSuccess = operations.reduce((sum, op) => sum + op.count, 0);

    // Log operation summary
    const duration = Date.now() - startTime;
    console.log(`[${requestId}] Sync completed in ${duration}ms - Success: ${totalSuccess}, Errors: ${totalErrors}`);

    // Return appropriate response
    if (hasErrors) {
      return res.status(207).json({ // 207 Multi-Status
        success: false,
        message: `Partial sync completed with ${totalErrors} errors`,
        operations: operations.filter(op => op.count > 0 || (op.errors && op.errors.length > 0)),
        timestamp: new Date().toISOString(),
        requestId,
        version: newVersion
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Canvas synced successfully',
      operations: operations.filter(op => op.count > 0),
      timestamp: new Date().toISOString(),
      requestId,
      version: newVersion
    });

  } catch (error) {
    console.error(`[${requestId}] Sync API error:`, error);
    
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Internal server error',
      requestId
    });
  }
}