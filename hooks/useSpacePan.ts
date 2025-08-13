// File: /hooks/useSpacePan.ts
// Figma-like space+drag panning
import { useEffect, useRef } from 'react';
import { ReactFlowInstance } from 'reactflow';

export const useSpacePan = (reactFlowInstance: ReactFlowInstance | null) => {
  const isPanning = useRef(false);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' && !isPanning.current) {
        e.preventDefault();
        isPanning.current = true;
        document.body.style.cursor = 'grab';
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        isPanning.current = false;
        document.body.style.cursor = 'default';
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      document.body.style.cursor = 'default'; // Reset cursor on cleanup
    };
  }, []);
  
  return isPanning.current;
};