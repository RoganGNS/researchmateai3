// File: /components/canvas/nodes/index.ts
// ===================================================================

import PdfNode from './PdfNode';
import { NODE_TYPE_CONSTANTS } from '@/constants/nodeTypes';

export const NODE_TYPES = {
  [NODE_TYPE_CONSTANTS.PDF]: PdfNode,
} as const;

export { PdfNode };