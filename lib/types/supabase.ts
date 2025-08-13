// File: /lib/types.ts

// Import using path alias
import type { Database } from '@/types/supabase';

// Re-export database types for cleaner imports
export type Project = Database['public']['Tables']['projects']['Row'];
export type ProjectNode = Database['public']['Tables']['project_nodes']['Row'];
export type ProjectEdge = Database['public']['Tables']['project_edges']['Row'];

// Re-export insert types for creating new records
export type ProjectInsert = Database['public']['Tables']['projects']['Insert'];
export type ProjectNodeInsert = Database['public']['Tables']['project_nodes']['Insert'];
export type ProjectEdgeInsert = Database['public']['Tables']['project_edges']['Insert'];

// Re-export update types for updating records
export type ProjectUpdate = Database['public']['Tables']['projects']['Update'];
export type ProjectNodeUpdate = Database['public']['Tables']['project_nodes']['Update'];
export type ProjectEdgeUpdate = Database['public']['Tables']['project_edges']['Update'];

// Keep existing types
export type AIProvider = 'claude' | 'gemini' | 'openai';

// PDF Document type - 简化版，只包含实际存在的字段
export type PdfDocumentRow = Database['public']['Tables']['pdf_documents']['Row'];

// Alert type for UI notifications
export interface AlertType {
  type: 'success' | 'error';
  message: string;
}

// ... (其他现有的类型保持不变)