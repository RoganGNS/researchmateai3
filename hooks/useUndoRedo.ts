// File: /hooks/useUndoRedo.ts
// Undo/Redo implementation
import { useCallback, useRef, useEffect } from 'react';
import { Node, Edge } from 'reactflow';

interface HistoryState {
  nodes: Node[];
  edges: Edge[];
}

export const useUndoRedo = (
  nodes: Node[],
  edges: Edge[],
  setNodes: (nodes: Node[]) => void,
  setEdges: (edges: Edge[]) => void
) => {
  const history = useRef<HistoryState[]>([]);
  const currentIndex = useRef(-1);
  
  const saveState = useCallback(() => {
    const newState = { nodes: [...nodes], edges: [...edges] };
    
    // Remove any states after current index
    history.current = history.current.slice(0, currentIndex.current + 1);
    
    // Add new state
    history.current.push(newState);
    currentIndex.current++;
    
    // Limit history size
    if (history.current.length > 50) {
      history.current.shift();
      currentIndex.current--;
    }
  }, [nodes, edges]);
  
  const undo = useCallback(() => {
    if (currentIndex.current > 0) {
      currentIndex.current--;
      const state = history.current[currentIndex.current];
      setNodes(state.nodes);
      setEdges(state.edges);
    }
  }, [setNodes, setEdges]);
  
  const redo = useCallback(() => {
    if (currentIndex.current < history.current.length - 1) {
      currentIndex.current++;
      const state = history.current[currentIndex.current];
      setNodes(state.nodes);
      setEdges(state.edges);
    }
  }, [setNodes, setEdges]);
  
  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);
  
  return { saveState, undo, redo, canUndo: currentIndex.current > 0, canRedo: currentIndex.current < history.current.length - 1 };
};