// File: /services/projectService.ts
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { logger } from '@/lib/utils/logger';

interface ProjectData {
  id: string;
  user_id: string;
  version: number;
  locked: boolean;
}

interface VerifyProjectAccessParams {
  projectId: string;
  userId: string;
  checkLocked?: boolean;
}

interface UpdateProjectVersionParams {
  projectId: string;
  userId: string;
  expectedVersion: number;
}

interface UpdateProjectVersionResult {
  success: boolean;
  newVersion?: number;
  error?: string;
}

class ProjectService {
  async verifyProjectAccess({
    projectId,
    userId,
    checkLocked = false,
  }: VerifyProjectAccessParams): Promise<ProjectData | null> {
    try {
      const supabase = getSupabaseAdmin();
      
      const { data, error } = await supabase
        .from('projects')
        .select('id, user_id, version, locked')
        .eq('id', projectId)
        .eq('user_id', userId)
        .single();
      
      if (error || !data) {
        return null;
      }
      
      return data as ProjectData;
    } catch (error) {
      logger.error('Failed to verify project access', {
        error,
        projectId,
        userId,
      });
      return null;
    }
  }
  
  async updateProjectVersion({
    projectId,
    userId,
    expectedVersion,
  }: UpdateProjectVersionParams): Promise<UpdateProjectVersionResult> {
    try {
      const supabase = getSupabaseAdmin();
      
      // Try atomic update with optimistic locking
      const { data, error } = await supabase
        .from('projects')
        .update({
          version: expectedVersion + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', projectId)
        .eq('user_id', userId)
        .eq('version', expectedVersion)
        .select('version')
        .single();
      
      if (error || !data) {
        return {
          success: false,
          error: error?.message || 'Version conflict',
        };
      }
      
      return {
        success: true,
        newVersion: data.version,
      };
    } catch (error) {
      logger.error('Failed to update project version', {
        error,
        projectId,
        userId,
        expectedVersion,
      });
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const projectService = new ProjectService();