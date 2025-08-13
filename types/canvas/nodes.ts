//File: /types/canvas/nodes.ts
// ============================================================================

import type { Node } from 'reactflow';
import type { ProcessedDocument } from '@/types/api/documents';
import type { NoteNodeData } from '@/components/canvas/nodes/NoteNode';
import type { ComparisonNodeData } from '@/components/canvas/nodes/ComparisonNode';

// Node type constants
export const NODE_TYPES = {
  NOTE: 'note',
  PDF: 'pdf',
  COMPARISON: 'comparison',
} as const;

export type NodeType = typeof NODE_TYPES[keyof typeof NODE_TYPES];

// Node type configuration
export interface NodeTypeConfig {
  note: NoteNodeData;
  pdf: ProcessedDocument;
  comparison: ComparisonNodeData;
}

// Canvas node data union type
export type CanvasNodeData = NodeTypeConfig[keyof NodeTypeConfig];

// Theme node data extension
export interface ThemeNodeData extends NoteNodeData {
  themeType?: 'core' | 'sub';
}

// Node factory return types
export type NoteNode = Node<NoteNodeData>;
export type PdfNode = Node<ProcessedDocument>;
export type ComparisonNode = Node<ComparisonNodeData>;
export type ThemeNode = Node<ThemeNodeData>;

// Type guard functions
export function isNoteNode(node: Node<CanvasNodeData>): node is NoteNode {
  return node.type === NODE_TYPES.NOTE;
}

export function isPdfNode(node: Node<CanvasNodeData>): node is PdfNode {
  return node.type === NODE_TYPES.PDF;
}

export function isComparisonNode(node: Node<CanvasNodeData>): node is ComparisonNode {
  return node.type === NODE_TYPES.COMPARISON;
}