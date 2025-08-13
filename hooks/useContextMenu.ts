// File: /hooks/useContextMenu.ts

import { useState, useCallback, useEffect } from 'react';

export interface ContextMenuState<T = unknown> {
  isOpen: boolean;
  anchorPoint: { x: number; y: number } | null;
  data: T | null;
}

export interface UseContextMenuReturn<T = unknown> {
  isOpen: boolean;
  anchorPoint: { x: number; y: number } | null;
  data: T | null;
  handleContextMenu: (event: React.MouseEvent, data?: T) => void;
  closeContextMenu: () => void;
}

/**
 * Custom hook for managing context menu state and behavior.
 * Supports generic typing for menu data.
 * 
 * @template T - Type of data associated with the context menu
 * @returns {UseContextMenuReturn<T>} Context menu state and handlers
 * 
 * @example
 * ```tsx
 * interface NodeContextData {
 *   nodeId: string;
 *   nodeType: 'pdf' | 'note';
 * }
 * 
 * const contextMenu = useContextMenu<NodeContextData>();
 * 
 * return (
 *   <div onContextMenu={(e) => contextMenu.handleContextMenu(e, { nodeId: '123', nodeType: 'pdf' })}>
 *     Right click me
 *   </div>
 * );
 * ```
 */
export function useContextMenu<T = unknown>(): UseContextMenuReturn<T> {
  const [state, setState] = useState<ContextMenuState<T>>({
    isOpen: false,
    anchorPoint: null,
    data: null,
  });

  /**
   * Handle context menu event - prevents default behavior and opens menu
   * Note: In transformed containers (e.g., ReactFlow canvas), you may need to
   * convert coordinates from container space to viewport space
   */
  const handleContextMenu = useCallback((event: React.MouseEvent, data?: T) => {
    event.preventDefault();
    event.stopPropagation();

    setState({
      isOpen: true,
      anchorPoint: {
        x: event.clientX,
        y: event.clientY,
      },
      data: data ?? null,
    });
  }, []);

  /**
   * Close the context menu and reset state
   */
  const closeContextMenu = useCallback(() => {
    setState({
      isOpen: false,
      anchorPoint: null,
      data: null,
    });
  }, []);

  /**
   * Set up global event listeners for closing the menu
   */
  useEffect(() => {
    if (!state.isOpen) return;

    // Handle click outside
    const handleClickOutside = (event: MouseEvent) => {
      // Give a small delay to prevent immediate closing when opening
      requestAnimationFrame(() => {
        closeContextMenu();
      });
    };

    // Handle escape key
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeContextMenu();
      }
    };

    // Add listeners
    window.addEventListener('click', handleClickOutside);
    window.addEventListener('keydown', handleEscapeKey);

    // Cleanup
    return () => {
      window.removeEventListener('click', handleClickOutside);
      window.removeEventListener('keydown', handleEscapeKey);
    };
  }, [state.isOpen, closeContextMenu]);

  return {
    isOpen: state.isOpen,
    anchorPoint: state.anchorPoint,
    data: state.data,
    handleContextMenu,
    closeContextMenu,
  };
}