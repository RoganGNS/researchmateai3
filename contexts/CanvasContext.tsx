// File: /contexts/CanvasContext.tsx
// ============================================================================

import React, { createContext, useContext, useRef, useCallback, MutableRefObject } from 'react';
import { ReactFlowInstance } from 'reactflow';

interface NodeRef {
  element: HTMLElement;
  position: { x: number; y: number };
}

interface CanvasContextValue {
  // Project and user context
  projectId: string;
  userId?: string;
  
  // ReactFlow instance and refs
  reactFlowInstance: MutableRefObject<ReactFlowInstance | null>;
  nodeRefs: MutableRefObject<Map<string, NodeRef>>;
  
  // Methods
  focusNode: (nodeId: string) => void;
  registerNodeRef: (nodeId: string, ref: NodeRef) => void;
  unregisterNodeRef: (nodeId: string) => void;
}

const CanvasContext = createContext<CanvasContextValue | null>(null);

export const useCanvas = () => {
  const context = useContext(CanvasContext);
  if (!context) throw new Error('useCanvas must be used within CanvasProvider');
  return context;
};

interface CanvasProviderProps {
  children: React.ReactNode;
  projectId: string;
  userId?: string;
}

export const CanvasProvider: React.FC<CanvasProviderProps> = ({ 
  children, 
  projectId,
  userId 
}) => {
  const reactFlowInstance = useRef<ReactFlowInstance | null>(null);
  const nodeRefs = useRef(new Map<string, NodeRef>());
  
  const focusNode = useCallback((nodeId: string) => {
    const instance = reactFlowInstance.current;
    const nodeRef = nodeRefs.current.get(nodeId);
    
    if (instance && nodeRef) {
      const zoom = instance.getZoom();
      instance.setCenter(nodeRef.position.x, nodeRef.position.y, { 
        zoom: Math.max(1, zoom), 
        duration: 800 
      });
      
      // Highlight the node with animation
      nodeRef.element.classList.add('animate-pulse', 'ring-2', 'ring-blue-500');
      setTimeout(() => {
        nodeRef.element.classList.remove('animate-pulse', 'ring-2', 'ring-blue-500');
      }, 2000);
    }
  }, []);
  
  const registerNodeRef = useCallback((nodeId: string, ref: NodeRef) => {
    nodeRefs.current.set(nodeId, ref);
  }, []);
  
  const unregisterNodeRef = useCallback((nodeId: string) => {
    nodeRefs.current.delete(nodeId);
  }, []);
  
  return (
    <CanvasContext.Provider value={{ 
      projectId,
      userId,
      reactFlowInstance, 
      nodeRefs, 
      focusNode,
      registerNodeRef,
      unregisterNodeRef
    }}>
      {children}
    </CanvasContext.Provider>
  );
};