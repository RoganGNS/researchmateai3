// File: /constants/canvas/theme.ts
// ============================================================================

/**
 * Centralized theme configuration for canvas edges and visual elements
 */
export const CANVAS_EDGE_THEMES = {
  default: {
    stroke: '#94a3b8',
    strokeWidth: 2,
    strokeDasharray: undefined,
  },
  comparison: {
    stroke: '#6b7280',
    strokeWidth: 2,
    strokeDasharray: '3,3',
  },
  topic: {
    stroke: '#3b82f6',
    strokeWidth: 3,
    strokeDasharray: '5,5',
  },
  selected: {
    stroke: '#10b981',
    strokeWidth: 3,
    strokeDasharray: undefined,
  },
  error: {
    stroke: '#ef4444',
    strokeWidth: 2,
    strokeDasharray: '2,2',
  },
} as const;

export const CANVAS_NODE_THEMES = {
  note: {
    background: '#fef3c7',
    border: '#f59e0b',
    text: '#78350f',
  },
  pdf: {
    background: '#dbeafe',
    border: '#3b82f6',
    text: '#1e3a8a',
  },
  comparison: {
    background: '#f3f4f6',
    border: '#6b7280',
    text: '#111827',
  },
  theme: {
    core: {
      background: '#e0e7ff',
      border: '#6366f1',
      text: '#312e81',
    },
    sub: {
      background: '#f3e8ff',
      border: '#a78bfa',
      text: '#4c1d95',
    },
  },
} as const;