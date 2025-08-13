//File: /types/canvas/menus.ts
// ============================================================================
// Canvas Menu Types - Fixed with Proper Interface Extension
// ============================================================================

import type { ProcessedDocument } from '@/types/api/documents';
import type { NoteNodeData } from '@/components/canvas/nodes/NoteNode';
import type { NodeType } from '@/constants/canvas';

/**
 * Base context menu data that all node menus receive
 */
export interface BaseNodeContextMenuData {
  nodeId: string;
  nodeType: NodeType;
}

/**
 * PDF node data with analysis results
 * This type extends ProcessedDocument with additional AI analysis fields
 */
export type PdfNodeData = ProcessedDocument & {
  analysis_result?: {
    summary?: string;
    keywords?: string[];
    key_insights?: string[];
    sentiment?: string;
    methodology?: string;
    research_questions?: string[];
    limitations?: string[];
    future_work?: string[];
    // Extensible for future AI features
    [key: string]: any;
  };
};

/**
 * Context menu data for PDF nodes
 * Extends both BaseNodeContextMenuData and PdfNodeData
 */
export interface PdfNodeContextMenuData extends PdfNodeData, BaseNodeContextMenuData {
  nodeType: 'pdf';
}

/**
 * Context menu data for Note nodes
 */
export interface NoteNodeContextMenuData extends NoteNodeData, BaseNodeContextMenuData {
  nodeType: 'note';
}

/**
 * Context menu data for Comparison nodes
 */
export interface ComparisonNodeContextMenuData extends BaseNodeContextMenuData {
  nodeType: 'comparison';
  commonThemes?: Array<{ statement: string; sources: string[] }>;
  coreDifferences?: Array<{ statement: string; sources: string[] }>;
  researchGaps?: Array<{ statement: string; sources: string[] }>;
  methodologyMatrix?: Array<{
    documentId: string;
    documentTitle: string;
    methodology: string;
    sampleSize: string;
    keyVariables: string;
  }>;
  comparisonId?: string;
  createdAt?: string;
  metadata?: {
    documentCount: number;
    generatedAt: string;
    sourceTrackingEnabled: boolean;
  };
}

/**
 * Union type for all possible node context menu data
 * Add new node types here as they are created
 */
export type NodeContextMenuData = 
  | PdfNodeContextMenuData 
  | NoteNodeContextMenuData
  | ComparisonNodeContextMenuData;

/**
 * Type guard for PDF node context menu data
 */
export function isPdfNodeContextMenuData(data: NodeContextMenuData): data is PdfNodeContextMenuData {
  return data.nodeType === 'pdf';
}

/**
 * Type guard for Note node context menu data
 */
export function isNoteNodeContextMenuData(data: NodeContextMenuData): data is NoteNodeContextMenuData {
  return data.nodeType === 'note';
}

/**
 * Type guard for Comparison node context menu data
 */
export function isComparisonNodeContextMenuData(data: NodeContextMenuData): data is ComparisonNodeContextMenuData {
  return data.nodeType === 'comparison';
}

/**
 * Helper function to convert NodeContextMenuData to PdfNodeData
 * Used when passing data to PdfNodeMenu component
 */
export function extractPdfNodeData(data: PdfNodeContextMenuData): PdfNodeData {
  const { nodeId, nodeType, ...pdfData } = data;
  return pdfData as PdfNodeData;
}
