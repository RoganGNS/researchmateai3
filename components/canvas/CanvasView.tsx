// File: /components/canvas/CanvasView.tsx
// ============================================================================
// Canvas View Component - Enhanced with Citation Management
// ============================================================================

'use client';

import React, { memo, useMemo, useCallback, useEffect, useRef, useState } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  ReactFlowInstance,
  Viewport,
  MarkerType,
  Connection,
  NodeProps,
  NodeMouseHandler,
  OnSelectionChangeParams,
  Node,
  Edge,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { useRouter } from 'next/router';
import { nanoid } from 'nanoid';
import { AnimatePresence, motion } from 'framer-motion';
import { 
  AlertCircle, Check, Clock, Plus, History, 
  Undo2, Redo2, Save, Loader2, ZoomIn, BookOpen 
} from 'lucide-react';

// Import contexts
import { CanvasProvider } from '@/contexts/CanvasContext';

// Import types
import type { ProcessedDocument } from '@/types/api/documents';
import { isProcessedDocument } from '@/types/api/documents';
import type { NoteNodeData } from '@/components/canvas/nodes/NoteNode';
import type { ComparisonNodeData } from '@/components/canvas/nodes/ComparisonNode';
import type { Citation } from '@/lib/types';

// Import utilities
import { calculateNonOverlappingPosition } from '@/utils/canvas';
import { NODE_TYPES, type NodeType } from '@/constants/canvas';
import { 
  type NodeContextMenuData, 
  type PdfNodeContextMenuData,
  type PdfNodeData,
  isPdfNodeContextMenuData 
} from '@/types/canvas/menus';
import { calculateNewNodePosition } from '@/utils/canvas';
import { sanitizeNodeContent, sanitizeHtml, sanitizeUrl } from '@/utils/sanitizer';
import { useThrottledCallback } from '@/hooks/useThrottledCallback';
import { useDebouncedCallback } from '@/hooks/useDebouncedCallback';
import { EmptyCanvasState } from '@/components/canvas/EmptyState';
import { showToast } from '@/utils/toast';
import { logger } from '@/lib/utils/logger';

// Import hooks
import { useContextMenu } from '@/hooks/useContextMenu';
import { useBatchOperation } from '@/hooks/useBatchOperation';

// Import store
import { 
  useCanvasStore, 
  useCanvasNodes, 
  useCanvasEdges,
  useCanvasSyncStatus,
  useCanvasHistory,
  useCanvasProjectId,
  type CanvasNodeData 
} from '@/stores/canvasStore';

// Import Citation Store - NEW
import { useCitationStore, useCitationCount } from '@/stores/citationStore';

// Import components
import NoteNode from './nodes/NoteNode';
import PdfNode from './nodes/PdfNode';
import ComparisonNode from './nodes/ComparisonNode';
import SourcePanel from './panels/SourcePanel';
import { ComparisonHistoryPanel } from './panels/ComparisonHistoryPanel';
import { ContextMenu } from './menus/ContextMenu';
import { PdfNodeMenu } from './menus/PdfNodeMenu';
import CanvasPaneMenu from '@/components/canvas/menus/CanvasPaneMenu';

// Import Citation Components - NEW
import { CitationManagerPanel } from '@/components/canvas/panels/CitationManagerPanel';
import { CitationManagerButton } from '@/components/citation/CitationManagerToggle';

// Import API client
import { apiClient } from '@/lib/apiClient';

// ============================================================================
// Types & Interfaces
// ============================================================================

interface CanvasViewProps {
  projectId: string;
  userId?: string;
}

interface KeyboardDragDetail {
  format: string;
  data: string;
  sourceElement?: HTMLElement;
}

interface KeyboardDragEvent extends CustomEvent<KeyboardDragDetail> {
  detail: KeyboardDragDetail;
}

interface TopicNetworkResponse {
  coreTheme: string;
  subThemes: string[];
}

interface ComparisonResponse {
  id: string;
  commonThemes: string[];
  coreDifferences: string[];
  researchGaps: string[];
  methodologyMatrix: Array<{
    documentTitle: string;
    methodology: string;
    sampleSize: string;
    keyVariables: string;
  }>;
}

// ============================================================================
// Constants
// ============================================================================

const DEFAULT_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 1 };
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.5;
const TRANSLATE_EXTENT: [[number, number], [number, number]] = [[-2000, -2000], [2000, 2000]];
const POSITION_UPDATE_THROTTLE_MS = 300;
const SYNC_DEBOUNCE_MS = 1000;

const NODE_COLORS = {
  note: '#fbbf24',
  pdf: '#3b82f6',
  comparison: '#6b7280',
  default: '#e5e7eb',
} as const;

const DRAG_DATA_FORMATS = {
  PDF: 'application/researchmate-pdf',
} as const;

const DEFAULT_EDGE_CONFIG = {
  type: 'default',
  animated: true,
  style: {
    stroke: '#94a3b8',
    strokeWidth: 2,
  },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    width: 24,
    height: 24,
  },
};

// ============================================================================
// Animation Variants
// ============================================================================

const focusAnimation = {
  initial: { scale: 1, opacity: 1 },
  focus: { 
    scale: [1, 1.05, 1],
    opacity: [1, 0.8, 1],
    transition: {
      duration: 0.8,
      ease: "easeInOut"
    }
  }
};

// ============================================================================
// Node factory functions with sanitization
// ============================================================================

export const createNode = {
  note: (id: string, position: { x: number; y: number }, data: Partial<NoteNodeData> = {}): Node<NoteNodeData> => ({
    id,
    type: 'note',
    position,
    data: sanitizeNodeContent({
      text: '',
      ...data,
    }),
  }),
  
  pdf: (id: string, position: { x: number; y: number }, data: ProcessedDocument): Node<ProcessedDocument> => ({
    id,
    type: 'pdf',
    position,
    data: sanitizeNodeContent(data),
  }),
  
  comparison: (id: string, position: { x: number; y: number }, data: ComparisonNodeData): Node<ComparisonNodeData> => ({
    id,
    type: 'comparison',
    position,
    data: sanitizeNodeContent({
      ...data,
      nodeType: 'comparison',
      createdAt: new Date().toISOString(),
    }),
  }),
} as const;

// ============================================================================
// Sub-components
// ============================================================================

const SaveStatusIndicator = memo<{ 
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSaved?: Date | null;
}>(({ syncStatus, lastSaved }) => {
  const getStatusConfig = () => {
    switch (syncStatus) {
      case 'syncing':
        return {
          icon: Loader2,
          text: 'Saving...',
          className: 'bg-blue-50 border-blue-200 text-blue-700',
          iconClassName: 'text-blue-500 animate-spin',
        };
      case 'synced':
        return {
          icon: Check,
          text: 'All changes saved',
          className: 'bg-green-50 border-green-200 text-green-700',
          iconClassName: 'text-green-500',
        };
      case 'error':
        return {
          icon: AlertCircle,
          text: 'Error saving',
          className: 'bg-red-50 border-red-200 text-red-700',
          iconClassName: 'text-red-500',
        };
      case 'idle':
        if (lastSaved) {
          return {
            icon: Check,
            text: 'All changes saved',
            className: 'bg-gray-50 border-gray-200 text-gray-600 opacity-75',
            iconClassName: 'text-gray-500',
          };
        }
        return null;
      default:
        return null;
    }
  };

  const config = getStatusConfig();
  if (!config) return null;

  const Icon = config.icon;

  return (
    <div className={`
      absolute top-4 right-4 z-10 
      flex items-center gap-2 px-3 py-2 
      border rounded-lg shadow-sm text-sm font-medium
      transition-all duration-200 ease-in-out
      ${config.className}
    `}>
      <Icon size={16} className={config.iconClassName} />
      <span>{config.text}</span>
      {lastSaved && (syncStatus === 'synced' || syncStatus === 'idle') && (
        <span className="text-xs opacity-75 ml-1">
          {lastSaved.toLocaleTimeString([], { 
            hour: '2-digit', 
            minute: '2-digit' 
          })}
        </span>
      )}
    </div>
  );
});

SaveStatusIndicator.displayName = 'SaveStatusIndicator';

const FocusOverlay = memo<{ nodeId: string }>(({ nodeId }) => {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 pointer-events-none z-50"
    >
      <div className="absolute inset-0 bg-gradient-to-r from-blue-500/10 to-purple-500/10 animate-pulse" />
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
        <motion.div
          animate={{
            scale: [1, 1.5, 1],
            opacity: [0.5, 0, 0.5],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className="w-64 h-64 rounded-full border-4 border-blue-500"
        />
      </div>
      <div className="absolute top-8 left-1/2 transform -translate-x-1/2">
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="bg-blue-600 text-white px-4 py-2 rounded-full shadow-lg flex items-center gap-2"
        >
          <ZoomIn className="w-4 h-4" />
          <span className="text-sm font-medium">Focusing on new node...</span>
        </motion.div>
      </div>
    </motion.div>
  );
});

FocusOverlay.displayName = 'FocusOverlay';

// ============================================================================
// Main Component
// ============================================================================

const CanvasViewInner: React.FC<CanvasViewProps> = ({ projectId, userId }) => {
  const router = useRouter();
  const rfInstanceRef = useRef<ReactFlowInstance | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const focusTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Zustand store hooks
  const nodes = useCanvasNodes();
  const edges = useCanvasEdges();
  const syncStatus = useCanvasSyncStatus();
  const storeProjectId = useCanvasProjectId();
  const { canUndo, canRedo, undo, redo } = useCanvasHistory();
  const {
    setProjectId,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
    addNode,
    addEdge,
    updateNode,
    deleteNode,
    deleteNodes,
    loadCanvasData,
    syncWithBackend,
    findNodeByDocumentId,
    updateNodePosition,
    updateMultipleNodePositions,
  } = useCanvasStore();

  // Citation store hooks - FIXED
  const citationCount = useCitationCount();
  const { addCitation } = useCitationStore(); // Changed from generateCitation to addCitation

  // Context menu hooks
  const nodeContextMenu = useContextMenu<NodeContextMenuData>();
  const paneContextMenu = useContextMenu();

  // Local state
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showCitationPanel, setShowCitationPanel] = useState(false); // NEW
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [focusingNodeId, setFocusingNodeId] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isUpdatingPosition, setIsUpdatingPosition] = useState(false);

  // Batch operation hook
  const batchOperation = useBatchOperation<Node, ComparisonResponse>({
    batchSize: 5,
    onProgress: (completed, total) => {
      setBatchProgress({ current: completed, total });
    },
    onBatchComplete: (index, result) => {
      logger.info(`Batch ${index + 1} completed:`, { comparisonId: result.id });
    },
    onBatchError: (index, error) => {
      logger.error(`Batch ${index + 1} failed:`, { error });
      showToast.error(`Failed to compare batch ${index + 1}`, {
        description: 'Check console for details.'
      });
    },
  });

  // Listen for citation manager events - NEW
  useEffect(() => {
    const handleOpenCitationManager = () => setShowCitationPanel(true);
    const handleCloseCitationManager = () => setShowCitationPanel(false);
    const handleToggleCitationManager = (e: CustomEvent) => {
      if (e.detail?.open !== undefined) {
        setShowCitationPanel(e.detail.open);
      } else {
        setShowCitationPanel(prev => !prev);
      }
    };

    window.addEventListener('open-citation-manager', handleOpenCitationManager);
    window.addEventListener('close-citation-manager', handleCloseCitationManager);
    window.addEventListener('toggle-citation-manager' as any, handleToggleCitationManager);

    return () => {
      window.removeEventListener('open-citation-manager', handleOpenCitationManager);
      window.removeEventListener('close-citation-manager', handleCloseCitationManager);
      window.removeEventListener('toggle-citation-manager' as any, handleToggleCitationManager);
    };
  }, []);

  // Generate citations for selected PDF nodes - FIXED
  const handleGenerateBulkCitations = useCallback(async () => {
    const selectedPdfNodes = nodes.filter(
      node => selectedNodeIds.includes(node.id) && node.type === NODE_TYPES.PDF
    );

    if (selectedPdfNodes.length === 0) {
      showToast.warning('No PDF documents selected');
      return;
    }

    let successCount = 0;
    let failureCount = 0;

    for (const node of selectedPdfNodes) {
      try {
        const document = node.data as ProcessedDocument;
        
        // Generate citation via API
        const response = await apiClient.post<{
          formats: Citation['formats'];
          metadata: any;
        }>('/api/citations/generate', {
          title: document.title,
          authors: document.authors,
          year: document.year,
          journal: document.journal,
          doi: document.doi,
          url: document.pdf_url,
        });

        // Add to citation store using addCitation instead of generateCitation
        const citationId = addCitation({
          sourceTitle: document.title,
          formats: response.formats,
          metadata: {
  authors: document.authors,
  year: document.year !== null ? document.year : undefined,
  journal: document.journal,
  doi: document.doi,
            url: document.pdf_url,
            generatedAt: new Date().toISOString(),
          },
          tags: ['canvas-bulk', `node-${node.id}`],
          notes: `Generated from canvas node: ${node.id}`,
        });

        successCount++;
        logger.info('Citation generated for node', { nodeId: node.id, citationId });
      } catch (error) {
        logger.error('Failed to generate citation for node', { error, nodeId: node.id });
        failureCount++;
      }
    }

    if (successCount > 0) {
      showToast.success(`Generated ${successCount} citation${successCount > 1 ? 's' : ''}`, {
        description: failureCount > 0 ? `${failureCount} failed` : undefined,
        action: {
          label: 'View',
          onClick: () => setShowCitationPanel(true),
        },
      });
    } else {
      showToast.error('Failed to generate citations');
    }
  }, [selectedNodeIds, nodes, addCitation]); // Changed dependency from generateCitation to addCitation

  // Throttled position update with error handling
  const handleNodePositionUpdate = useThrottledCallback(
    async (nodeId: string, position: { x: number; y: number }) => {
      try {
        setIsUpdatingPosition(true);
        updateNodePosition(nodeId, position);
        
        // Sync to backend
        if (projectId) {
          await apiClient.patch(`/api/projects/${projectId}/sync`, {
            updatedNodes: [{
              id: nodeId,
              project_id: projectId,
              position,
            }],
          });
        }
      } catch (error: any) {
        logger.error('Failed to update node position:', { error, nodeId });
        showToast.error('Failed to save position', {
          description: 'Your changes may not be saved. Please try again.',
          action: {
            label: 'Retry',
            onClick: () => handleNodePositionUpdate(nodeId, position),
          },
        });
      } finally {
        setIsUpdatingPosition(false);
      }
    },
    POSITION_UPDATE_THROTTLE_MS,
    [projectId, updateNodePosition]
  );

  // Debounced sync with error handling
  const [debouncedSync] = useDebouncedCallback(
    async () => {
      try {
        const synced = await syncWithBackend();
        if (synced) {
          setLastSaved(new Date());
          showToast.success('Canvas saved', {
            duration: 2000,
          });
        }
      } catch (error: any) {
        logger.error('Failed to sync canvas:', { error });
        showToast.error('Failed to sync changes', {
          description: 'Your changes may not be saved.',
          action: {
            label: 'Retry',
            onClick: () => debouncedSync(),
          },
        });
      }
    },
    SYNC_DEBOUNCE_MS,
    [syncWithBackend]
  );

  // Initialize project ID
  useEffect(() => {
    if (projectId && projectId !== storeProjectId) {
      setProjectId(projectId);
      loadCanvasFromBackend();
    }
  }, [projectId, storeProjectId, setProjectId]);

  // Load canvas data from backend with error handling
  const loadCanvasFromBackend = useCallback(async () => {
    if (!projectId) return;
    
    try {
      const response = await apiClient.get(`/api/projects/${projectId}/canvas`);
      
      // Sanitize loaded data
      const convertedNodes = response.nodes.map((node: any) => ({
        id: node.id,
        type: node.type,
        position: node.position,
        data: sanitizeNodeContent(node.content),
      }));
      
      const convertedEdges = response.edges.map((edge: any) => ({
        id: edge.id,
        source: edge.source_node_id,
        target: edge.target_node_id,
        ...DEFAULT_EDGE_CONFIG,
      }));
      
      loadCanvasData(convertedNodes, convertedEdges);
      setLastSaved(new Date());
    } catch (error: any) {
      logger.error('Failed to load canvas:', { error, projectId });
      showToast.error('Failed to load canvas', {
        description: 'Please refresh the page to try again.',
        action: {
          label: 'Refresh',
          onClick: () => window.location.reload(),
        },
      });
    }
  }, [projectId, loadCanvasData]);

  // Handle focus node from URL query
  useEffect(() => {
    const focusNodeId = router.query.focus_node as string;
    if (focusNodeId && rfInstanceRef.current) {
      const node = nodes.find(n => n.id === focusNodeId);
      if (node) {
        setFocusingNodeId(focusNodeId);
        
        // Cinematic zoom and pan to node
        rfInstanceRef.current.fitView({
          padding: 0.5,
          duration: 800,
          nodes: [node],
        });
        
        // Clear focus after animation
        focusTimeoutRef.current = setTimeout(() => {
          setFocusingNodeId(null);
          
          // Remove query parameter
          const { focus_node, ...restQuery } = router.query;
          router.replace({
            pathname: router.pathname,
            query: restQuery,
          }, undefined, { shallow: true });
        }, 3000);
      }
    }
    
    return () => {
      if (focusTimeoutRef.current) {
        clearTimeout(focusTimeoutRef.current);
      }
    };
  }, [router.query.focus_node, nodes, router]);

  // Auto-sync with backend
  useEffect(() => {
    const syncInterval = setInterval(() => {
      debouncedSync();
    }, 30000);
    
    return () => clearInterval(syncInterval);
  }, [debouncedSync]);

  // Handle selection changes
  const handleSelectionChange = useCallback((params: OnSelectionChangeParams) => {
    const selectedPdfNodeIds = params.nodes
      .filter(node => node.type === NODE_TYPES.PDF)
      .map(node => node.id);
    
    setSelectedNodeIds(selectedPdfNodeIds);
  }, []);

  // Handle node text change with sanitization
  const handleNodeTextChange = useCallback((nodeId: string, newText: string) => {
    try {
      const sanitizedText = sanitizeHtml(newText);
      updateNode(nodeId, { text: sanitizedText });
    } catch (error: any) {
      logger.error('Failed to update node text:', { error, nodeId });
      showToast.error('Failed to update text');
    }
  }, [updateNode]);

  // Handle node context menu
  const handleNodeContextMenu: NodeMouseHandler = useCallback((event, node) => {
    event.preventDefault();
    
    const nodeType = node.type as NodeType;
    if (!Object.values(NODE_TYPES).includes(nodeType)) {
      logger.warn(`Unknown node type for context menu: ${node.type}`);
      return;
    }
    
    const contextData: NodeContextMenuData = {
      ...node.data,
      nodeId: node.id,
      nodeType: nodeType,
    } as NodeContextMenuData;
    
    nodeContextMenu.handleContextMenu(event, contextData);
  }, [nodeContextMenu]);

  // Handle extract summary with error handling
  const handleExtractSummary = useCallback((pdfData: PdfNodeData) => {
    try {
      const nodeId = (nodeContextMenu.data as PdfNodeContextMenuData)?.nodeId;
      if (!nodeId) {
        logger.error('No node ID found in context menu data');
        showToast.error('Failed to extract summary');
        return;
      }

      const sourceNode = nodes.find(n => n.id === nodeId);
      if (!sourceNode) {
        logger.error('Source node not found:', { nodeId });
        showToast.error('Failed to extract summary');
        return;
      }

      const summary = pdfData.analysis_result?.summary;
      if (!summary) {
        showToast.warning('No summary available', {
          description: 'Please analyze the document first.'
        });
        return;
      }

      const newPosition = calculateNewNodePosition(
        sourceNode,
        NODE_TYPES.NOTE,
        {
          direction: 'right',
          spacing: 50,
        }
      );

      const newNoteNode = createNode.note(
        nanoid(),
        newPosition,
        { text: sanitizeHtml(summary) }
      );

      addNode(newNoteNode).then(result => {
        if (result.success) {
          showToast.success('Summary extracted successfully');
        } else if (result.error) {
          showToast.error('Failed to extract summary', {
            description: result.error.message,
          });
        }
      }).catch((error: any) => {
        logger.error('Failed to add summary node:', { error });
        showToast.error('Failed to extract summary');
      });
    } catch (error: any) {
      logger.error('Error in handleExtractSummary:', { error });
      showToast.error('Failed to extract summary');
    }
  }, [nodes, addNode, nodeContextMenu.data]);

  // Handle compare documents with comprehensive error handling
  const handleCompareDocuments = useCallback(async () => {
    if (selectedNodeIds.length < 2) {
      showToast.warning('Select at least 2 PDF documents to compare');
      return;
    }

    const selectedPdfNodes = nodes.filter(
      node => selectedNodeIds.includes(node.id) && node.type === NODE_TYPES.PDF
    );

    const documentIds = selectedPdfNodes
      .map(node => (node.data as ProcessedDocument).id)
      .filter(Boolean);

    try {
      const loadingToastId = showToast.loading('AI is comparing documents...');
      
      const response = await apiClient.post<ComparisonResponse>(
        '/api/projects/compare-documents',
        { documentIds }
      );

      // Map the response to the correct ComparisonNodeData structure
      const comparisonData: ComparisonNodeData = {
        commonThemes: response.commonThemes.map(theme => 
          typeof theme === 'string' 
            ? { statement: theme, sources: documentIds } 
            : theme
        ),
        coreDifferences: response.coreDifferences.map(diff => 
          typeof diff === 'string' 
            ? { statement: diff, sources: documentIds }
            : diff
        ),
        researchGaps: response.researchGaps.map(gap => 
          typeof gap === 'string' 
            ? { statement: gap, sources: documentIds }
            : gap
        ),
        methodologyMatrix: response.methodologyMatrix.map(item => ({
          documentId: documentIds[0] || '', // Default to first doc ID if not provided
          documentTitle: item.documentTitle,
          methodology: item.methodology,
          sampleSize: item.sampleSize,
          keyVariables: item.keyVariables,
        })),
        comparisonId: response.id,
        nodeType: 'comparison',
        createdAt: new Date().toISOString(),
        metadata: {
          documentCount: documentIds.length,
          generatedAt: new Date().toISOString(),
          sourceTrackingEnabled: true
        }
      };

      // Sanitize the mapped data
      const sanitizedData = sanitizeNodeContent(comparisonData) as ComparisonNodeData;

      // Save to history
      await apiClient.post('/api/projects/comparison-history', {
        projectId,
        comparisonData: sanitizedData,
        documentIds,
        title: `Comparison of ${documentIds.length} documents`
      });

      // Create comparison node
      const selectedPositions = selectedPdfNodes.map(node => node.position);
      const avgX = selectedPositions.reduce((sum, pos) => sum + pos.x, 0) / selectedPositions.length;
      const avgY = selectedPositions.reduce((sum, pos) => sum + pos.y, 0) / selectedPositions.length;
      
      const newPosition = calculateNonOverlappingPosition(
        { x: avgX, y: avgY + 200 },
        nodes,
        { width: 500, height: 400 }
      );

      const comparisonNode = createNode.comparison(
        nanoid(),
        newPosition,
        sanitizedData
      );

      const result = await addNode(comparisonNode);
      
      showToast.dismiss(loadingToastId);
      
      if (result.success) {
        // Add edges from documents to comparison
        for (const node of selectedPdfNodes) {
          try {
            addEdge({
              source: node.id,
              target: result.nodeId,
              sourceHandle: null,
              targetHandle: null,
            });
          } catch (edgeError: any) {
            logger.warn('Failed to add edge:', { error: edgeError, sourceId: node.id, targetId: result.nodeId });
          }
        }
        
        setSelectedNodeIds([]);
        showToast.success('Comparison completed', {
          description: 'Comparison node created on canvas'
        });
      } else if (result.error) {
        showToast.error('Failed to create comparison node', {
          description: result.error.message,
        });
      }
      
    } catch (error: any) {
      logger.error('Failed to compare documents:', error);
      
      if (error.status === 429) {
        showToast.error('Rate limit exceeded', {
          description: 'Please wait a moment before trying again.',
        });
      } else if (error.status === 503) {
        showToast.error('Service unavailable', {
          description: 'The comparison service is temporarily unavailable.',
        });
      } else {
        showToast.error('Failed to compare documents', {
          description: 'Please ensure all documents are analyzed.',
          action: {
            label: 'Retry',
            onClick: handleCompareDocuments,
          },
        });
      }
    }
  }, [selectedNodeIds, nodes, addNode, addEdge, projectId]);

  // Load comparison from history with error handling
  const handleLoadComparison = useCallback((comparison: any) => {
    try {
      const position = calculateNonOverlappingPosition(
        { x: 800, y: 400 },
        nodes,
        { width: 500, height: 400 }
      );
      
      // Sanitize comparison data
      const sanitizedComparison = sanitizeNodeContent(comparison.comparison_data);
      
      const comparisonNode = createNode.comparison(
        nanoid(),
        position,
        {
          commonThemes: sanitizedComparison.commonThemes,
          coreDifferences: sanitizedComparison.coreDifferences,
          researchGaps: sanitizedComparison.researchGaps,
          methodologyMatrix: sanitizedComparison.methodologyMatrix,
          comparisonId: comparison.id,
        }
      );

      addNode(comparisonNode).then(result => {
        if (result.success) {
          setShowHistory(false);
          showToast.success('Comparison loaded from history');
        } else if (result.error) {
          showToast.error('Failed to load comparison', {
            description: result.error.message,
          });
        }
      }).catch((error: any) => {
        logger.error('Failed to load comparison:', { error });
        showToast.error('Failed to load comparison');
      });
    } catch (error: any) {
      logger.error('Error loading comparison:', { error });
      showToast.error('Failed to load comparison');
    }
  }, [nodes, addNode]);

  // Node component wrappers
  const NoteNodeWrapper = useCallback(
    (props: NodeProps<NoteNodeData>) => (
      <NoteNode {...props} onTextChange={handleNodeTextChange} />
    ),
    [handleNodeTextChange]
  );

  const nodeTypes = useMemo(() => ({
    note: NoteNodeWrapper,
    pdf: PdfNode,
    comparison: ComparisonNode,
  }), [NoteNodeWrapper]);

  // Get new node position
  const getNewNodePosition = useCallback(() => {
    let position = { x: 0, y: 0 };
    
    if (rfInstanceRef.current) {
      try {
        const { x, y, zoom } = rfInstanceRef.current.getViewport();
        const canvasRect = wrapperRef.current?.getBoundingClientRect();
        
        if (canvasRect) {
          const centerX = (canvasRect.width / 2 - x) / zoom;
          const centerY = (canvasRect.height / 2 - y) / zoom;
          
          position = {
            x: centerX + (Math.random() - 0.5) * 200,
            y: centerY + (Math.random() - 0.5) * 200,
          };
        }
      } catch (error: any) {
        logger.warn('Could not calculate viewport center:', { error });
        position = { x: 400, y: 300 };
      }
    } else {
      position = { x: 400, y: 300 };
    }

    return position;
  }, []);

  // Add note node with error handling
  const addNoteNode = useCallback(() => {
    try {
      const newNode = createNode.note(
        nanoid(),
        getNewNodePosition(),
        { text: '' }
      );
      
      addNode(newNode).then(result => {
        if (result.success) {
          showToast.success('Note added');
        } else if (result.error) {
          showToast.error('Failed to add note', {
            description: result.error.message,
          });
        }
      }).catch((error: any) => {
        logger.error('Failed to add note:', { error });
        showToast.error('Failed to add note');
      });
    } catch (error: any) {
      logger.error('Error adding note:', { error });
      showToast.error('Failed to add note');
    }
  }, [addNode, getNewNodePosition]);

  // Handle connection
  const onConnect = useCallback((params: Connection) => {
    try {
      addEdge(params);
    } catch (error: any) {
      logger.error('Failed to add edge:', { error, params });
      showToast.error('Failed to connect nodes');
    }
  }, [addEdge]);

  // Handle drag over
  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  // Handle drop with sanitization and error handling
  const handleDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();

    let draggedData: string | null = null;
    let dataFormat: string | null = null;
    
    for (const format of Object.values(DRAG_DATA_FORMATS)) {
      const data = event.dataTransfer.getData(format);
      if (data) {
        draggedData = data;
        dataFormat = format;
        break;
      }
    }
    
    if (!draggedData || !dataFormat) {
      return;
    }

    try {
      if (dataFormat === DRAG_DATA_FORMATS.PDF) {
        const pdfDocument = JSON.parse(draggedData);

        if (!isProcessedDocument(pdfDocument)) {
          logger.error('Invalid PDF document structure:', pdfDocument);
          showToast.error('Invalid document format');
          return;
        }

        if (!rfInstanceRef.current) {
          logger.error('ReactFlow instance not ready');
          showToast.error('Canvas not ready. Please try again.');
          return;
        }

        const canvasRect = wrapperRef.current?.getBoundingClientRect();
        if (!canvasRect) {
          logger.error('Canvas wrapper not found');
          showToast.error('Canvas not ready. Please try again.');
          return;
        }

        const position = rfInstanceRef.current.project({
          x: event.clientX - canvasRect.left,
          y: event.clientY - canvasRect.top,
        });

        // Sanitize before creating node
        const sanitizedDocument = sanitizeNodeContent(pdfDocument);
        
        const newNode = createNode.pdf(
          nanoid(),
          position,
          sanitizedDocument
        );

        addNode(newNode).then(result => {
          if (result.success) {
            showToast.success('Document added to canvas');
          } else if (result.error) {
            showToast.error('Failed to add document', {
              description: result.error.message,
            });
          }
        }).catch((error: any) => {
          logger.error('Failed to add document:', { error });
          showToast.error('Failed to add document to canvas');
        });
      }
    } catch (error: any) {
      logger.error('Failed to handle drop:', { error });
      showToast.error('Failed to process dropped item');
    }
  }, [addNode]);

  // Handle keyboard shortcuts - Enhanced with Citation shortcut
  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'n') {
      event.preventDefault();
      addNoteNode();
    } else if ((event.metaKey || event.ctrlKey) && event.key === 'z' && !event.shiftKey) {
      event.preventDefault();
      if (canUndo) undo();
    } else if ((event.metaKey || event.ctrlKey) && (event.key === 'y' || (event.key === 'z' && event.shiftKey))) {
      event.preventDefault();
      if (canRedo) redo();
    } else if ((event.metaKey || event.ctrlKey) && event.key === 's') {
      event.preventDefault();
      debouncedSync();
    } else if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key === 'C') {
      // NEW: Citation Manager shortcut
      event.preventDefault();
      setShowCitationPanel(prev => !prev);
    }
  }, [addNoteNode, canUndo, canRedo, undo, redo, debouncedSync]);

  // Handle keyboard drag with error handling
  useEffect(() => {
    const handleKeyboardDrag = (event: Event) => {
      const customEvent = event as KeyboardDragEvent;
      
      if (!customEvent.detail || typeof customEvent.detail.format !== 'string') {
        return;
      }
      
      const { format, data } = customEvent.detail;
      
      if (!Object.values(DRAG_DATA_FORMATS).includes(format as any)) {
        logger.warn(`Unsupported drag format: ${format}`);
        return;
      }
      
      if (format === DRAG_DATA_FORMATS.PDF && rfInstanceRef.current) {
        try {
          const pdfDocument = JSON.parse(data);
          
          if (!isProcessedDocument(pdfDocument)) {
            logger.error('Invalid PDF document from keyboard drag:', pdfDocument);
            showToast.error('Invalid document format');
            return;
          }
          
          // Sanitize before creating node
          const sanitizedDocument = sanitizeNodeContent(pdfDocument);
          const position = getNewNodePosition();
          
          const newNode = createNode.pdf(
            nanoid(),
            position,
            sanitizedDocument
          );
          
          addNode(newNode).then(result => {
            if (result.success) {
              showToast.success('Document added to canvas');
            } else if (result.error) {
              showToast.error('Failed to add document', {
                description: result.error.message,
              });
            }
          }).catch((error: any) => {
            logger.error('Failed to add document:', { error });
            showToast.error('Failed to add document to canvas');
          });
        } catch (error: any) {
          logger.error('Failed to handle keyboard drag:', { error });
          showToast.error('Failed to process document');
        }
      }
    };

    document.addEventListener('keyboard-drag', handleKeyboardDrag);
    return () => {
      document.removeEventListener('keyboard-drag', handleKeyboardDrag);
    };
  }, [addNode, getNewNodePosition]);

  // Initialize ReactFlow
  const onInit = useCallback((instance: ReactFlowInstance) => {
    rfInstanceRef.current = instance;
    requestAnimationFrame(() => {
      instance.fitView({ padding: 0.2, duration: 800 });
    });
  }, []);

  // Handle node drag stop with error handling
  const handleNodeDragStop = useCallback((event: React.MouseEvent, node: Node) => {
    try {
      handleNodePositionUpdate(node.id, node.position);
    } catch (error: any) {
      logger.error('Failed to update node position:', { error, nodeId: node.id });
      showToast.error('Failed to save position');
    }
  }, [handleNodePositionUpdate]);

  return (
    <div className="flex h-full w-full">
      <aside className="w-80 flex-shrink-0 h-full overflow-y-auto">
        <SourcePanel />
      </aside>
      
      <div 
        ref={containerRef}
        className="relative flex-1 focus:outline-none"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Canvas workspace"
      >
        <div
          ref={wrapperRef}
          className="absolute inset-0"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={onInit}
            onNodeContextMenu={handleNodeContextMenu}
            onPaneContextMenu={paneContextMenu.handleContextMenu}
            onSelectionChange={handleSelectionChange}
            onNodeDragStop={handleNodeDragStop}
            defaultViewport={DEFAULT_VIEWPORT}
            nodesDraggable={true}
            nodesConnectable={true}
            elementsSelectable={true}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            translateExtent={TRANSLATE_EXTENT}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            proOptions={{ hideAttribution: true }}
            className="bg-gray-50 dark:bg-gray-900"
            selectionOnDrag={true}
            multiSelectionKeyCode="Shift"
            deleteKeyCode="Delete"
          >
            {/* Empty state */}
            {nodes.length === 0 && (
              <EmptyCanvasState 
                message="Start building your research canvas"
                showHints={true}
              />
            )}
            
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1}
              color="#d1d5db"
              className="dark:opacity-20"
            />
            <Controls
              showZoom
              showFitView
              showInteractive={false}
              position="bottom-right"
              className="bg-white dark:bg-gray-800 shadow-md border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden"
              aria-label="Canvas controls"
            />
            <MiniMap
              nodeColor={(node) => {
                return NODE_COLORS[node.type as keyof typeof NODE_COLORS] || NODE_COLORS.default;
              }}
              className="bg-white dark:bg-gray-800 shadow-md border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden"
              maskColor="rgba(0, 0, 0, 0.1)"
              position="bottom-left"
              pannable
              zoomable
              aria-label="Canvas minimap"
            />
          </ReactFlow>
        </div>
        
        {/* Top toolbar - Enhanced with Citation Manager */}
        <div className="absolute top-4 left-4 z-10 flex gap-2">
          <button
            onClick={addNoteNode}
            className="flex items-center gap-2 px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium transition-colors"
            title="Add Note (Ctrl+N)"
            aria-label="Add Note"
          >
            <Plus size={16} />
            Add Note
          </button>
          
          <div className="flex gap-1 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
            <button
              onClick={undo}
              disabled={!canUndo}
              className="flex items-center gap-1 px-3 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-l-lg transition-colors"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 size={16} />
            </button>
            <button
              onClick={redo}
              disabled={!canRedo}
              className="flex items-center gap-1 px-3 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-r-lg transition-colors"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 size={16} />
            </button>
          </div>
          
          <button
            onClick={() => debouncedSync()}
            disabled={syncStatus === 'syncing'}
            className="flex items-center gap-2 px-3 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded-lg shadow-sm text-sm font-medium transition-colors disabled:opacity-50"
            title="Save (Ctrl+S)"
            aria-label="Save Canvas"
          >
            {syncStatus === 'syncing' ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save
          </button>
          
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`flex items-center gap-2 px-3 py-2 ${
              showHistory ? 'bg-gray-600' : 'bg-gray-500'
            } hover:bg-gray-600 text-white rounded-lg shadow-sm text-sm font-medium transition-colors`}
            title="Comparison History"
            aria-label="Comparison History"
            aria-pressed={showHistory}
          >
            <History size={16} />
            History
          </button>
          
          {/* NEW: Citation Manager Button */}
          <CitationManagerButton 
            onClick={() => setShowCitationPanel(!showCitationPanel)}
            showCount={true}
            className="bg-purple-600 hover:bg-purple-700"
          />
          
          {/* NEW: Bulk Citation Generation */}
          {selectedNodeIds.length > 0 && (
            <button
              onClick={handleGenerateBulkCitations}
              className="flex items-center gap-2 px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg shadow-sm text-sm font-medium transition-colors"
              title="Generate Citations for Selected PDFs"
              aria-label="Generate Citations"
            >
              <BookOpen size={16} />
              Generate Citations ({selectedNodeIds.length})
            </button>
          )}
        </div>
        
        {/* Batch progress indicator */}
        {batchProgress && (
          <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-10">
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2 shadow-sm">
              <div className="text-sm font-medium text-blue-800">
                Processing batch {batchProgress.current} of {batchProgress.total}...
              </div>
              <div className="mt-1 w-48 bg-blue-100 rounded-full h-2">
                <div 
                  className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${(batchProgress.current / batchProgress.total) * 100}%` }}
                  role="progressbar"
                  aria-valuenow={batchProgress.current}
                  aria-valuemin={0}
                  aria-valuemax={batchProgress.total}
                />
              </div>
            </div>
          </div>
        )}
        
        <SaveStatusIndicator syncStatus={syncStatus} lastSaved={lastSaved} />
        
        {/* Position update indicator */}
        {isUpdatingPosition && (
          <div className="absolute top-20 right-4 z-10">
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2 shadow-sm flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-yellow-600" />
              <span className="text-sm text-yellow-700">Updating position...</span>
            </div>
          </div>
        )}
        
        {/* Focus overlay for cinematic transition */}
        <AnimatePresence>
          {focusingNodeId && <FocusOverlay nodeId={focusingNodeId} />}
        </AnimatePresence>
        
        {/* Context menus */}
        <ContextMenu
          isOpen={nodeContextMenu.isOpen}
          anchorPoint={nodeContextMenu.anchorPoint}
          onClose={nodeContextMenu.closeContextMenu}
        >
          {nodeContextMenu.data && isPdfNodeContextMenuData(nodeContextMenu.data) && (
            <PdfNodeMenu
              data={nodeContextMenu.data}
              onClose={nodeContextMenu.closeContextMenu}
              onExtractSummary={handleExtractSummary}
              onExtractTopicNetwork={() => {}}
            />
          )}
        </ContextMenu>
        
        <ContextMenu
          isOpen={paneContextMenu.isOpen}
          anchorPoint={paneContextMenu.anchorPoint}
          onClose={paneContextMenu.closeContextMenu}
        >
          <CanvasPaneMenu
            onClose={paneContextMenu.closeContextMenu}
            onCompareDocuments={handleCompareDocuments}
            disabledCompare={selectedNodeIds.length < 2}
            selectedCount={selectedNodeIds.length}
          />
        </ContextMenu>
      </div>
      
      {/* Comparison History Panel */}
      {showHistory && (
        <ComparisonHistoryPanel
          projectId={projectId}
          onLoadComparison={handleLoadComparison}
        />
      )}
      
      {/* NEW: Citation Manager Panel */}
      {showCitationPanel && (
        <CitationManagerPanel
          isOpen={showCitationPanel}
          onToggle={setShowCitationPanel}
        />
      )}
    </div>
  );
};

// Export wrapped component
const CanvasView: React.FC<CanvasViewProps> = (props) => {
  return (
    <CanvasProvider projectId={props.projectId} userId={props.userId}>
      <CanvasViewInner {...props} />
    </CanvasProvider>
  );
};

export default memo(CanvasView);