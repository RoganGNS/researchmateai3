// File: /services/auditService.ts
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { logger } from '@/lib/utils/logger';

interface AuditLogParams {
  userId: string;
  projectId?: string;
  action: string;
  details: Record<string, any>;
  requestId?: string;
}

class AuditService {
  async log({
    userId,
    projectId,
    action,
    details,
    requestId,
  }: AuditLogParams): Promise<void> {
    try {
      const supabase = getSupabaseAdmin();
      
      const { error } = await supabase
        .from('audit_logs')
        .insert({
          user_id: userId,
          project_id: projectId,
          action,
          details,
          request_id: requestId,
          created_at: new Date().toISOString(),
        });

      if (error) {
        throw error;
      }
    } catch (error) {
      // Don't fail the main operation if audit fails
      logger.error('Failed to create audit log', {
        error,
        userId,
        projectId,
        action,
        requestId,
      });
    }
  }
}

export const auditService = new AuditService();