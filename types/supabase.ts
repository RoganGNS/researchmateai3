// File: /types/supabase.ts
// Auto-generated types for Supabase database schema

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      audit_logs: {
        Row: {
          id: string
          user_id: string
          project_id: string | null
          action: string
          details: Json
          request_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          project_id?: string | null
          action: string
          details: Json
          request_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string | null
          action?: string
          details?: Json
          request_id?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_project_id_fkey"
            columns: ["project_id"]
            referencedRelation: "projects"
            referencedColumns: ["id"]
          }
        ]
      }
      pdf_documents: {
        Row: {
          id: string
          user_id: string | null
          filename: string
          page_count: number | null
          summary: string | null
          status: string
          total_chunks: number
          created_at: string
          uploading: string | null
          queued: string | null
          processing: string | null
          done: string | null
          error: string | null
          pdf_chunks: Json | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          filename: string
          page_count?: number | null
          summary?: string | null
          status?: string
          total_chunks?: number
          created_at?: string
          uploading?: string | null
          queued?: string | null
          processing?: string | null
          done?: string | null
          error?: string | null
          pdf_chunks?: Json | null
        }
        Update: {
          id?: string
          user_id?: string | null
          filename?: string
          page_count?: number | null
          summary?: string | null
          status?: string
          total_chunks?: number
          created_at?: string
          uploading?: string | null
          queued?: string | null
          processing?: string | null
          done?: string | null
          error?: string | null
          pdf_chunks?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "pdf_documents_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      pdf_chunks: {
        Row: {
          id: string
          doc_id: string
          page: number | null
          text: string | null
          summary: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          doc_id: string
          page?: number | null
          text?: string | null
          summary?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          doc_id?: string
          page?: number | null
          text?: string | null
          summary?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_chunks_doc_id_fkey"
            columns: ["doc_id"]
            referencedRelation: "pdf_documents"
            referencedColumns: ["id"]
          }
        ]
      }
      upload_jobs: {
        Row: {
          id: string
          user_id: string
          filename: string
          storage_filename: string | null
          filesize: number
          storage_path: string
          status: 'initialized' | 'uploading' | 'queued' | 'processing' | 'done' | 'error'
          progress_pct: number
          analysis_result: Json | null
          error_message: string | null
          total_tokens: number | null
          total_cost_usd: number | null
          processing_duration_ms: number | null
          request_id: string | null
          created_at: string
          updated_at: string
          completed_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          filename: string
          storage_filename?: string | null
          filesize: number
          storage_path: string
          status?: 'initialized' | 'uploading' | 'queued' | 'processing' | 'done' | 'error'
          progress_pct?: number
          analysis_result?: Json | null
          error_message?: string | null
          total_tokens?: number | null
          total_cost_usd?: number | null
          processing_duration_ms?: number | null
          request_id?: string | null
          created_at?: string
          updated_at?: string
          completed_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          filename?: string
          storage_filename?: string | null
          filesize?: number
          storage_path?: string
          status?: 'initialized' | 'uploading' | 'queued' | 'processing' | 'done' | 'error'
          progress_pct?: number
          analysis_result?: Json | null
          error_message?: string | null
          total_tokens?: number | null
          total_cost_usd?: number | null
          processing_duration_ms?: number | null
          request_id?: string | null
          created_at?: string
          updated_at?: string
          completed_at?: string | null
        }
        Relationships: []
      }
      processing_queue: {
        Row: {
          id: string
          upload_id: string
          status: 'pending' | 'processing' | 'completed' | 'failed'
          attempts: number
          last_error: string | null
          created_at: string
          updated_at: string
          processed_at: string | null
        }
        Insert: {
          id?: string
          upload_id: string
          status?: 'pending' | 'processing' | 'completed' | 'failed'
          attempts?: number
          last_error?: string | null
          created_at?: string
          updated_at?: string
          processed_at?: string | null
        }
        Update: {
          id?: string
          upload_id?: string
          status?: 'pending' | 'processing' | 'completed' | 'failed'
          attempts?: number
          last_error?: string | null
          created_at?: string
          updated_at?: string
          processed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "processing_queue_upload_id_fkey"
            columns: ["upload_id"]
            referencedRelation: "upload_jobs"
            referencedColumns: ["id"]
          }
        ]
      }
      projects: {
        Row: {
          id: string
          user_id: string
          name: string
          created_at: string
          updated_at: string
          version: number
          locked: boolean
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          created_at?: string
          updated_at?: string
          version?: number
          locked?: boolean
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          created_at?: string
          updated_at?: string
          version?: number
          locked?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "projects_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      nodes: {
        Row: {
          id: string
          project_id: string
          type: string
          position: Json
          content: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          type: string
          position: Json
          content: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          type?: string
          position?: Json
          content?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nodes_project_id_fkey"
            columns: ["project_id"]
            referencedRelation: "projects"
            referencedColumns: ["id"]
          }
        ]
      }
      edges: {
        Row: {
          id: string
          project_id: string
          source_node_id: string
          target_node_id: string
          label: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          source_node_id: string
          target_node_id: string
          label?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          source_node_id?: string
          target_node_id?: string
          label?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "edges_project_id_fkey"
            columns: ["project_id"]
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edges_source_node_id_fkey"
            columns: ["source_node_id"]
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edges_target_node_id_fkey"
            columns: ["target_node_id"]
            referencedRelation: "nodes"
            referencedColumns: ["id"]
          }
        ]
      }
      project_nodes: {
        Row: {
          id: string
          project_id: string
          user_id: string
          type: string
          position: Json
          content: Json
        }
        Insert: {
          id?: string
          project_id: string
          user_id?: string
          type: string
          position: Json
          content: Json
        }
        Update: {
          id?: string
          project_id?: string
          user_id?: string
          type?: string
          position?: Json
          content?: Json
        }
        Relationships: [
          {
            foreignKeyName: "project_nodes_project_id_fkey"
            columns: ["project_id"]
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_nodes_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      project_edges: {
        Row: {
          id: string
          project_id: string
          user_id: string
          source_node_id: string
          target_node_id: string
        }
        Insert: {
          id?: string
          project_id: string
          user_id?: string
          source_node_id: string
          target_node_id: string
        }
        Update: {
          id?: string
          project_id?: string
          user_id?: string
          source_node_id?: string
          target_node_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_edges_project_id_fkey"
            columns: ["project_id"]
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_edges_source_node_id_fkey"
            columns: ["source_node_id"]
            referencedRelation: "project_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_edges_target_node_id_fkey"
            columns: ["target_node_id"]
            referencedRelation: "project_nodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_edges_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_next_pdf_job: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          user_id: string | null
          filename: string
          page_count: number | null
          summary: string | null
          status: string
          total_chunks: number
          created_at: string
          uploading: string | null
          queued: string | null
          processing: string | null
          done: string | null
          error: string | null
          pdf_chunks: Json | null
        } | null
      }
      update_pdf_status: {
        Args: {
          doc_id: string
          new_status: string
          error_message?: string | null
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

// Utility types for better developer experience
export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type TablesInsert<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Update']

// Specific table types for easier imports
export type AuditLog = Tables<'audit_logs'>
export type PdfDocument = Tables<'pdf_documents'>
export type PdfChunk = Tables<'pdf_chunks'>
export type UploadJob = Tables<'upload_jobs'>
export type ProcessingQueue = Tables<'processing_queue'>
export type Project = Tables<'projects'>
export type Node = Tables<'nodes'>
export type Edge = Tables<'edges'>
export type ProjectNode = Tables<'project_nodes'>
export type ProjectEdge = Tables<'project_edges'>

// RPC function types
export type RpcFunctions = Database['public']['Functions']