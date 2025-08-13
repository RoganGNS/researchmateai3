// ============================================================================
// File: /stores/citationStore.ts
// Citation Store - Fixed TypeScript errors in immer draft state
// ============================================================================

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { devtools } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { nanoid } from 'nanoid';
import { parseBibtex, formatCitationForBibtex } from '@/lib/utils/bibtex-utils';
import type { Citation, CitationFormats, CitationExportFormat } from '@/lib/types';

// ============================================================================
// Store Types
// ============================================================================

interface CitationState {
  // State
  citations: Citation[];
  /**
   * Set of selected citation IDs.
   * DESIGN DECISION: Selection state is intentionally NOT persisted to localStorage
   * as it represents temporary UI state that should reset between sessions.
   * This ensures users start with a clean selection state each session.
   */
  selectedCitations: Set<string>;
  isLoading: boolean;
  error: string | null;
  lastSync: string | null;
  
  // Core Actions
  addCitation: (citationData: Omit<Citation, 'id'>) => string;
  removeCitation: (citationId: string) => void;
  clearAllCitations: () => void;
  updateCitation: (citationId: string, updates: Partial<Omit<Citation, 'id'>>) => void;
  
  // Selection actions
  toggleCitationSelection: (citationId: string) => void;
  selectAllCitations: () => void;
  clearSelection: () => void;
  
  // Bulk actions
  removeCitations: (citationIds: string[]) => void;
  addMultipleCitations: (citations: Omit<Citation, 'id'>[]) => string[];
  
  // Export/Import actions
  exportCitations: (format: CitationExportFormat, citationIds?: string[]) => string;
  importCitations: (data: string, format: 'json' | 'bibtex') => void;
  
  // Search and filter
  searchCitations: (query: string) => Citation[];
  getCitationsByTag: (tag: string) => Citation[];
  
  // Utility actions
  getCitationById: (citationId: string) => Citation | undefined;
  hasCitation: (title: string, authors?: string[]) => boolean;
  getCitationCount: () => number;
  setError: (error: string | null) => void;
  setLoading: (isLoading: boolean) => void;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Normalize text for case-insensitive comparison
 * Removes special characters and converts to lowercase
 */
const normalizeText = (text: string): string => 
  text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Check if two citations are duplicates based on title and authors
 * Uses normalized comparison for better matching
 */
const areCitationsDuplicate = (
  citation1: { sourceTitle: string; metadata?: { authors?: string[] } },
  citation2: { sourceTitle: string; metadata?: { authors?: string[] } }
): boolean => {
  // Normalize titles for comparison
  const title1 = normalizeText(citation1.sourceTitle);
  const title2 = normalizeText(citation2.sourceTitle);
  
  if (title1 !== title2) return false;
  
  // If authors are available, check them too (case-insensitive)
  const normalizeAuthors = (authors?: string[]) => 
    (authors || []).map(a => a.toLowerCase().trim()).sort().join(',');
  
  const authors1 = normalizeAuthors(citation1.metadata?.authors);
  const authors2 = normalizeAuthors(citation2.metadata?.authors);
  
  return authors1 === authors2;
};

/**
 * Export citations to various formats
 * Handles BibTeX format with proper escaping
 */
const formatCitationsForExport = (
  citations: Citation[],
  format: CitationExportFormat
): string => {
  if (citations.length === 0) return '';
  
  if (format === 'all') {
    // Export as JSON with all formats
    return JSON.stringify(citations, null, 2);
  }
  
  if (format === 'bibtex') {
    // Use specialized BibTeX formatter with proper escaping
    return citations
      .map(citation => 
        citation.formats.bibtex || formatCitationForBibtex(citation)
      )
      .filter(Boolean)
      .join('\n\n');
  }
  
  // Export other specific formats
  return citations
    .map(citation => citation.formats[format])
    .filter(Boolean)
    .join('\n\n');
};

// ============================================================================
// Store Creation
// ============================================================================

export const useCitationStore = create<CitationState>()(
  devtools(
    persist(
      immer((set, get) => ({
        // ============================================================================
        // Initial State
        // ============================================================================
        citations: [],
        selectedCitations: new Set(),
        isLoading: false,
        error: null,
        lastSync: null,
        
        // ============================================================================
        // Core Actions
        // ============================================================================
        
        /**
         * Add a new citation to the store
         * Returns the generated ID of the new citation
         */
        addCitation: (citationData) => {
          const state = get();
          
          // Check for duplicates
          const isDuplicate = state.citations.some((existing: Citation) => 
            areCitationsDuplicate(existing, citationData)
          );
          
          if (isDuplicate) {
            console.warn('Citation already exists:', citationData.sourceTitle);
            // Find and return the existing citation's ID
            const existing = state.citations.find((c: Citation) => 
              areCitationsDuplicate(c, citationData)
            );
            return existing?.id || '';
          }
          
          const id = nanoid();
          const now = new Date().toISOString();
          const newCitation: Citation = {
            id,
            ...citationData,
            metadata: {
              ...citationData.metadata,
              generatedAt: citationData.metadata?.generatedAt || now
            },
            createdAt: citationData.createdAt || now
          };
          
          set((state) => {
            state.citations.push(newCitation);
            state.lastSync = now;
          });
          
          return id;
        },
        
        /**
         * Remove a citation by ID
         */
        removeCitation: (citationId) => {
          set((state) => {
            state.citations = state.citations.filter((c: Citation) => c.id !== citationId);
            state.selectedCitations.delete(citationId);
            state.lastSync = new Date().toISOString();
          });
        },
        
        /**
         * Clear all citations
         */
        clearAllCitations: () => {
          set((state) => {
            state.citations = [];
            state.selectedCitations.clear();
            state.lastSync = new Date().toISOString();
          });
        },
        
        /**
 * Update an existing citation
 */
updateCitation: (citationId, updates) => {
  set((state) => {
    const index = state.citations.findIndex((c: Citation) => c.id === citationId);
    if (index !== -1) {
      const citation = state.citations[index];
      
      // 更新顶层属性（除了 metadata）
      Object.keys(updates).forEach(key => {
        if (key !== 'metadata' && key !== 'id') {
          (citation as any)[key] = (updates as any)[key];
        }
      });
      
      // 处理 metadata 更新
      if (updates.metadata || !citation.metadata) {
        // 确保 metadata 存在并更新
        citation.metadata = {
          ...(citation.metadata || {}),
          ...(updates.metadata || {}),
          lastModified: new Date().toISOString()
        } as any; // 使用类型断言避免类型错误
      } else {
        // 如果已有 metadata，只更新 lastModified
        citation.metadata.lastModified = new Date().toISOString();
      }
      
      state.lastSync = new Date().toISOString();
    }
  });
},
        
        // ============================================================================
        // Selection Actions
        // ============================================================================
        
        toggleCitationSelection: (citationId) => {
          set((state) => {
            if (state.selectedCitations.has(citationId)) {
              state.selectedCitations.delete(citationId);
            } else {
              state.selectedCitations.add(citationId);
            }
          });
        },
        
        selectAllCitations: () => {
          set((state) => {
            state.selectedCitations = new Set(state.citations.map((c: Citation) => c.id));
          });
        },
        
        clearSelection: () => {
          set((state) => {
            state.selectedCitations.clear();
          });
        },
        
        // ============================================================================
        // Bulk Actions
        // ============================================================================
        
        removeCitations: (citationIds) => {
          set((state) => {
            state.citations = state.citations.filter((c: Citation) => 
              !citationIds.includes(c.id)
            );
            citationIds.forEach(id => state.selectedCitations.delete(id));
            state.lastSync = new Date().toISOString();
          });
        },
        
        addMultipleCitations: (citations) => {
          const ids: string[] = [];
          
          set((state) => {
            for (const citationData of citations) {
              // Check for duplicates
              const isDuplicate = state.citations.some((existing: Citation) => 
                areCitationsDuplicate(existing, citationData)
              );
              
              if (!isDuplicate) {
                const id = nanoid();
                const now = new Date().toISOString();
                const newCitation: Citation = {
                  id,
                  ...citationData,
                  metadata: {
                    ...citationData.metadata,
                    generatedAt: citationData.metadata?.generatedAt || now
                  },
                  createdAt: citationData.createdAt || now
                };
                state.citations.push(newCitation);
                ids.push(id);
              }
            }
            state.lastSync = new Date().toISOString();
          });
          
          return ids;
        },
        
        // ============================================================================
        // Export/Import Actions
        // ============================================================================
        
        exportCitations: (format, citationIds) => {
          const state = get();
          const citationsToExport = citationIds
            ? state.citations.filter((c: Citation) => citationIds.includes(c.id))
            : state.citations;
          
          return formatCitationsForExport(citationsToExport, format);
        },
        
        importCitations: (data, format) => {
          try {
            let citations: Omit<Citation, 'id'>[] = [];
            
            if (format === 'json') {
              const parsed = JSON.parse(data);
              citations = Array.isArray(parsed) ? parsed : [parsed];
            } else if (format === 'bibtex') {
              // Use the enhanced BibTeX parser with proper unescaping
              citations = parseBibtex(data);
            }
            
            const state = get();
            const addedIds = state.addMultipleCitations(citations);
            
            if (addedIds.length === 0) {
              set((state) => {
                state.error = 'No new citations were imported. All citations already exist.';
              });
            } else {
              set((state) => {
                state.error = null;
              });
            }
            
          } catch (error) {
            console.error('Failed to import citations:', error);
            set((state) => {
              state.error = 'Failed to import citations. Please check the format.';
            });
          }
        },
        
        // ============================================================================
        // Search and Filter (Optimized with case-insensitive matching)
        // ============================================================================
        
        searchCitations: (query) => {
          const state = get();
          const lowerQuery = query.toLowerCase().trim();
          
          if (!lowerQuery) return state.citations;
          
          return state.citations.filter((citation: Citation) => {
            // Title matching
            const titleMatch = citation.sourceTitle.toLowerCase().includes(lowerQuery);
            
            // Author matching (case-insensitive)
            const authorMatch = citation.metadata?.authors?.some(author => 
              author.toLowerCase().includes(lowerQuery)
            );
            
            // Tag matching (case-insensitive)
            const tagMatch = citation.tags?.some(tag => 
              tag.toLowerCase().includes(lowerQuery)
            );
            
            // Notes matching
            const notesMatch = citation.notes?.toLowerCase().includes(lowerQuery);
            
            // Journal matching
            const journalMatch = citation.metadata?.journal?.toLowerCase().includes(lowerQuery);
            
            // DOI matching
            const doiMatch = citation.metadata?.doi?.toLowerCase().includes(lowerQuery);
            
            return titleMatch || authorMatch || tagMatch || notesMatch || journalMatch || doiMatch;
          });
        },
        
        getCitationsByTag: (tag) => {
          const state = get();
          const lowerTag = tag.toLowerCase().trim();
          
          if (!lowerTag) return [];
          
          // Improved tag search - now properly case-insensitive with partial matching
          return state.citations.filter((citation: Citation) => 
            citation.tags?.some(t => t.toLowerCase().includes(lowerTag))
          );
        },
        
        // ============================================================================
        // Utility Actions
        // ============================================================================
        
        getCitationById: (citationId) => {
          const state = get();
          return state.citations.find((c: Citation) => c.id === citationId);
        },
        
        hasCitation: (title, authors) => {
          const state = get();
          return state.citations.some((citation: Citation) => 
            areCitationsDuplicate(citation, { 
              sourceTitle: title, 
              metadata: { authors } 
            })
          );
        },
        
        getCitationCount: () => {
          return get().citations.length;
        },
        
        setError: (error) => {
          set((state) => {
            state.error = error;
          });
        },
        
        setLoading: (isLoading) => {
          set((state) => {
            state.isLoading = isLoading;
          });
        }
      })),
      {
        name: 'citation-store',
        storage: createJSONStorage(() => localStorage),
        // DESIGN DECISION: Only persist citations and lastSync
        // Selection state is intentionally excluded as it should reset between sessions
        partialize: (state) => ({
          citations: state.citations,
          lastSync: state.lastSync
        })
      }
    ),
    {
      name: 'CitationStore'
    }
  )
);

// ============================================================================
// Enhanced Selector Hooks - Ready for component consumption
// ============================================================================

/**
 * Get all citations (basic selector)
 * Usage: const citations = useAllCitations();
 */
export const useAllCitations = () => 
  useCitationStore(state => state.citations);

/**
 * Get the total count of citations
 * Usage: const count = useCitationCount();
 */
export const useCitationCount = () => 
  useCitationStore(state => state.citations.length);

/**
 * Get the count of selected citations
 * Usage: const selectedCount = useSelectedCitationsCount();
 */
export const useSelectedCitationsCount = () => 
  useCitationStore(state => state.selectedCitations.size);

/**
 * Get a specific citation by ID
 * Usage: const citation = useCitationById('citation-id');
 */
export const useCitationById = (id: string) => 
  useCitationStore(state => state.citations.find(c => c.id === id));

/**
 * Search citations with a query
 * Usage: const results = useCitationSearch('keyword');
 */
export const useCitationSearch = (query: string) => 
  useCitationStore(state => state.searchCitations(query));

/**
 * Get currently selected citations
 * Usage: const selected = useSelectedCitations();
 */
export const useSelectedCitations = () => 
  useCitationStore(state => 
    state.citations.filter(c => state.selectedCitations.has(c.id))
  );

/**
 * Get all unique tags from citations
 * Usage: const tags = useAllTags();
 */
export const useAllTags = () => 
  useCitationStore(state => {
    const tags = new Set<string>();
    state.citations.forEach(citation => {
      citation.tags?.forEach(tag => tags.add(tag));
    });
    return Array.from(tags).sort();
  });

/**
 * Check if any citations are selected
 * Usage: const hasSelection = useHasSelectedCitations();
 */
export const useHasSelectedCitations = () => 
  useCitationStore(state => state.selectedCitations.size > 0);

/**
 * Get citations sorted by creation date (newest first)
 * Usage: const sorted = useCitationsSortedByDate();
 */
export const useCitationsSortedByDate = () => 
  useCitationStore(state => 
    [...state.citations].sort((a, b) => {
      const dateA = a.createdAt || a.metadata?.generatedAt || '';
      const dateB = b.createdAt || b.metadata?.generatedAt || '';
      return dateB.localeCompare(dateA);
    })
  );

/**
 * Get recent citations (last N)
 * Usage: const recent = useRecentCitations(5);
 */
export const useRecentCitations = (limit = 10) => 
  useCitationStore(state => {
    const sorted = [...state.citations].sort((a, b) => {
      const dateA = a.createdAt || a.metadata?.generatedAt || '';
      const dateB = b.createdAt || b.metadata?.generatedAt || '';
      return dateB.localeCompare(dateA);
    });
    return sorted.slice(0, limit);
  });

/**
 * Get citations by multiple tags (AND operation)
 * Usage: const filtered = useCitationsByMultipleTags(['tag1', 'tag2']);
 */
export const useCitationsByMultipleTags = (tags: string[]) => 
  useCitationStore(state => {
    if (!tags.length) return state.citations;
    const lowerTags = tags.map(t => t.toLowerCase());
    return state.citations.filter(citation => 
      lowerTags.every(tag => 
        citation.tags?.some(t => t.toLowerCase().includes(tag))
      )
    );
  });

/**
 * Get citation statistics
 * Usage: const stats = useCitationStats();
 */
export const useCitationStats = () => 
  useCitationStore(state => ({
    total: state.citations.length,
    withNotes: state.citations.filter(c => c.notes).length,
    withTags: state.citations.filter(c => c.tags && c.tags.length > 0).length,
    byYear: state.citations.reduce((acc, c) => {
      const year = c.metadata?.year;
      if (year) {
        acc[year] = (acc[year] || 0) + 1;
      }
      return acc;
    }, {} as Record<number, number>)
  }));

/**
 * Get loading state
 * Usage: const isLoading = useIsLoading();
 */
export const useIsLoading = () => 
  useCitationStore(state => state.isLoading);

/**
 * Get error state
 * Usage: const error = useError();
 */
export const useError = () => 
  useCitationStore(state => state.error);