//File: /lib/types.ts
// ============================================================================
// Type Definitions - With createdAt timestamp
// ============================================================================

export interface Position {
  x: number;
  y: number;
}

export interface NodeContent {
  text: string;
  [key: string]: any;
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectNode {
  id: string;
  project_id: string;
  user_id: string;
  type: string;
  position: Position;
  content: NodeContent;
  created_at: string;
  updated_at: string;
}

export interface ProjectEdge {
  id: string;
  project_id: string;
  user_id: string;
  source_node_id: string;
  target_node_id: string;
  created_at: string;
}

// AI Provider type for search/model selection
export type AIProvider = 'claude' | 'gemini' | 'openai';

// Alert types
export interface AlertType {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  id?: string;
}

// Search related types
export interface SearchResult {
  title: string;
  authors: string;
  year: number;
  doi: string;
  abstract: string;
  keywords: string[];
}

export interface SearchResponse {
  status: 'success' | 'error';
  data?: SearchResult[];
  error?: string;
}

// ============================================================================
// Citation Types - Enhanced with Full Document Support
// ============================================================================

/**
 * Represents all supported citation formats
 */
export interface CitationFormats {
  apa: string;
  mla: string;
  chicago: string;
  ieee: string;
  harvard: string;
  bibtex: string;
}

/**
 * Enhanced metadata for citations with document tracking
 */
export interface CitationMetadata {
  /** Document ID for linking citations to documents */
  documentId?: string;
  
  /** Node ID for canvas node references */
  nodeId?: string;
  
  /** Author list */
  authors?: string[];
  
  /** Publication year */
  year?: number;
  
  /** Journal name */
  journal?: string;
  
  /** Digital Object Identifier */
  doi?: string;
  
  /** Source URL */
  url?: string;
  
  /** Publisher information */
  publisher?: string;
  
  /** Page numbers */
  pages?: string;
  
  /** Volume number */
  volume?: string;
  
  /** Issue number */
  issue?: string;
  
  /** Access date for online sources */
  accessDate?: string;
  
  /** Whether analysis is available for this document */
  analysisAvailable?: boolean;
  
  /**
   * System-generated timestamp when citation was created.
   * This field is automatically set by the system and should not be modified manually.
   */
  generatedAt: string;
  
  /** Timestamp of last modification (if any) */
  lastModified?: string;
  
  /** Allow for future extensibility */
  [key: string]: any;
}

/**
 * Represents a single citation with all its formats and metadata
 */
export interface Citation {
  /** Unique identifier for the citation */
  id: string;
  
  /** The title of the source document */
  sourceTitle: string;
  
  /** All citation format variations */
  formats: CitationFormats;
  
  /** Enhanced metadata about the citation */
  metadata?: CitationMetadata;
  
  /** Tags for organization (optional) */
  tags?: string[];
  
  /** Notes about this citation (optional) */
  notes?: string;
  
  /**
   * ISO timestamp when this citation was added to the store.
   * Used for sorting and export organization.
   */
  createdAt?: string;
  
  /** Timestamp of last update (optional) */
  updatedAt?: string;
}

/**
 * Citation request type for API calls
 * Matches the validation schema for consistency
 */
export interface CitationRequest {
  title: string;
  authors: string[];
  year?: number;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  publisher?: string;
  accessDate?: string;
}

/**
 * Citation export format options
 */
export type CitationExportFormat = keyof CitationFormats | 'all';

/**
 * Citation collection for export
 */
export interface CitationCollection {
  id: string;
  name: string;
  citations: Citation[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Helper type for citation creation without ID
 */
export type CitationInput = Omit<Citation, 'id' | 'createdAt'>;

/**
 * Type guard to check if metadata contains document reference
 */
export function hasDocumentReference(citation: Citation): boolean {
  return Boolean(citation.metadata?.documentId || citation.metadata?.nodeId);
}

/**
 * Type guard to check if citation has complete metadata
 */
export function hasCompleteMetadata(citation: Citation): boolean {
  const meta = citation.metadata;
  return Boolean(
    meta?.authors?.length &&
    meta?.year &&
    meta?.generatedAt
  );
}