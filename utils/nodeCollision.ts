// File: /utils/nodeCollision.ts
// Smart node placement with collision detection
import { Node } from 'reactflow';

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Default constants - adjust these based on your app
const DEFAULT_NODE_WIDTH = 200;
const DEFAULT_NODE_HEIGHT = 100;

const getNodeBounds = (node: Node): Bounds => ({
  x: node.position.x,
  y: node.position.y,
  width: (node.style?.width as number) || node.width || DEFAULT_NODE_WIDTH,
  height: (node.style?.height as number) || node.height || DEFAULT_NODE_HEIGHT,
});

const isOverlapping = (bounds1: Bounds, bounds2: Bounds): boolean => {
  return !(
    bounds1.x + bounds1.width < bounds2.x ||
    bounds2.x + bounds2.width < bounds1.x ||
    bounds1.y + bounds1.height < bounds2.y ||
    bounds2.y + bounds2.height < bounds1.y
  );
};

export const findFreePosition = (
  basePosition: { x: number; y: number },
  existingNodes: Node[],
  nodeWidth = DEFAULT_NODE_WIDTH,
  nodeHeight = DEFAULT_NODE_HEIGHT
): { x: number; y: number } => {
  const GRID_SIZE = 20;
  const MAX_ATTEMPTS = 50;
  
  const candidateBounds: Bounds = {
    x: basePosition.x,
    y: basePosition.y,
    width: nodeWidth,
    height: nodeHeight,
  };
  
  // Check if base position is free
  const hasCollision = existingNodes.some(node => 
    isOverlapping(candidateBounds, getNodeBounds(node))
  );
  
  if (!hasCollision) return basePosition;
  
  // Spiral outward to find free space
  for (let distance = 1; distance < MAX_ATTEMPTS; distance++) {
    for (let angle = 0; angle < 360; angle += 45) {
      const radians = (angle * Math.PI) / 180;
      const newX = Math.round(basePosition.x + distance * GRID_SIZE * Math.cos(radians));
      const newY = Math.round(basePosition.y + distance * GRID_SIZE * Math.sin(radians));
      
      candidateBounds.x = newX;
      candidateBounds.y = newY;
      
      const hasCollision = existingNodes.some(node => 
        isOverlapping(candidateBounds, getNodeBounds(node))
      );
      
      if (!hasCollision) {
        return { x: newX, y: newY };
      }
    }
  }
  
  // Fallback with offset
  return {
    x: basePosition.x + MAX_ATTEMPTS * GRID_SIZE,
    y: basePosition.y,
  };
};