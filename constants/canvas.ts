//File: /constants/canvas.ts
// ============================================================================

export const NODE_TYPES = {
  NOTE: 'note',
  PDF: 'pdf',
  COMPARISON: 'comparison',
} as const;

export type NodeType = typeof NODE_TYPES[keyof typeof NODE_TYPES];

// Node colors for minimap
export const NODE_COLORS = {
  note: '#fbbf24',
  pdf: '#3b82f6',
  comparison: '#6b7280',
  default: '#e5e7eb',
} as const;

// Edge configurations
export const EDGE_TYPES = {
  DEFAULT: 'default',
  TOPIC: 'topic',
  COMPARISON: 'comparison',
} as const;

// Canvas limits
export const CANVAS_LIMITS = {
  MIN_ZOOM: 0.3,
  MAX_ZOOM: 1.5,
  TRANSLATE_EXTENT: [[-2000, -2000], [2000, 2000]] as [[number, number], [number, number]],
} as const;

// Drag data formats
export const DRAG_DATA_FORMATS = {
  PDF: 'application/researchmate-pdf',
  NOTE: 'application/researchmate-note',
} as const;