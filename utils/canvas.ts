//File: /utils/canvas.ts
// ============================================================================
// Canvas Utilities - Enterprise Edition with Performance Optimizations
// ============================================================================

import { Node } from 'reactflow';
import { sanitizeHtml } from '@/utils/sanitizer';
import type { ProcessedDocument } from '@/types/api/documents';
import { nanoid } from 'nanoid';
import { NODE_TYPES } from '@/constants/canvas';

// Spatial grid for efficient collision detection
class SpatialGrid {
  private grid: Map<string, Set<string>>;
  private cellSize: number;
  private nodePositions: Map<string, { x: number; y: number; width: number; height: number }>;
  
  constructor(cellSize: number = 100) {
    this.grid = new Map();
    this.cellSize = cellSize;
    this.nodePositions = new Map();
  }
  
  private getGridKey(x: number, y: number): string {
    const gridX = Math.floor(x / this.cellSize);
    const gridY = Math.floor(y / this.cellSize);
    return `${gridX},${gridY}`;
  }
  
  addNode(nodeId: string, x: number, y: number, width: number, height: number): void {
    this.nodePositions.set(nodeId, { x, y, width, height });
    
    // Add to all grid cells this node overlaps
    const startX = Math.floor(x / this.cellSize);
    const endX = Math.floor((x + width) / this.cellSize);
    const startY = Math.floor(y / this.cellSize);
    const endY = Math.floor((y + height) / this.cellSize);
    
    for (let gx = startX; gx <= endX; gx++) {
      for (let gy = startY; gy <= endY; gy++) {
        const key = `${gx},${gy}`;
        if (!this.grid.has(key)) {
          this.grid.set(key, new Set());
        }
        this.grid.get(key)!.add(nodeId);
      }
    }
  }
  
  getPotentialCollisions(x: number, y: number, width: number, height: number): string[] {
    const potentialCollisions = new Set<string>();
    
    const startX = Math.floor(x / this.cellSize);
    const endX = Math.floor((x + width) / this.cellSize);
    const startY = Math.floor(y / this.cellSize);
    const endY = Math.floor((y + height) / this.cellSize);
    
    for (let gx = startX; gx <= endX; gx++) {
      for (let gy = startY; gy <= endY; gy++) {
        const key = `${gx},${gy}`;
        const cellNodes = this.grid.get(key);
        if (cellNodes) {
          cellNodes.forEach(nodeId => potentialCollisions.add(nodeId));
        }
      }
    }
    
    return Array.from(potentialCollisions);
  }
  
  checkCollision(x: number, y: number, width: number, height: number): boolean {
    const potentialNodes = this.getPotentialCollisions(x, y, width, height);
    
    for (const nodeId of potentialNodes) {
      const node = this.nodePositions.get(nodeId);
      if (node) {
        if (
          x < node.x + node.width &&
          x + width > node.x &&
          y < node.y + node.height &&
          y + height > node.y
        ) {
          return true;
        }
      }
    }
    
    return false;
  }
}

/**
 * Calculate non-overlapping position for a new node with performance optimization
 */
export function calculateNonOverlappingPosition(
  initialPosition: { x: number; y: number },
  existingNodes: Node[],
  nodeSize: { width: number; height: number },
  maxAttempts: number = 20
): { x: number; y: number } {
  if (existingNodes.length === 0) {
    return initialPosition;
  }
  
  // Use spatial grid for large node counts
  if (existingNodes.length > 50) {
    const grid = new SpatialGrid();
    
    // Add all existing nodes to grid
    existingNodes.forEach(node => {
      grid.addNode(
        node.id,
        node.position.x,
        node.position.y,
        nodeSize.width,
        nodeSize.height
      );
    });
    
    // Try to find non-overlapping position
    let position = { ...initialPosition };
    let attempts = 0;
    
    while (attempts < maxAttempts && grid.checkCollision(position.x, position.y, nodeSize.width, nodeSize.height)) {
      // Spiral outward pattern for finding free space
      const angle = attempts * 0.5;
      const radius = 50 + attempts * 20;
      position = {
        x: initialPosition.x + Math.cos(angle) * radius,
        y: initialPosition.y + Math.sin(angle) * radius,
      };
      attempts++;
    }
    
    // If still overlapping after max attempts, use fallback position
    if (attempts >= maxAttempts) {
      position = {
        x: initialPosition.x + Math.random() * 200 - 100,
        y: initialPosition.y + Math.random() * 200 - 100,
      };
    }
    
    return position;
  }
  
  // For smaller node counts, use simple collision detection
  let position = { ...initialPosition };
  let attempts = 0;
  
  const checkOverlap = (pos: { x: number; y: number }) => {
    return existingNodes.some(node => {
      return (
        pos.x < node.position.x + nodeSize.width &&
        pos.x + nodeSize.width > node.position.x &&
        pos.y < node.position.y + nodeSize.height &&
        pos.y + nodeSize.height > node.position.y
      );
    });
  };
  
  while (attempts < maxAttempts && checkOverlap(position)) {
    const angle = attempts * 0.5;
    const radius = 50 + attempts * 20;
    position = {
      x: initialPosition.x + Math.cos(angle) * radius,
      y: initialPosition.y + Math.sin(angle) * radius,
    };
    attempts++;
  }
  
  // Fallback if no position found
  if (attempts >= maxAttempts) {
    position = {
      x: initialPosition.x + Math.random() * 200 - 100,
      y: initialPosition.y + Math.random() * 200 - 100,
    };
  }
  
  return position;
}

/**
 * Create PDF node from document with proper sanitization and fallbacks
 */
export function createPdfNodeFromDocument(
  doc: ProcessedDocument,
  position?: { x: number; y: number },
  existingNodes?: Node[]
): Node<ProcessedDocument> {
  // Sanitize and provide fallbacks for empty fields
  const sanitizedDoc: ProcessedDocument = {
    ...doc,
    title: sanitizeHtml(doc.title || 'Untitled Document'),
    abstract: sanitizeHtml(doc.abstract || ''),
    authors: doc.authors?.map(author => 
      typeof author === 'string' 
        ? sanitizeHtml(author || 'Unknown Author')
        : author
    ) || [],
  };
  
  // Calculate position if not provided
  const nodePosition = position || calculateNonOverlappingPosition(
    { x: 100, y: 100 },
    existingNodes || [],
    { width: 300, height: 200 }
  );
  
  return {
    id: nanoid(),
    type: NODE_TYPES.PDF,
    position: nodePosition,
    data: sanitizedDoc,
  };
}

/**
 * Calculate new node position relative to another node
 */
export function calculateNewNodePosition(
  sourceNode: Node,
  nodeType: string,
  options: {
    direction?: 'right' | 'left' | 'top' | 'bottom';
    spacing?: number;
  } = {}
): { x: number; y: number } {
  const { direction = 'right', spacing = 50 } = options;
  
  const nodeWidth = nodeType === NODE_TYPES.COMPARISON ? 500 : 300;
  const nodeHeight = nodeType === NODE_TYPES.COMPARISON ? 400 : 200;
  
  let position = { ...sourceNode.position };
  
  switch (direction) {
    case 'right':
      position.x += 300 + spacing;
      break;
    case 'left':
      position.x -= nodeWidth + spacing;
      break;
    case 'bottom':
      position.y += 200 + spacing;
      break;
    case 'top':
      position.y -= nodeHeight + spacing;
      break;
  }
  
  return position;
}

/**
 * Group nodes for batch operations
 */
export function groupNodesForBatch<T>(nodes: T[], batchSize: number): T[][] {
  const batches: T[][] = [];
  for (let i = 0; i < nodes.length; i += batchSize) {
    batches.push(nodes.slice(i, i + batchSize));
  }
  return batches;
}