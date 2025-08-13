//File: /hooks/useSearchSelection.ts
// ============================================================================
// Search Selection State Management Hook
// ============================================================================

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

interface SearchSelectionState {
  selectedDocuments: Set<string>;
  lastSelectedId: string | null;
  isShiftPressed: boolean;
  
  // Actions
  toggleSelection: (documentId: string) => void;
  selectRange: (fromId: string, toId: string, documentIds: string[]) => void;
  selectAll: (documentIds: string[]) => void;
  clearSelection: () => void;
  setShiftPressed: (pressed: boolean) => void;
  isSelected: (documentId: string) => boolean;
  getSelectedCount: () => number;
  getSelectedIds: () => string[];
}

export const useSearchSelectionStore = create<SearchSelectionState>()(
  persist(
    immer((set, get) => ({
      selectedDocuments: new Set<string>(),
      lastSelectedId: null,
      isShiftPressed: false,
      
      toggleSelection: (documentId) => {
        set((state) => {
          if (state.selectedDocuments.has(documentId)) {
            state.selectedDocuments.delete(documentId);
          } else {
            state.selectedDocuments.add(documentId);
          }
          state.lastSelectedId = documentId;
        });
      },
      
      selectRange: (fromId, toId, documentIds) => {
        set((state) => {
          const fromIndex = documentIds.indexOf(fromId);
          const toIndex = documentIds.indexOf(toId);
          
          if (fromIndex === -1 || toIndex === -1) return;
          
          const start = Math.min(fromIndex, toIndex);
          const end = Math.max(fromIndex, toIndex);
          
          for (let i = start; i <= end; i++) {
            state.selectedDocuments.add(documentIds[i]);
          }
        });
      },
      
      selectAll: (documentIds) => {
        set((state) => {
          state.selectedDocuments = new Set(documentIds);
        });
      },
      
      clearSelection: () => {
        set((state) => {
          state.selectedDocuments.clear();
          state.lastSelectedId = null;
        });
      },
      
      setShiftPressed: (pressed) => {
        set((state) => {
          state.isShiftPressed = pressed;
        });
      },
      
      isSelected: (documentId) => {
        return get().selectedDocuments.has(documentId);
      },
      
      getSelectedCount: () => {
        return get().selectedDocuments.size;
      },
      
      getSelectedIds: () => {
        return Array.from(get().selectedDocuments);
      },
    })),
    {
      name: 'search-selection',
      version: 1,
      partialize: (state) => ({
        selectedDocuments: Array.from(state.selectedDocuments),
      }),
      merge: (persistedState: any, currentState) => ({
        ...currentState,
        selectedDocuments: new Set(persistedState?.selectedDocuments || []),
      }),
    }
  )
);