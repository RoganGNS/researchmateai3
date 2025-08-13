// File: /constants/nodeTypes.ts
// ===================================================================

export const NODE_TYPE_CONSTANTS = {
  PDF: 'pdfNode',
  CONCEPT: 'conceptNode',
  AUTHOR: 'authorNode',
} as const;

export type NodeTypeKey = keyof typeof NODE_TYPE_CONSTANTS;
export type NodeTypeValue = typeof NODE_TYPE_CONSTANTS[NodeTypeKey];
