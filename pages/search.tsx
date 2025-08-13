//File: /pages/search.tsx
// ============================================================================
// AI-Powered Academic Search Page - Enterprise Edition with Security
// ============================================================================

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, AlertCircle, RefreshCw, CheckCircle2, 
  FileText, Sparkles, ArrowRight, Info, Loader2,
  BookOpen, ChevronRight, Zap, X, CheckSquare,
  Square, MinusSquare
} from 'lucide-react';
import { nanoid } from 'nanoid';
import SearchBar from '@/components/search/SearchBar';
import SearchResultCard from '@/components/search/SearchResultCard';
import { apiClient } from '@/lib/apiClient';
import { toast } from 'sonner';
import { useCanvasStore } from '@/stores/canvasStore';
import type { ProcessedDocument } from '@/types/api/documents';
import type { ComparisonNodeData } from '@/components/canvas/nodes/ComparisonNode';
import { NODE_TYPES } from '@/constants/canvas';
import { calculateNonOverlappingPosition } from '@/utils/canvas';
import { showToast } from '@/utils/toast';
import { logger } from '@/lib/utils/logger';
import { sanitizeSearchResult, sanitizeNodeContent, sanitizeHtml } from '@/utils/sanitizer';
import { useSearchSelectionStore } from '@/hooks/useSearchSelection';
import { useDebouncedCallback } from '@/hooks/useDebouncedCallback';
import { handleKeyboardClick, KEYS, announceToScreenReader } from '@/utils/accessibility';
import { Plus } from 'lucide-react';
// ============================================================================
// Types & Interfaces
// ============================================================================

interface SearchResult {
  paperId: string;
  title: string;
  abstract: string | null;
  year: number | null;
  authors: Array<{ name: string }>;
  citationCount: number;
  doi: string | null;
  aiSummary: {
    researchQuestion: string | null;
    methodology: string | null;
    keyFindings: string | null;
    aiConfidenceScore: number | null;
    aiError?: string;
  };
}

interface SearchResponse {
  results: SearchResult[];
  metadata: {
    query: string;
    totalFound: number;
    returned: number;
    successfulEnrichments: number;
    rateLimitRemaining?: number;
    tier?: string;
    processingTime?: string;
  };
}

interface AddedNodesState {
  [paperId: string]: {
    nodeId: string;
    timestamp: number;
    status: 'adding' | 'added' | 'duplicate' | 'error';
    error?: string;
  };
}

interface ComparisonResponse {
  id: string;
  commonThemes: Array<{ statement: string; sources: string[] }>;
  coreDifferences: Array<{ statement: string; sources: string[] }>;
  researchGaps: Array<{ statement: string; sources: string[] }>;
  methodologyMatrix: Array<{
    documentId: string;
    documentTitle: string;
    methodology: string;
    sampleSize: string;
    keyVariables: string;
  }>;
  metadata?: {
    documentCount: number;
    generatedAt: string;
    sourceTrackingEnabled: boolean;
  };
}

// ============================================================================
// Animation Variants
// ============================================================================

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -20 }
};

const scaleIn = {
  initial: { scale: 0.95, opacity: 0 },
  animate: { scale: 1, opacity: 1 },
  exit: { scale: 0.95, opacity: 0 }
};

const slideIn = {
  initial: { x: 100, opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: -100, opacity: 0 }
};

// ============================================================================
// Sub-components
// ============================================================================

const SearchResultSkeleton: React.FC = () => (
  <div className="bg-white dark:bg-gray-800 rounded-lg border-2 border-gray-200 dark:border-gray-700 p-6 animate-pulse">
    <div className="flex items-start justify-between gap-4 mb-4">
      <div className="flex-1">
        <div className="h-6 bg-gray-200 dark:bg-gray-700 rounded-md w-3/4 mb-2" />
        <div className="flex gap-4">
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-24" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-28" />
        </div>
      </div>
      <div className="w-9 h-9 bg-gray-200 dark:bg-gray-700 rounded" />
    </div>

    <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
      <div className="h-5 bg-blue-200 dark:bg-blue-800 rounded w-40 mb-3" />
      <div className="space-y-3">
        <div>
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32 mb-1" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full" />
        </div>
        <div>
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-28 mb-1" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-5/6" />
        </div>
      </div>
    </div>

    <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded-lg" />
  </div>
);

const ComparisonLoadingOverlay: React.FC<{ 
  progress: number; 
  total: number;
  onCancel: () => void;
}> = ({ progress, total, onCancel }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center"
  >
    <motion.div
      initial={{ scale: 0.9 }}
      animate={{ scale: 1 }}
      className="bg-white dark:bg-gray-800 rounded-2xl p-8 shadow-2xl max-w-md w-full mx-4"
    >
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center justify-center">
          <div className="relative">
            <Loader2 className="w-16 h-16 text-blue-500 animate-spin" />
            <Sparkles className="w-8 h-8 text-yellow-500 absolute top-0 right-0 animate-pulse" />
          </div>
        </div>
        <button
          onClick={onCancel}
          className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
          aria-label="Cancel comparison"
        >
          <X className="w-5 h-5 text-gray-500" />
        </button>
      </div>
      
      <h3 className="text-xl font-semibold text-center mb-2 text-gray-900 dark:text-gray-100">
        AI is Comparing Documents
      </h3>
      
      <p className="text-center text-gray-600 dark:text-gray-400 mb-6">
        Analyzing {total} documents for insights...
      </p>
      
      <div className="space-y-2">
        <div className="flex justify-between text-sm text-gray-600 dark:text-gray-400">
          <span>Progress</span>
          <span>{Math.round((progress / total) * 100)}%</span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
          <motion.div 
            className="bg-gradient-to-r from-blue-500 to-purple-500 h-full rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${(progress / total) * 100}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={total}
          />
        </div>
        <p className="text-xs text-center text-gray-500 dark:text-gray-500 mt-2">
          Document {progress} of {total}
        </p>
      </div>
      
      <button
        onClick={onCancel}
        className="w-full mt-6 px-4 py-2 text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 transition-colors"
      >
        Cancel Operation
      </button>
    </motion.div>
  </motion.div>
);

const SelectionToolbar: React.FC<{
  selectedCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onCompare: () => void;
  onBatchAdd: () => void;
  isComparing: boolean;
  isBatchAdding: boolean;
}> = ({ 
  selectedCount, 
  totalCount, 
  onSelectAll, 
  onClearSelection, 
  onCompare, 
  onBatchAdd,
  isComparing,
  isBatchAdding 
}) => {
  if (selectedCount === 0) return null;
  
  return (
    <motion.div
      variants={slideIn}
      initial="initial"
      animate="animate"
      exit="exit"
      className="fixed bottom-8 right-8 z-40"
    >
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex items-center gap-4">
          <div>
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
              {selectedCount} of {totalCount} selected
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              {selectedCount >= 2 ? 'Ready for comparison' : 'Select at least 2 for comparison'}
            </p>
          </div>
          <div className="flex gap-2">
            {selectedCount < totalCount && (
              <button
                onClick={onSelectAll}
                className="px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
                aria-label="Select all"
              >
                Select All
              </button>
            )}
            <button
              onClick={onClearSelection}
              className="px-3 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
              aria-label="Clear selection"
            >
              Clear
            </button>
            <button
              onClick={onBatchAdd}
              disabled={isBatchAdding}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Add selected to canvas"
            >
              {isBatchAdding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Adding...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Add to Canvas
                </>
              )}
            </button>
            <button
              onClick={onCompare}
              disabled={isComparing || selectedCount < 2}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-medium rounded-lg transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Compare selected documents"
            >
              {isComparing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Comparing...
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  Compare with AI
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

// ============================================================================
// Main Component
// ============================================================================

export default function SearchPage() {
  const router = useRouter();
  const compareAbortController = useRef<AbortController | null>(null);
  const searchResultsRef = useRef<HTMLDivElement>(null);
  
  // State
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchMetadata, setSearchMetadata] = useState<SearchResponse['metadata'] | null>(null);
  const [searchStartTime, setSearchStartTime] = useState<number>(0);
  const [addedNodes, setAddedNodes] = useState<AddedNodesState>({});
  const [isComparing, setIsComparing] = useState(false);
  const [compareProgress, setCompareProgress] = useState({ current: 0, total: 0 });
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [batchAddProgress, setBatchAddProgress] = useState({ current: 0, total: 0 });
  
  // Selection Store
  const {
    selectedDocuments,
    toggleSelection,
    selectRange,
    selectAll,
    clearSelection,
    isSelected,
    getSelectedIds,
    lastSelectedId,
    setShiftPressed,
  } = useSearchSelectionStore();
  
  // Canvas Store
  const {
    projectId,
    nodes,
    addNode,
    addNodes,
    isDocumentOnCanvas,
    setProjectId
  } = useCanvasStore();
  
  // Computed values
  const selectedCount = selectedDocuments.size;
  const selectedIds = useMemo(() => Array.from(selectedDocuments), [selectedDocuments]);
  
  // Initialize project if needed
  useEffect(() => {
    const initializeProject = async () => {
      if (!projectId) {
        try {
          // Try to get current project from localStorage or create new
          const storedProjectId = localStorage.getItem('currentProjectId');
          if (storedProjectId) {
            setProjectId(storedProjectId);
          } else {
            // Create a default project if none exists
            const response = await apiClient.post('/api/projects', {
              name: 'Research Project',
              description: 'Created from search page'
            });
            setProjectId(response.id);
            localStorage.setItem('currentProjectId', response.id);
          }
        } catch (error) {
          console.error('Failed to initialize project:', error);
          showToast.error('Failed to initialize project');
        }
      }
    };
    
    initializeProject();
  }, [projectId, setProjectId]);
  
  // Initialize with query from URL
  useEffect(() => {
    if (router.query.q && typeof router.query.q === 'string') {
      handleSearch(router.query.q);
    }
  }, [router.query.q]);
  
  // Keyboard event handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        setShiftPressed(true);
      }
      
      // Ctrl/Cmd + A to select all
      if ((e.metaKey || e.ctrlKey) && e.key === 'a' && searchResults.length > 0) {
        e.preventDefault();
        selectAll(searchResults.map(r => r.paperId));
        announceToScreenReader(`Selected all ${searchResults.length} results`);
      }
      
      // Escape to clear selection
      if (e.key === 'Escape' && selectedCount > 0) {
        clearSelection();
        announceToScreenReader('Selection cleared');
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        setShiftPressed(false);
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [searchResults, selectedCount, selectAll, clearSelection, setShiftPressed]);
  
  // Cleanup abort controller on unmount
  useEffect(() => {
    return () => {
      if (compareAbortController.current) {
        compareAbortController.current.abort();
      }
    };
  }, []);
  
  const handleSearch = async (query: string) => {
    setIsLoading(true);
    setError(null);
    setSearchStartTime(Date.now());
    setAddedNodes({});
    clearSelection();
    
    router.push({
      pathname: '/search',
      query: { q: query },
    }, undefined, { shallow: true });

    try {
      const response = await apiClient.post<SearchResponse>('/api/search/academic', { query });
      
      const searchTime = ((Date.now() - searchStartTime) / 1000).toFixed(2);
      
      // Sanitize search results
      const sanitizedResults = response.results.map(sanitizeSearchResult);
      
      setSearchResults(sanitizedResults);
      setSearchMetadata({
        ...response.metadata,
        processingTime: searchTime + 's',
      });
      
      announceToScreenReader(`Found ${response.metadata.returned} papers in ${searchTime} seconds`);
      
      toast.success(
        `Found ${response.metadata.returned} papers in ${searchTime}s`,
        {
          description: `${response.metadata.successfulEnrichments} with AI insights`,
        }
      );
    } catch (err: any) {
      console.error('Search error:', err);
      
      if (err.status === 429) {
        setError('You\'ve reached your search limit. Please try again later.');
        toast.error('Rate limit exceeded', {
          description: err.data?.error || 'Too many searches. Please wait a moment.',
        });
      } else if (err.status === 503) {
        setError('The search service is temporarily unavailable. Please try again in a few moments.');
      } else {
        setError('An unexpected error occurred. Please try again.');
      }
      
      announceToScreenReader('Search failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetry = () => {
    if (router.query.q && typeof router.query.q === 'string') {
      handleSearch(router.query.q);
    }
  };

  const handleAddToCanvas = useCallback(async (paperId: string) => {
    const result = searchResults.find(r => r.paperId === paperId);
    if (!result) return;
    
    // Check if already added or in progress
    const existingState = addedNodes[paperId];
    if (existingState) {
      if (existingState.status === 'adding') {
        showToast.info('Already adding to canvas...');
        return;
      }
      if (existingState.status === 'duplicate' || existingState.status === 'added') {
        showToast.info('Already on canvas', {
          description: 'This paper is already on your research canvas.',
          action: {
            label: 'View on Canvas',
            onClick: () => router.push(`/canvas?focus_node=${existingState.nodeId}`)
          }
        });
        return;
      }
    }
    
    // Set adding state
    setAddedNodes(prev => ({
      ...prev,
      [paperId]: {
        nodeId: '',
        timestamp: Date.now(),
        status: 'adding'
      }
    }));
    
    try {
      // Convert search result to ProcessedDocument
      const pdfDocument: ProcessedDocument = {
        id: paperId,
        title: sanitizeHtml(result.title),
        authors: result.authors.map(a => sanitizeHtml(a.name)),
        year: result.year,
        abstract: sanitizeHtml(result.abstract || ''),
        keywords: [],
        pdf_url: result.doi ? `https://doi.org/${result.doi}` : '',
        status: 'processed',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        analysis_result: result.aiSummary ? {
          summary: sanitizeHtml(result.aiSummary.keyFindings || ''),
          key_findings: result.aiSummary.keyFindings ? [sanitizeHtml(result.aiSummary.keyFindings)] : [],
          methodology: sanitizeHtml(result.aiSummary.methodology || ''),
          research_questions: result.aiSummary.researchQuestion ? [sanitizeHtml(result.aiSummary.researchQuestion)] : [],
          limitations: [],
          future_work: [],
          confidence_score: result.aiSummary.aiConfidenceScore || 0
        } : undefined
      };
      
      // Calculate position for new node
      const position = calculateNonOverlappingPosition(
        { x: 100 + (nodes.length * 50), y: 100 + (nodes.length * 30) },
        nodes,
        { width: 300, height: 200 }
      );
      
      // Create the node
      const nodeId = nanoid();
      const newNode = {
        id: nodeId,
        type: NODE_TYPES.PDF,
        position,
        data: pdfDocument
      };
      
      const addResult = await addNode(newNode);
      
      if (addResult.success) {
        setAddedNodes(prev => ({
          ...prev,
          [paperId]: {
            nodeId: addResult.nodeId,
            timestamp: Date.now(),
            status: addResult.isDuplicate ? 'duplicate' : 'added'
          }
        }));
        
        if (!addResult.isDuplicate) {
          showToast.success('Added to canvas', {
            description: 'Paper has been added to your research canvas.',
            action: {
              label: 'View on Canvas',
              onClick: () => router.push(`/canvas?focus_node=${addResult.nodeId}`)
            }
          });
          announceToScreenReader('Paper added to canvas');
        }
      } else if (addResult.error) {
        throw new Error(addResult.error.message);
      }
    } catch (error: any) {
      logger.error('Failed to add paper to canvas:', error);
      
      setAddedNodes(prev => ({
        ...prev,
        [paperId]: {
          nodeId: '',
          timestamp: Date.now(),
          status: 'error',
          error: error.message
        }
      }));
      
      showToast.error('Failed to add to canvas', {
        description: error.message || 'An unexpected error occurred.',
        action: {
          label: 'Retry',
          onClick: () => handleAddToCanvas(paperId)
        }
      });
    }
  }, [searchResults, nodes, addNode, addedNodes, router]);

  const handleToggleSelect = useCallback((paperId: string, event?: React.MouseEvent) => {
    if (event?.shiftKey && lastSelectedId) {
      // Shift+click for range selection
      const allIds = searchResults.map(r => r.paperId);
      selectRange(lastSelectedId, paperId, allIds);
      announceToScreenReader(`Selected range of papers`);
    } else {
      toggleSelection(paperId);
      const wasSelected = isSelected(paperId);
      announceToScreenReader(wasSelected ? 'Paper deselected' : 'Paper selected');
    }
  }, [searchResults, toggleSelection, selectRange, lastSelectedId, isSelected]);

  const handleSelectAll = useCallback(() => {
    const allIds = searchResults.map(r => r.paperId);
    selectAll(allIds);
    announceToScreenReader(`Selected all ${allIds.length} papers`);
  }, [searchResults, selectAll]);

  const handleClearSelection = useCallback(() => {
    clearSelection();
    announceToScreenReader('Selection cleared');
  }, [clearSelection]);

  const handleBatchAddToCanvas = useCallback(async () => {
    if (selectedIds.length === 0) return;
    
    setIsBatchAdding(true);
    setBatchAddProgress({ current: 0, total: selectedIds.length });
    
    try {
      const selectedPapers = searchResults.filter(r => selectedIds.includes(r.paperId));
      const nodesToAdd = [];
      const skippedDuplicates = [];
      
      for (let i = 0; i < selectedPapers.length; i++) {
        const paper = selectedPapers[i];
        setBatchAddProgress({ current: i + 1, total: selectedIds.length });
        
        // Skip if already on canvas
        if (addedNodes[paper.paperId]?.status === 'added' || 
            addedNodes[paper.paperId]?.status === 'duplicate') {
          skippedDuplicates.push(paper.paperId);
          continue;
        }
        
        const pdfDocument: ProcessedDocument = {
          id: paper.paperId,
          title: sanitizeHtml(paper.title),
          authors: paper.authors.map(a => sanitizeHtml(a.name)),
          year: paper.year,
          abstract: sanitizeHtml(paper.abstract || ''),
          keywords: [],
          pdf_url: paper.doi ? `https://doi.org/${paper.doi}` : '',
          status: 'processed',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        
        const position = calculateNonOverlappingPosition(
          { x: 200 + (i * 100), y: 200 + (i * 50) },
          nodes,
          { width: 300, height: 200 }
        );
        
        const nodeId = nanoid();
        nodesToAdd.push({
          id: nodeId,
          type: NODE_TYPES.PDF,
          position,
          data: pdfDocument
        });
      }
      
      if (nodesToAdd.length > 0) {
        const results = await addNodes(nodesToAdd);
        
        // Update added nodes state
        results.successful.forEach((nodeId, documentId) => {
          setAddedNodes(prev => ({
            ...prev,
            [documentId]: {
              nodeId,
              timestamp: Date.now(),
              status: 'added'
            }
          }));
        });
        
        if (results.successful.size > 0) {
          showToast.success(`Added ${results.successful.size} papers to canvas`, {
            description: skippedDuplicates.length > 0 
              ? `${skippedDuplicates.length} were already on canvas` 
              : undefined,
            action: {
              label: 'View on Canvas',
              onClick: () => router.push('/canvas')
            }
          });
        }
        
        if (results.failed.size > 0) {
          showToast.error(`Failed to add ${results.failed.size} papers`);
        }
      } else {
        showToast.info('All selected papers are already on canvas');
      }
      
      clearSelection();
      
    } catch (error) {
      console.error('Failed to batch add papers:', error);
      showToast.error('Failed to add papers to canvas');
    } finally {
      setIsBatchAdding(false);
      setBatchAddProgress({ current: 0, total: 0 });
    }
  }, [selectedIds, searchResults, nodes, addNodes, addedNodes, clearSelection, router]);

  const handleCompareSelected = useCallback(async () => {
    if (selectedIds.length < 2) {
      showToast.warning('Select at least 2 papers to compare');
      return;
    }
    
    setIsComparing(true);
    setCompareProgress({ current: 0, total: selectedIds.length });
    
    // Create abort controller for cancellation
    compareAbortController.current = new AbortController();
    
    try {
      // First, add all selected papers to canvas
      const selectedPapers = searchResults.filter(r => selectedIds.includes(r.paperId));
      const nodeIds: string[] = [];
      
      for (let i = 0; i < selectedPapers.length; i++) {
        const paper = selectedPapers[i];
        setCompareProgress({ current: i + 1, total: selectedIds.length });
        
        // Check for abort
        if (compareAbortController.current.signal.aborted) {
          throw new Error('Comparison cancelled');
        }
        
        // Skip if already on canvas
        if (addedNodes[paper.paperId]) {
          nodeIds.push(addedNodes[paper.paperId].nodeId);
          continue;
        }
        
        const pdfDocument: ProcessedDocument = {
          id: paper.paperId,
          title: sanitizeHtml(paper.title),
          authors: paper.authors.map(a => sanitizeHtml(a.name)),
          year: paper.year,
          abstract: sanitizeHtml(paper.abstract || ''),
          keywords: [],
          pdf_url: paper.doi ? `https://doi.org/${paper.doi}` : '',
          status: 'processed',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        
        const position = calculateNonOverlappingPosition(
          { x: 200 + (i * 100), y: 200 + (i * 50) },
          nodes,
          { width: 300, height: 200 }
        );
        
        const nodeId = nanoid();
        const newNode = {
          id: nodeId,
          type: NODE_TYPES.PDF,
          position,
          data: pdfDocument
        };
        
        const result = await addNode(newNode);
        if (result.success) {
          nodeIds.push(result.nodeId);
          setAddedNodes(prev => ({
            ...prev,
            [paper.paperId]: {
              nodeId: result.nodeId,
              timestamp: Date.now(),
              status: 'added'
            }
          }));
        }
      }
      
       // Now compare the documents
      const documentIds = selectedPapers.map(p => p.paperId);
      
      const loadingToastId = showToast.loading('AI is analyzing and comparing documents...');
      
      const response = await apiClient.post<ComparisonResponse>(
        '/api/projects/compare-documents',
        { documentIds },
        { signal: compareAbortController.current.signal }
      );
      
      // Map the response to the correct ComparisonNodeData structure
      const comparisonData: ComparisonNodeData = {
  commonThemes: response.commonThemes,
  coreDifferences: response.coreDifferences,
  researchGaps: response.researchGaps,
  methodologyMatrix: response.methodologyMatrix,
  nodeType: 'comparison' as const,
  createdAt: new Date().toISOString(),
  comparisonId: response.id,
  metadata: response.metadata || {
    documentCount: documentIds.length,
    generatedAt: new Date().toISOString(),
    sourceTrackingEnabled: true
  }
};
      
      // Sanitize the mapped data
      const sanitizedData = sanitizeNodeContent(comparisonData) as ComparisonNodeData;
      
      // Create comparison node
      const avgX = nodeIds.reduce((sum, _, i) => sum + 200 + (i * 100), 0) / nodeIds.length;
      const avgY = 400;
      
      const comparisonPosition = calculateNonOverlappingPosition(
        { x: avgX, y: avgY },
        nodes,
        { width: 500, height: 400 }
      );
      
      const comparisonNode = {
        id: nanoid(),
        type: 'comparison' as const,
        position: comparisonPosition,
        data: sanitizedData
      };
      
      const compResult = await addNode(comparisonNode);
      
      showToast.dismiss(loadingToastId);
      
      if (compResult.success) {
        showToast.success('Comparison complete!', {
          description: `Analyzed ${selectedIds.length} papers and created insights.`,
          action: {
            label: 'View on Canvas',
            onClick: () => router.push(`/canvas?focus_node=${compResult.nodeId}`)
          }
        });
        
        announceToScreenReader('Comparison complete. Navigating to canvas.');
        
        // Navigate to canvas with focus on comparison node
        setTimeout(() => {
          router.push(`/canvas?focus_node=${compResult.nodeId}`);
        }, 1500);
      }
      
      clearSelection();
      
    } catch (error: any) {
      if (error.message === 'Comparison cancelled' || error.name === 'AbortError') {
        showToast.info('Comparison cancelled');
        announceToScreenReader('Comparison cancelled');
      } else {
        logger.error('Failed to compare documents:', error);
        showToast.error('Failed to compare documents', {
          description: error.message || 'Please try again later.',
          action: {
            label: 'Retry',
            onClick: handleCompareSelected
          }
        });
      }
    } finally {
      setIsComparing(false);
      setCompareProgress({ current: 0, total: 0 });
      compareAbortController.current = null;
    }
  }, [selectedIds, searchResults, nodes, addNode, addedNodes, router, clearSelection]);

  const handleCancelComparison = useCallback(() => {
    if (compareAbortController.current) {
      compareAbortController.current.abort();
    }
  }, []);

  // Debounced save selection
  const [debouncedSaveSelection] = useDebouncedCallback(
    () => {
      // Save selection to localStorage for persistence
      localStorage.setItem('search-selection', JSON.stringify(Array.from(selectedDocuments)));
    },
    500,
    [selectedDocuments]
  );
  
  useEffect(() => {
    debouncedSaveSelection();
  }, [selectedDocuments, debouncedSaveSelection]);

  return (
    <>
      <Head>
        <title>AI-Powered Academic Search | ResearchMate</title>
        <meta name="description" content="Search academic papers with AI-generated insights" />
      </Head>

      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        {/* Header */}
        <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-3">
                  <Search className="w-8 h-8" />
                  AI-Powered Academic Search
                </h1>
                <p className="mt-2 text-gray-600 dark:text-gray-400">
                  Discover papers with structured AI insights • Powered by Semantic Scholar
                </p>
              </div>
              
              {/* Quick Actions */}
              <div className="flex items-center gap-4">
                {projectId && (
                  <button
                    onClick={() => router.push('/canvas')}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg transition-colors"
                    aria-label="View research canvas"
                  >
                    <BookOpen className="w-4 h-4" />
                    View Canvas
                  </button>
                )}
                
                {searchMetadata && searchResults.length > 0 && (
                  <div className="text-right text-sm text-gray-600 dark:text-gray-400">
                    <p>{searchMetadata.totalFound} results found</p>
                    <p>Search time: {searchMetadata.processingTime}</p>
                    {searchMetadata.rateLimitRemaining !== undefined && (
                      <p className="text-xs mt-1">
                        {searchMetadata.rateLimitRemaining} searches remaining
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Search Bar */}
            <SearchBar 
              onSearch={handleSearch}
              isLoading={isLoading}
              autoFocus={true}
            />
            
            {/* Selection info */}
            {selectedCount > 0 && (
              <div className="mt-4 flex items-center gap-4 text-sm">
                <span className="text-gray-600 dark:text-gray-400">
                  {selectedCount} selected
                </span>
                <button
                  onClick={handleSelectAll}
                  className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Select all
                </button>
                <button
                  onClick={handleClearSelection}
                  className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                >
                  Clear selection
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main 
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"
          ref={searchResultsRef}
        >
          {/* Error State */}
          {error && !isLoading && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-8"
            >
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6">
                <div className="flex items-start gap-4">
                  <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h3 className="text-lg font-medium text-red-900 dark:text-red-100 mb-2">
                      Search Error
                    </h3>
                    <p className="text-red-700 dark:text-red-300 mb-4">{error}</p>
                    <div className="flex gap-3">
                      <button
                        onClick={handleRetry}
                        className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
                        aria-label="Retry search"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Try Again
                      </button>
                      <a
                        href="mailto:support@researchmate.ai"
                        className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-red-200 dark:border-red-700 text-red-700 dark:text-red-300 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      >
                        Contact Support
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="space-y-4" aria-live="polite" aria-busy="true">
              <p className="sr-only">Loading search results...</p>
              {Array.from({ length: 5 }).map((_, i) => (
                <SearchResultSkeleton key={i} />
              ))}
            </div>
          )}

          {/* No Results State */}
          {!isLoading && !error && searchResults.length === 0 && searchMetadata && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-16"
            >
              <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <h2 className="text-2xl font-medium text-gray-900 dark:text-gray-100 mb-2">
                No results found
              </h2>
              <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto">
                Try adjusting your search terms or using different keywords.
              </p>
            </motion.div>
          )}

          {/* Results List */}
          {!isLoading && !error && searchResults.length > 0 && (
            <>
              <div className="space-y-4 mb-24" role="list" aria-label="Search results">
                <AnimatePresence mode="popLayout">
                  {searchResults.map((result, index) => (
                    <motion.div
                      key={result.paperId}
                      variants={fadeInUp}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                      transition={{ delay: index * 0.05 }}
                      role="listitem"
                    >
                      <SearchResultCard
                        result={result}
                        isSelected={isSelected(result.paperId)}
                        isAdded={!!addedNodes[result.paperId]}
                        addedStatus={addedNodes[result.paperId]?.status}
                        onAddToCanvas={handleAddToCanvas}
                        onToggleSelect={(paperId, event) => handleToggleSelect(paperId, event)}
                        onKeyDown={(e) => {
                          if (e.key === KEYS.SPACE || e.key === KEYS.ENTER) {
                            e.preventDefault();
                            handleToggleSelect(result.paperId);
                          }
                        }}
                        tabIndex={0}
                        aria-selected={isSelected(result.paperId)}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          )}

          {/* Initial State */}
          {!searchMetadata && !isLoading && !error && (
            <motion.div
              variants={scaleIn}
              initial="initial"
              animate="animate"
              className="text-center py-16"
            >
              <Sparkles className="w-16 h-16 text-blue-500 mx-auto mb-4" />
              <h2 className="text-2xl font-medium text-gray-900 dark:text-gray-100 mb-2">
                Start Your AI-Powered Search
              </h2>
              <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-8">
                Enter your research query above to discover papers with AI-generated insights.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  Structured AI summaries
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  Add to research canvas
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  Compare multiple papers
                </div>
              </div>
            </motion.div>
          )}
        </main>

        {/* Batch Add Progress */}
        {isBatchAdding && (
          <div className="fixed top-4 right-4 z-50">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 p-4">
              <div className="flex items-center gap-3 mb-2">
                <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  Adding papers to canvas...
                </span>
              </div>
              <div className="w-48 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div 
                  className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${(batchAddProgress.current / batchAddProgress.total) * 100}%` }}
                  role="progressbar"
                  aria-valuenow={batchAddProgress.current}
                  aria-valuemin={0}
                  aria-valuemax={batchAddProgress.total}
                />
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                {batchAddProgress.current} of {batchAddProgress.total}
              </p>
            </div>
          </div>
        )}

        {/* Selection Toolbar */}
        <AnimatePresence>
          {selectedCount > 0 && (
            <SelectionToolbar
              selectedCount={selectedCount}
              totalCount={searchResults.length}
              onSelectAll={handleSelectAll}
              onClearSelection={handleClearSelection}
              onCompare={handleCompareSelected}
              onBatchAdd={handleBatchAddToCanvas}
              isComparing={isComparing}
              isBatchAdding={isBatchAdding}
            />
          )}
        </AnimatePresence>
        
        {/* Comparison Loading Overlay */}
        <AnimatePresence>
          {isComparing && (
            <ComparisonLoadingOverlay 
              progress={compareProgress.current} 
              total={compareProgress.total}
              onCancel={handleCancelComparison}
            />
          )}
        </AnimatePresence>
      </div>
    </>
  );
}