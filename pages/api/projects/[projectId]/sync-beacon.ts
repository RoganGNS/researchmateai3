// File: /services/syncBeaconService.ts
// ============================================================================
// Sync Beacon Service - Handles real-time project synchronization
// ============================================================================

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { projectService } from '@/services/projectService';
import { auditService } from '@/services/auditService';
import { logger } from '@/lib/utils/logger';
import type { BeaconPayload } from '@/types/beacon';
import type { SyncResult, OperationError } from '@/types/beacon';

interface ProcessSyncParams {
  projectId: string;
  userId: string;
  payload: BeaconPayload;
  requestId: string;
  signal?: AbortSignal;
}

class SyncBeaconService {
  /**
   * Process synchronization request
   */
  async processSync({
    projectId,
    userId,
    payload,
    requestId,
    signal,
  }: ProcessSyncParams): Promise<SyncResult> {
    const operations: string[] = [];
    const errors: OperationError[] = [];
    
    try {
      // Verify project access
      const project = await projectService.verifyProjectAccess({
        projectId,
        userId,
        checkLocked: true,
      });
      
      if (!project) {
        return {
          success: false,
          status: 403,
          message: 'Access denied',
        };
      }
      
      if (project.locked) {
        return {
          success: false,
          status: 423,
          message: 'Project is locked',
        };
      }
      
      const supabase = getSupabaseAdmin();
      
      // Process node updates
      if (payload.updated_nodes && payload.updated_nodes.length > 0) {
        for (const node of payload.updated_nodes) {
          if (signal?.aborted) break;
          
          try {
            const { error } = await supabase
              .from('project_nodes')
              .update({
                position: node.position,
                content: node.content,
                updated_at: new Date().toISOString(),
              })
              .eq('id', node.id)
              .eq('project_id', projectId);
            
            if (error) {
              errors.push({
                operation: 'update_node',
                id: node.id,
                error: error.message,
              });
            } else {
              operations.push(`update_node:${node.id}`);
            }
          } catch (error) {
            errors.push({
              operation: 'update_node',
              id: node.id,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }
      }
      
      // Process node creation
      if (payload.created_nodes && payload.created_nodes.length > 0) {
        for (const node of payload.created_nodes) {
          if (signal?.aborted) break;
          
          try {
            const { error } = await supabase
              .from('project_nodes')
              .insert({
                id: node.id,
                project_id: projectId,
                type: node.type,
                position: node.position,
                content: node.content,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              });
            
            if (error) {
              errors.push({
                operation: 'create_node',
                id: node.id,
                error: error.message,
              });
            } else {
              operations.push(`create_node:${node.id}`);
            }
          } catch (error) {
            errors.push({
              operation: 'create_node',
              id: node.id,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }
      }
      
      // Process node deletion
      if (payload.deleted_node_ids && payload.deleted_node_ids.length > 0) {
        for (const nodeId of payload.deleted_node_ids) {
          if (signal?.aborted) break;
          
          try {
            const { error } = await supabase
              .from('project_nodes')
              .delete()
              .eq('id', nodeId)
              .eq('project_id', projectId);
            
            if (error) {
              errors.push({
                operation: 'delete_node',
                id: nodeId,
                error: error.message,
              });
            } else {
              operations.push(`delete_node:${nodeId}`);
            }
          } catch (error) {
            errors.push({
              operation: 'delete_node',
              id: nodeId,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }
      }
      
      // Process edge creation
      if (payload.created_edges && payload.created_edges.length > 0) {
        for (const edge of payload.created_edges) {
          if (signal?.aborted) break;
          
          try {
            const { error } = await supabase
              .from('project_edges')
              .insert({
                id: edge.id,
                project_id: projectId,
                source_node_id: edge.source_node_id,
                target_node_id: edge.target_node_id,
                label: edge.label,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              });
            
            if (error) {
              errors.push({
                operation: 'create_edge',
                id: edge.id,
                error: error.message,
              });
            } else {
              operations.push(`create_edge:${edge.id}`);
            }
          } catch (error) {
            errors.push({
              operation: 'create_edge',
              id: edge.id,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }
      }
      
      // Process edge deletion
      if (payload.deleted_edge_ids && payload.deleted_edge_ids.length > 0) {
        for (const edgeId of payload.deleted_edge_ids) {
          if (signal?.aborted) break;
          
          try {
            const { error } = await supabase
              .from('project_edges')
              .delete()
              .eq('id', edgeId)
              .eq('project_id', projectId);
            
            if (error) {
              errors.push({
                operation: 'delete_edge',
                id: edgeId,
                error: error.message,
              });
            } else {
              operations.push(`delete_edge:${edgeId}`);
            }
          } catch (error) {
            errors.push({
              operation: 'delete_edge',
              id: edgeId,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }
      }
      
      // Update project version
      if (operations.length > 0) {
        const versionResult = await projectService.updateProjectVersion({
          projectId,
          userId,
          expectedVersion: project.version,
        });
        
        if (versionResult.success) {
          operations.push('update_version');
        } else {
          errors.push({
            operation: 'update_version',
            error: versionResult.error || 'Version update failed',
          });
        }
      }
      
      // Log audit
      await auditService.log({
        userId,
        projectId,
        action: 'sync_beacon',
        details: {
          operations,
          errors,
          requestId,
        },
      });
      
      // Return result
      const success = operations.length > 0 && errors.length === 0;
      
      return {
        success,
        status: success ? 200 : (errors.length > 0 && operations.length > 0 ? 207 : 400),
        message: success ? 'Sync completed' : 'Sync failed',
        operations,
        errors: errors.length > 0 ? errors : undefined,
        version: project.version + 1,
        updatedAt: new Date().toISOString(),
      };
      
    } catch (error) {
      logger.error('Sync beacon service error', {
        error,
        projectId,
        userId,
        requestId,
      });
      
      return {
        success: false,
        status: 500,
        message: 'Internal error during sync',
        errors: [{
          operation: 'sync',
          error: error instanceof Error ? error.message : 'Unknown error',
        }],
      };
    }
  }
}

export const syncBeaconService = new SyncBeaconService();