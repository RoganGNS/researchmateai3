//File: /hooks/useNodeRegistration.ts
// ============================================================================

import { useEffect, useRef } from 'react';
import { useCanvas } from '@/contexts/CanvasContext';

/**
 * Hook to register node references for performance optimization
 */
export function useNodeRegistration(nodeId: string) {
  const { registerNodeRef, unregisterNodeRef } = useCanvas();
  const elementRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    if (elementRef.current) {
      const rect = elementRef.current.getBoundingClientRect();
      registerNodeRef(nodeId, {
        element: elementRef.current,
        position: {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        },
      });
    }
    
    return () => {
      unregisterNodeRef(nodeId);
    };
  }, [nodeId, registerNodeRef, unregisterNodeRef]);
  
  return elementRef;
}