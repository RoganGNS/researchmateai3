// File: /services/syncBeaconService.ts
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/lib/utils/logger';
import type { BeaconPayload, SyncResult, OperationError, NodeData, EdgeData } from '@/types/beacon';
import { auditService } from './auditService';
import { projectService } from './projectService';

// Type definitions for service method parameters
interface CreateNodesParams {
  supabase: SupabaseClient;
  projectId: string;
  nodes: NodeData[];
  requestId: string;
  signal?: AbortSignal;
}

interface UpdateNodesParams {
  supabase: SupabaseClient;
  projectId: string;
  nodes: NodeData[];
  requestId: string;
  signal?: AbortSignal;
}

interface DeleteNodesParams {
  supabase: SupabaseClient;
  projectId: string;
  nodeIds: string[];
  requestId: string;
  signal?: AbortSignal;
}

interface CreateEdgesParams {
  supabase: SupabaseClient;
  projectId: string;
  edges: EdgeData[];
  requestId: string;
  signal?: AbortSignal;
}

interface DeleteEdgesParams {
  supabase: SupabaseClient;
  projectId: string;
  edgeIds: string[];
  requestId: string;
  signal?: AbortSignal;
}

interface ProcessSyncParams {
  projectId: string;
  userId: string;
  payload: BeaconPayload;
  requestId: string;
  signal?: AbortSignal;
}

interface ExecuteOperationsParams {
  supabase: SupabaseClient;
  projectId: string;
  payload: BeaconPayload;
  requestId: string;
  signal?: AbortSignal;
}

interface ExecuteOperationsResult {
  operations: string[];
  errors: OperationError[];
}

/**
 * Service layer for processing sync beacon operations
 * Handles the business logic for synchronizing project data
 */
class SyncBeaconService {
  /**
   * Process a sync beacon request
   */
  async processSync({
    projectId,
    userId,
    payload,
    requestId,
    signal,
  }: ProcessSyncParams): Promise<SyncResult> {
    const supabase = getSupabaseAdmin();
    const childLogger = logger.child({ requestId, projectId, userId });
    
    try {
      // Check for early cancellation
      if (signal?.aborted) {
        return {
          success: false,
          status: 499,
          message: 'Request cancelled',
        };
      }

      // Verify project access and get current version
      const projectData = await projectService.verifyProjectAccess({
        projectId,
        userId,
        checkLocked: true,
      });
      
      if (!projectData) {
        await this.logAccessDenied({ projectId, userId, requestId });
        return {
          success: false,
          status: 403,
          message: 'Access denied',
        };
      }
      
      if (projectData.locked) {
        return {
          success: false,
          status: 423,
          message: 'Project is locked',
        };
      }

      // Execute operations and collect results
      const { operations, errors } = await this.executeOperations({
        supabase,
        projectId,
        payload,
        requestId,
        signal,
      });

      // Update project version and audit in parallel if any operations succeeded
      let newVersion = projectData.version;
      if (operations.length > 0) {
        const [versionResult, _auditResult] = await Promise.all([
          projectService.updateProjectVersion({
            projectId,
            userId,
            expectedVersion: projectData.version,
          }),
          auditService.log({
            userId,
            projectId,
            action: 'SYNC_BEACON_COMPLETED',
            details: {
              operations,
              errorCount: errors.length,
              payload: this.getPayloadSummary(payload),
            },
            requestId,
          }),
        ]);
        
        if (versionResult.success && versionResult.newVersion) {
          newVersion = versionResult.newVersion;
        } else {
          errors.push({
            operation: 'UPDATE_VERSION',
            error: versionResult.error || 'Version conflict',
          });
        }
      }

      // Determine response
      if (errors.length > 0 && operations.length > 0) {
        return {
          success: false,
          status: 207,
          message: 'Partial sync completed',
          operations,
          errors,
          version: newVersion,
          updatedAt: new Date().toISOString(),
        };
      } else if (errors.length > 0) {
        return {
          success: false,
          status: 400,
          message: 'Sync failed',
          errors,
        };
      }
      
      return {
        success: true,
        status: 200,
        message: 'Sync completed successfully',
        operations,
        version: newVersion,
        updatedAt: new Date().toISOString(),
      };
      
    } catch (error) {
      childLogger.error('Sync operation failed', { error });
      
      return {
        success: false,
        status: 500,
        message: 'Internal error during sync',
      };
    }
  }

  /**
   * Execute sync operations in a transaction-like manner
   */
  private async executeOperations({
    supabase,
    projectId,
    payload,
    requestId,
    signal,
  }: ExecuteOperationsParams): Promise<ExecuteOperationsResult> {
    const errors: OperationError[] = [];
    const operations: string[] = [];

    // Process node operations
    if (payload.created_nodes?.length) {
      const result = await this.createNodes({
        supabase,
        projectId,
        nodes: payload.created_nodes,
        requestId,
        signal,
      });
      operations.push(...result.operations);
      errors.push(...result.errors);
    }
    
    if (payload.updated_nodes?.length) {
      const result = await this.updateNodes({
        supabase,
        projectId,
        nodes: payload.updated_nodes,
        requestId,
        signal,
      });
      operations.push(...result.operations);
      errors.push(...result.errors);
    }
    
    if (payload.deleted_node_ids?.length) {
      const result = await this.deleteNodes({
        supabase,
        projectId,
        nodeIds: payload.deleted_node_ids,
        requestId,
        signal,
      });
      operations.push(...result.operations);
      errors.push(...result.errors);
    }
    
    // Process edge operations
    if (payload.created_edges?.length) {
      const result = await this.createEdges({
        supabase,
        projectId,
        edges: payload.created_edges,
        requestId,
        signal,
      });
      operations.push(...result.operations);
      errors.push(...result.errors);
    }
    
    if (payload.deleted_edge_ids?.length) {
      const result = await this.deleteEdges({
        supabase,
        projectId,
        edgeIds: payload.deleted_edge_ids,
        requestId,
        signal,
      });
      operations.push(...result.operations);
      errors.push(...result.errors);
    }

    return { operations, errors };
  }

  /**
   * Batch create nodes
   */
  private async createNodes({
    supabase,
    projectId,
    nodes,
    requestId,
    signal,
  }: CreateNodesParams): Promise<ExecuteOperationsResult> {
    const errors: OperationError[] = [];
    const operations: string[] = [];

    if (signal?.aborted) {
      return { operations, errors };
    }

    // Validate all nodes belong to this project
    const invalidNodes = nodes.filter(node => node.project_id !== projectId);
    
    if (invalidNodes.length > 0) {
      errors.push({
        operation: 'CREATE_NODES',
        error: `${invalidNodes.length} nodes have invalid project_id`,
      });
      return { operations, errors };
    }

    try {
      // Batch insert for better performance
      const { error } = await supabase
        .from('nodes')
        .insert(nodes.map(node => ({
          ...node,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })));

      if (error) {
        errors.push({
          operation: 'CREATE_NODES',
          error: error.message,
        });
      } else {
        operations.push(`Created ${nodes.length} nodes`);
      }
    } catch (error) {
      errors.push({
        operation: 'CREATE_NODES',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return { operations, errors };
  }

  /**
   * Update nodes with batch processing
   */
  private async updateNodes({
    supabase,
    projectId,
    nodes,
    requestId,
    signal,
  }: UpdateNodesParams): Promise<ExecuteOperationsResult> {
    const errors: OperationError[] = [];
    const operations: string[] = [];

    if (signal?.aborted || nodes.length === 0) {
      return { operations, errors };
    }

    // Batch update in chunks for better performance
    const BATCH_SIZE = 50;
    let successCount = 0;

    for (let i = 0; i < nodes.length; i += BATCH_SIZE) {
      if (signal?.aborted) {
        break;
      }

      const batch = nodes.slice(i, i + BATCH_SIZE);
      
      // Use Promise.all for parallel updates within batch
      const results = await Promise.all(
        batch.map(async (node) => {
          try {
            const { error } = await supabase
              .from('nodes')
              .update({
                type: node.type,
                position: node.position,
                content: node.content,
                updated_at: new Date().toISOString(),
              })
              .eq('id', node.id)
              .eq('project_id', projectId);

            if (error) {
              return { success: false, nodeId: node.id, error: error.message };
            }
            return { success: true, nodeId: node.id };
          } catch (error) {
            return { 
              success: false, 
              nodeId: node.id, 
              error: error instanceof Error ? error.message : 'Unknown error' 
            };
          }
        })
      );

      // Process results
      results.forEach(result => {
        if (result.success) {
          successCount++;
        } else {
          errors.push({
            operation: 'UPDATE_NODE',
            id: result.nodeId,
            error: result.error || 'Update failed',
          });
        }
      });
    }

    if (successCount > 0) {
      operations.push(`Updated ${successCount} nodes`);
    }

    return { operations, errors };
  }

  /**
   * Delete nodes with cascade handling
   */
  private async deleteNodes({
    supabase,
    projectId,
    nodeIds,
    requestId,
    signal,
  }: DeleteNodesParams): Promise<ExecuteOperationsResult> {
    const errors: OperationError[] = [];
    const operations: string[] = [];

    if (signal?.aborted || nodeIds.length === 0) {
      return { operations, errors };
    }

    try {
      // Delete dependent edges first (cascade)
      await supabase
        .from('edges')
        .delete()
        .or(`source_node_id.in.(${nodeIds.join(',')}),target_node_id.in.(${nodeIds.join(',')})`)
        .eq('project_id', projectId);

      // Delete nodes
      const { error } = await supabase
        .from('nodes')
        .delete()
        .in('id', nodeIds)
        .eq('project_id', projectId);

      if (error) {
        errors.push({
          operation: 'DELETE_NODES',
          error: error.message,
        });
      } else {
        operations.push(`Deleted ${nodeIds.length} nodes`);
      }
    } catch (error) {
      errors.push({
        operation: 'DELETE_NODES',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return { operations, errors };
  }

  /**
   * Create edges with validation
   */
  private async createEdges({
    supabase,
    projectId,
    edges,
    requestId,
    signal,
  }: CreateEdgesParams): Promise<ExecuteOperationsResult> {
    const errors: OperationError[] = [];
    const operations: string[] = [];

    if (signal?.aborted || edges.length === 0) {
      return { operations, errors };
    }

    try {
      // Verify all node references exist
      const nodeIds = new Set([
        ...edges.map(e => e.source_node_id),
        ...edges.map(e => e.target_node_id),
      ]);

      const { data: existingNodes } = await supabase
        .from('nodes')
        .select('id')
        .in('id', Array.from(nodeIds))
        .eq('project_id', projectId);

      const existingNodeIds = new Set(existingNodes?.map(n => n.id) || []);
      
      const validEdges = edges.filter(edge =>
        existingNodeIds.has(edge.source_node_id) &&
        existingNodeIds.has(edge.target_node_id) &&
        edge.project_id === projectId
      );

      if (validEdges.length > 0) {
        // Batch insert
        const { error } = await supabase
          .from('edges')
          .insert(validEdges.map(edge => ({
            ...edge,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })));

        if (error) {
          errors.push({
            operation: 'CREATE_EDGES',
            error: error.message,
          });
        } else {
          operations.push(`Created ${validEdges.length} edges`);
        }
      }

      const invalidCount = edges.length - validEdges.length;
      if (invalidCount > 0) {
        errors.push({
          operation: 'CREATE_EDGES',
          error: `${invalidCount} edges have invalid node references`,
        });
      }
    } catch (error) {
      errors.push({
        operation: 'CREATE_EDGES',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return { operations, errors };
  }

  /**
   * Delete edges
   */
  private async deleteEdges({
    supabase,
    projectId,
    edgeIds,
    requestId,
    signal,
  }: DeleteEdgesParams): Promise<ExecuteOperationsResult> {
    const errors: OperationError[] = [];
    const operations: string[] = [];

    if (signal?.aborted || edgeIds.length === 0) {
      return { operations, errors };
    }

    try {
      const { error } = await supabase
        .from('edges')
        .delete()
        .in('id', edgeIds)
        .eq('project_id', projectId);

      if (error) {
        errors.push({
          operation: 'DELETE_EDGES',
          error: error.message,
        });
      } else {
        operations.push(`Deleted ${edgeIds.length} edges`);
      }
    } catch (error) {
      errors.push({
        operation: 'DELETE_EDGES',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    return { operations, errors };
  }

  /**
   * Get summary of payload for logging
   */
  private getPayloadSummary(payload: BeaconPayload): Record<string, number> {
    return {
      createdNodes: payload.created_nodes?.length || 0,
      updatedNodes: payload.updated_nodes?.length || 0,
      deletedNodes: payload.deleted_node_ids?.length || 0,
      createdEdges: payload.created_edges?.length || 0,
      deletedEdges: payload.deleted_edge_ids?.length || 0,
    };
  }

  /**
   * Log access denied event
   */
  private async logAccessDenied({
    projectId,
    userId,
    requestId,
  }: {
    projectId: string;
    userId: string;
    requestId: string;
  }): Promise<void> {
    await auditService.log({
      userId,
      projectId,
      action: 'SYNC_BEACON_ACCESS_DENIED',
      details: {},
      requestId,
    });
  }
}

export const syncBeaconService = new SyncBeaconService();