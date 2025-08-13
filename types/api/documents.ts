//File: /types/api/documents.ts
// ============================================================================
// Document Types - Enterprise Grade with Complete Analysis Support
// ============================================================================

/**
 * Source snippet for absolute traceability
 */
export interface SourceSnippet {
  page: number;
  snippet: string;
  confidence?: number;
}

/**
 * Comprehensive AI analysis result structure
 * Supports all current and future AI analysis features
 */
export interface DocumentAnalysisResult {
  // Core analysis fields
  summary: string;
  key_findings: string[];
  methodology: string;
  research_questions: string[];
  limitations: string[];
  future_work: string[];
  confidence_score: number;
  
  // Extended analysis fields for AnalysisResultViewer
  research_question?: string;  // Single main research question
  methods?: string;            // Detailed methodology description
  findings?: string;           // Comprehensive findings text
  keywords?: string[];         // AI-extracted keywords
  key_insights?: string[];     // Key insights from the document
  sentiment?: string;          // Sentiment analysis result
  sources?: SourceSnippet[];   // Source references for traceability
  
  // Extensibility for future AI features
  [key: string]: any;
}

/**
 * Represents a processed document from the backend API
 * This type should match the API response structure exactly
 */
export interface ProcessedDocument {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  abstract: string;
  keywords: string[];
  pdf_url: string;
  status: 'processing' | 'processed' | 'failed';
  created_at: string;
  updated_at: string;
  
  // ✅ Enhanced AI analysis result with complete structure
  analysis_result?: DocumentAnalysisResult;
  
  // Optional fields that may be added by the backend
  doi?: string;
  journal?: string;
  pages?: string;
  volume?: string;
  issue?: string;
  publisher?: string;  // Added for citation generation
  
  // Source tracking for absolute traceability
  source_snippets?: SourceSnippet[];
  
  // Metadata fields
  file_size?: number;
  page_count?: number;
  language?: string;
  
  // Additional metadata for enterprise features
  metadata?: Record<string, any>;
  user_id?: string;
  project_id?: string;
}

/**
 * Represents a document item in the list API response
 * Contains only the fields returned by the list endpoint
 */
export interface DocumentListItem {
  id: string;
  filename: string;
  created_at: string;
  title: string | null;
  authors: string[] | null;
  year: number | null;
}

/**
 * Response type for the documents list API endpoint
 */
export interface DocumentListResponse {
  documents: DocumentListItem[];
}

/**
 * Response type for the documents API endpoint with pagination
 */
export interface DocumentsApiResponse {
  data: ProcessedDocument[];
  meta: {
    total: number;
    page: number;
    per_page: number;
  };
}

/**
 * Type guard to check if an object is a ProcessedDocument
 * Enhanced with additional field checks
 */
export function isProcessedDocument(obj: any): obj is ProcessedDocument {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    typeof obj.id === 'string' &&
    typeof obj.title === 'string' &&
    Array.isArray(obj.authors) &&
    typeof obj.abstract === 'string' &&
    Array.isArray(obj.keywords) &&
    typeof obj.pdf_url === 'string' &&
    ['processing', 'processed', 'failed'].includes(obj.status) &&
    typeof obj.created_at === 'string' &&
    typeof obj.updated_at === 'string' &&
    // Optional fields validation
    (obj.analysis_result === undefined || typeof obj.analysis_result === 'object') &&
    (obj.source_snippets === undefined || Array.isArray(obj.source_snippets)) &&
    (obj.publisher === undefined || typeof obj.publisher === 'string')
  );
}

/**
 * Helper to safely extract analysis data with fallbacks
 */
export function extractAnalysisData(document: ProcessedDocument) {
  return {
    research_question: 
      document.analysis_result?.research_question || 
      document.analysis_result?.research_questions?.[0] ||
      document.abstract?.substring(0, 200) || 
      'No research question available',
    
    methods: 
      document.analysis_result?.methods || 
      document.analysis_result?.methodology ||
      'Methods information not available',
    
    findings: 
      document.analysis_result?.findings || 
      document.analysis_result?.key_findings?.join('\n') ||
      document.analysis_result?.summary || 
      'Findings not available',
    
    keywords: 
      document.analysis_result?.keywords || 
      document.keywords || 
      [],
    
    sources: 
      document.analysis_result?.sources || 
      document.source_snippets || 
      []
  };
}