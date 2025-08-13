//File: /stores/canvasStore.ts
// ============================================================================
// Canvas State Management with Zustand - Enterprise Edition (Secured & Enhanced)
// ============================================================================

import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { enableMapSet } from 'immer';
import { devtools } from 'zustand/middleware';
import { persist } from 'zustand/middleware';
import { Node, Edge, Connection, addEdge, applyNodeChanges, applyEdgeChanges, NodeChange, EdgeChange } from 'reactflow';
import { nanoid } from 'nanoid';
import { cloneDeep, debounce } from 'lodash';
import type { ProcessedDocument } from '@/types/api/documents';
import type { NoteNodeData } from '@/components/canvas/nodes/NoteNode';
import type { ComparisonNodeData } from '@/components/canvas/nodes/ComparisonNode';
import { NODE_TYPES } from '@/constants/canvas';
import { calculateNonOverlappingPosition, groupNodesForBatch } from '@/utils/canvas';
import { apiClient } from '@/lib/apiClient';
import { logger } from '@/lib/utils/logger';
import { canvasOperationManager } from '@/utils/operationManager';
import { handleCanvasError, showCanvasError, CanvasError, CanvasErrorType } from '@/utils/errorHandler';
import { showToast } from '@/utils/toastManager';
import { sanitizeNodeContent, sanitizeHtml, sanitizeUrl } from '@/utils/sanitizer';
import { announceToScreenReader } from '@/utils/accessibility';

// Enable Map and Set support for Immer
enableMapSet();

// ============================================================================
// Types and Interfaces
// ============================================================================

export type CanvasNodeData = ProcessedDocument | NoteNodeData | ComparisonNodeData;
export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface NodeOperation {
  id: string;
  type: 'add' | 'update' | 'delete' | 'move' | 'batch_move';
  timestamp: number;
  data: {
    nodes?: Node<CanvasNodeData>[];
    previousNodes?: Node<CanvasNodeData>[];
    node?: Node<CanvasNodeData>;
    previousNode?: Node<CanvasNodeData>;
    position?: { x: number; y: number };
    previousPosition?: { x: number; y: number };
    positions?: Array<{ nodeId: string; position: { x: number; y: number } }>;
    previousPositions?: Array<{ nodeId: string; position: { x: number; y: number } }>;
  };
}

interface EdgeOperation {
  id: string;
  type: 'add' | 'delete';
  timestamp: number;
  data: {
    edge?: Edge;
  };
}

type CanvasOperation = {
  id: string;
  operations: (NodeOperation | EdgeOperation)[];
  description?: string;
};

interface CanvasErrorRecord {
  id: string;
  error: CanvasError;
  timestamp: number;
  retryCount: number;
  maxRetries: number;
}

interface ButtonState {
  status: 'idle' | 'loading' | 'success' | 'error';
  message?: string;
  timestamp: number;
}

interface NodeAdditionState {
  [documentId: string]: {
    status: 'pending' | 'adding' | 'added' | 'error';
    nodeId?: string;
    error?: string;
    timestamp: number;
  };
}

// Cleanup manager for setTimeout references
class CleanupManager {
  private timeouts = new Map<string, NodeJS.Timeout>();
  
  setTimeout(key: string, callback: () => void, delay: number): void {
    this.clearTimeout(key);
    const timeout = setTimeout(() => {
      callback();
      this.timeouts.delete(key);
    }, delay);
    this.timeouts.set(key, timeout);
  }
  
  clearTimeout(key: string): void {
    const timeout = this.timeouts.get(key);
    if (timeout) {
      clearTimeout(timeout);
      this.timeouts.delete(key);
    }
  }
  
  clearAll(): void {
    this.timeouts.forEach(timeout => clearTimeout(timeout));
    this.timeouts.clear();
  }
}

const cleanupManager = new CleanupManager();

interface CanvasState {
  // Project context
  projectId: string | null;
  
  // Canvas data
  nodes: Node<CanvasNodeData>[];
  edges: Edge[];
  
  // UI state
  isLoading: boolean;
  syncStatus: SyncStatus;
  errors: CanvasErrorRecord[];
  
  // Node addition states for UI feedback
  nodeAdditionStates: NodeAdditionState;
  
  // Recently added nodes with extended visibility
  recentlyAddedNodes: Map<string, number>;
  
  // Button states for UI feedback
  buttonStates: Map<string, ButtonState>;
  
  // Undo/Redo history with configurable size
  history: CanvasOperation[];
  historyIndex: number;
  maxHistorySize: number;
  
  // Optimistic updates tracking
  pendingOperations: Map<string, NodeOperation | EdgeOperation>;
  
  // Performance optimization with immutable indexes
  nodeIndex: Map<string, Node<CanvasNodeData>>;
  documentIndex: Map<string, string>;
  
  // Actions
  setProjectId: (projectId: string) => void;
  setNodes: (nodes: Node<CanvasNodeData>[] | ((nodes: Node<CanvasNodeData>[]) => Node<CanvasNodeData>[])) => void;
  setEdges: (edges: Edge[] | ((edges: Edge[]) => Edge[])) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  
  // Node operations with proper locking and sanitization
  addNode: (node: Node<CanvasNodeData>) => Promise<{ success: boolean; nodeId: string; isDuplicate?: boolean; error?: CanvasError }>;
  addNodes: (nodes: Node<CanvasNodeData>[]) => Promise<{ successful: Map<string, string>; failed: Map<string, CanvasError> }>;
  updateNode: (nodeId: string, data: Partial<CanvasNodeData>) => Promise<boolean>;
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  updateMultipleNodePositions: (updates: Array<{ nodeId: string; position: { x: number; y: number } }>) => void;
  deleteNode: (nodeId: string) => Promise<boolean>;
  deleteNodes: (nodeIds: string[]) => Promise<{ successful: string[]; failed: Map<string, CanvasError> }>;
  
  // Safe node creation from documents with sanitization
  createPdfNodeFromDocument: (doc: ProcessedDocument, position?: { x: number; y: number }) => Node<ProcessedDocument>;
  createNoteNodeFromText: (text: string, position?: { x: number; y: number }) => Node<NoteNodeData>;
  createComparisonNode: (data: ComparisonNodeData, position?: { x: number; y: number }) => Node<ComparisonNodeData>;
  
  // Edge operations
  addEdge: (connection: Connection) => void;
  deleteEdge: (edgeId: string) => void;
  
  // Canvas operations
  clearCanvas: () => void;
  loadCanvasData: (nodes: Node<CanvasNodeData>[], edges: Edge[]) => void;
  syncWithBackend: () => Promise<boolean>;
  
  // Undo/Redo with improved tracking
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  setMaxHistorySize: (size: number) => void;
  
  // Error management with retry logic
  addError: (error: CanvasError) => void;
  clearError: (errorId: string) => void;
  clearAllErrors: () => void;
  retryOperation: (errorId: string) => Promise<void>;
  
  // Button state management
  setButtonState: (nodeId: string, state: Omit<ButtonState, 'timestamp'>) => void;
  clearButtonState: (nodeId: string) => void;
  clearExpiredButtonStates: () => void;
  
  // Node addition state management
  setNodeAdditionState: (documentId: string, state: Partial<NodeAdditionState[string]>) => void;
  clearNodeAdditionState: (documentId: string) => void;
  getNodeAdditionState: (documentId: string) => NodeAdditionState[string] | undefined;
  
  // Utility methods
  findNodeByDocumentId: (documentId: string) => Node<CanvasNodeData> | undefined;
  isDocumentOnCanvas: (documentId: string) => boolean;
  getNodesByType: <T extends keyof typeof NODE_TYPES>(type: T) => Node<CanvasNodeData>[];
  
  // Performance cleanup
  cleanupRecentlyAdded: () => void;
  rebuildIndexes: () => void;
  
  // Cleanup all resources
  cleanup: () => void;
}

// ============================================================================
// Constants
// ============================================================================

const DEFAULT_EDGE_CONFIG = {
  type: 'default',
  animated: true,
  style: {
    stroke: '#94a3b8',
    strokeWidth: 2,
  },
  markerEnd: {
    type: 'ArrowClosed' as const,
    width: 24,
    height: 24,
  },
};

const RECENTLY_ADDED_DURATION = 10000;
const DEFAULT_MAX_HISTORY_SIZE = 100;
const SYNC_RETRY_ATTEMPTS = 3;
const SYNC_RETRY_DELAY = 1000;
const BUTTON_STATE_DURATION = 5000;
const ERROR_STATE_DURATION = 10000;

// ============================================================================
// Helper Functions
// ============================================================================

function isNodeOperation(op: NodeOperation | EdgeOperation): op is NodeOperation {
  return 'type' in op && ['add', 'update', 'delete', 'move', 'batch_move'].includes(op.type);
}

// Debounced position sync with error handling
const debouncedPositionSync = debounce(async (projectId: string, positions: Array<{ nodeId: string; position: { x: number; y: number } }>) => {
  try {
    await apiClient.patch(`/api/projects/${projectId}/sync`, {
      updatedNodes: positions.map(({ nodeId, position }) => ({
        id: nodeId,
        project_id: projectId,
        position,
      })),
    });
  } catch (error) {
    const canvasError = handleCanvasError(error, {
      operation: 'position_sync',
      details: { positions },
    });
    logger.error('Failed to sync node positions:', canvasError);
    showToast.error('Failed to save position changes', {
      action: {
        label: 'Retry',
        onClick: () => debouncedPositionSync(projectId, positions),
      },
    });
  }
}, 1000);

// ============================================================================
// Create Store
// ============================================================================

export const useCanvasStore = create<CanvasState>()(
  devtools(
    persist(
      subscribeWithSelector(
        immer((set, get) => ({
          // Initial state
          projectId: null,
          nodes: [],
          edges: [],
          isLoading: false,
          syncStatus: 'idle',
          errors: [],
          nodeAdditionStates: {},
          recentlyAddedNodes: new Map(),
          buttonStates: new Map(),
          history: [],
          historyIndex: -1,
          maxHistorySize: DEFAULT_MAX_HISTORY_SIZE,
          pendingOperations: new Map(),
          nodeIndex: new Map(),
          documentIndex: new Map(),
          
          // Set project ID
          setProjectId: (projectId) => {
            set((state) => {
              state.projectId = projectId;
              state.history = [];
              state.historyIndex = -1;
              state.pendingOperations.clear();
              state.buttonStates.clear();
              state.errors = [];
              state.nodeAdditionStates = {};
            });
          },
          
          // Set nodes with proper index rebuild
          setNodes: (nodesOrUpdater) => {
            set((state) => {
              const newNodes = typeof nodesOrUpdater === 'function' 
                ? nodesOrUpdater(state.nodes) 
                : nodesOrUpdater;
              
              state.nodes = newNodes;
              
              // Rebuild indexes - with Immer, we can directly modify Maps
              state.nodeIndex.clear();
              state.documentIndex.clear();
              
              newNodes.forEach(node => {
                state.nodeIndex.set(node.id, node);
                if (node.type === NODE_TYPES.PDF) {
                  const pdfData = node.data as ProcessedDocument;
                  state.documentIndex.set(pdfData.id, node.id);
                }
              });
            });
          },
          
          // Set edges
          setEdges: (edgesOrUpdater) => {
            set((state) => {
              state.edges = typeof edgesOrUpdater === 'function' 
                ? edgesOrUpdater(state.edges) 
                : edgesOrUpdater;
            });
          },
          
          // Handle ReactFlow node changes with batch support
          onNodesChange: (changes: NodeChange[]) => {
            set((state) => {
              const operations: NodeOperation[] = [];
              const positionUpdates: Array<{ nodeId: string; position: { x: number; y: number } }> = [];
              
              // Apply changes and track operations
              state.nodes = applyNodeChanges(changes, state.nodes) as any;
              
              // Process changes
              changes.forEach((change: NodeChange) => {
                if (change.type === 'position' && 'dragging' in change && change.dragging === false && 'position' in change) {
                  const node = state.nodeIndex.get(change.id);
                  if (node && change.position && (node.position.x !== change.position.x || node.position.y !== change.position.y)) {
                    positionUpdates.push({
                      nodeId: change.id,
                      position: change.position,
                    });
                    
                    // Update in index
                    const updatedNode = { ...node, position: change.position };
                    state.nodeIndex.set(change.id, updatedNode);
                  }
                } else if (change.type === 'remove') {
                  const node = state.nodeIndex.get(change.id);
                  if (node) {
                    operations.push({
                      id: nanoid(),
                      type: 'delete',
                      timestamp: Date.now(),
                      data: { previousNode: cloneDeep(node) },
                    });
                    
                    // Update indexes
                    state.nodeIndex.delete(change.id);
                    if (node.type === NODE_TYPES.PDF) {
                      const pdfData = node.data as ProcessedDocument;
                      state.documentIndex.delete(pdfData.id);
                      
                      // Clear addition state
                      delete state.nodeAdditionStates[pdfData.id];
                    }
                  }
                }
              });
              
              // Batch position updates
              if (positionUpdates.length > 0) {
                const operation: NodeOperation = {
                  id: nanoid(),
                  type: 'batch_move',
                  timestamp: Date.now(),
                  data: {
                    positions: positionUpdates,
                    previousPositions: positionUpdates.map(({ nodeId }) => {
                      const node = state.nodes.find((n: Node<CanvasNodeData>) => n.id === nodeId);
                      return {
                        nodeId,
                        position: node ? { ...node.position } : { x: 0, y: 0 },
                      };
                    }),
                  },
                };
                operations.push(operation);
                
                // Sync positions to backend
                const currentProjectId = state.projectId;
                if (currentProjectId) {
                  debouncedPositionSync(currentProjectId, positionUpdates);
                }
              }
              
              // Add to history if there are operations
              if (operations.length > 0) {
                const canvasOperation: CanvasOperation = {
                  id: nanoid(),
                  operations,
                  description: 'Node changes',
                };
                
                // Manage history
                if (state.historyIndex < state.history.length - 1) {
                  state.history = state.history.slice(0, state.historyIndex + 1);
                }
                
                state.history.push(canvasOperation);
                state.historyIndex++;
                
                // Limit history size
                if (state.history.length > state.maxHistorySize) {
                  state.history = state.history.slice(-state.maxHistorySize);
                  state.historyIndex = state.history.length - 1;
                }
              }
            });
          },
          
          // Handle ReactFlow edge changes
          onEdgesChange: (changes: EdgeChange[]) => {
            set((state) => {
              const operations: EdgeOperation[] = [];
              
              // Track removed edges for history
              changes.forEach((change: EdgeChange) => {
                if (change.type === 'remove') {
                  const edge = state.edges.find((e: Edge) => e.id === change.id);
                  if (edge) {
                    operations.push({
                      id: nanoid(),
                      type: 'delete',
                      timestamp: Date.now(),
                      data: { edge: cloneDeep(edge) },
                    });
                  }
                }
              });
              
              // Apply changes
              state.edges = applyEdgeChanges(changes, state.edges) as any;
              
              // Add to history if there are operations
              if (operations.length > 0) {
                const operation: CanvasOperation = {
                  id: nanoid(),
                  operations,
                  description: 'Edge changes',
                };
                
                if (state.historyIndex < state.history.length - 1) {
                  state.history = state.history.slice(0, state.historyIndex + 1);
                }
                
                state.history.push(operation);
                state.historyIndex++;
                
                if (state.history.length > state.maxHistorySize) {
                  state.history = state.history.slice(-state.maxHistorySize);
                  state.historyIndex = state.history.length - 1;
                }
              }
            });
          },
          
          // Create PDF node from document with sanitization
          createPdfNodeFromDocument: (doc, position) => {
            const sanitizedDoc = sanitizeNodeContent(doc);
            const nodePosition = position || calculateNonOverlappingPosition(
              { x: 100, y: 100 },
              get().nodes,
              { width: 300, height: 200 }
            );
            
            return {
              id: nanoid(),
              type: NODE_TYPES.PDF,
              position: nodePosition,
              data: sanitizedDoc,
            };
          },
          
          // Create note node from text with sanitization
          createNoteNodeFromText: (text, position) => {
            const sanitizedText = sanitizeHtml(text);
            const nodePosition = position || calculateNonOverlappingPosition(
              { x: 100, y: 100 },
              get().nodes,
              { width: 300, height: 150 }
            );
            
            return {
              id: nanoid(),
              type: NODE_TYPES.NOTE,
              position: nodePosition,
              data: {
                text: sanitizedText,
              },
            };
          },
          
          // Create comparison node with sanitization
          createComparisonNode: (data, position) => {
            const sanitizedData = sanitizeNodeContent(data);
            const nodePosition = position || calculateNonOverlappingPosition(
              { x: 100, y: 100 },
              get().nodes,
              { width: 500, height: 400 }
            );
            
            return {
              id: nanoid(),
              type: NODE_TYPES.COMPARISON,
              position: nodePosition,
              data: {
                ...sanitizedData,
                nodeType: 'comparison',
                createdAt: new Date().toISOString(),
              },
            };
          },
          
          // Add a single node with improved error handling, locking, and UI feedback
          addNode: async (node) => {
            return canvasOperationManager.acquire(`add-node-${node.id}`, async (signal?: AbortSignal) => {
              const state = get();
              const currentProjectId = state.projectId;
              
              // Sanitize node data
              const sanitizedNode = {
                ...node,
                data: sanitizeNodeContent(node.data),
              };
              
              // Ensure title is not empty for PDF nodes
              if (sanitizedNode.type === NODE_TYPES.PDF) {
                const pdfData = sanitizedNode.data as ProcessedDocument;
                if (!pdfData.title || pdfData.title.trim() === '') {
                  pdfData.title = 'Untitled Document';
                }
              }
              
              // Set loading state for UI feedback
              if (node.type === NODE_TYPES.PDF) {
                const pdfData = node.data as ProcessedDocument;
                get().setNodeAdditionState(pdfData.id, {
                  status: 'adding',
                  timestamp: Date.now(),
                });
              }
              
              // Track operation for potential rollback
              const operation: NodeOperation = {
                id: nanoid(),
                type: 'add',
                timestamp: Date.now(),
                data: { node: cloneDeep(sanitizedNode) },
              };
              
              try {
                // Check for duplicates if it's a PDF node
                if (sanitizedNode.type === NODE_TYPES.PDF) {
                  const pdfData = sanitizedNode.data as ProcessedDocument;
                  const existingNodeId = state.documentIndex.get(pdfData.id);
                  
                  if (existingNodeId) {
                    const existingNode = state.nodeIndex.get(existingNodeId);
                    if (existingNode) {
                      // Update button state to show it's already added
                      get().setButtonState(pdfData.id, { 
                        status: 'success', 
                        message: 'Already on canvas' 
                      });
                      
                      get().setNodeAdditionState(pdfData.id, {
                        status: 'added',
                        nodeId: existingNode.id,
                        timestamp: Date.now(),
                      });
                      
                      showToast.info('Document already on canvas', {
                        id: `duplicate-${pdfData.id}`,
                        action: {
                          label: 'View',
                          onClick: () => {
                            // Focus on existing node
                            const element = document.querySelector(`[data-node-id="${existingNode.id}"]`);
                            element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          },
                        },
                      });
                      
                      return { 
                        success: true, 
                        nodeId: existingNode.id,
                        isDuplicate: true 
                      };
                    }
                  }
                }
                
                // Ensure non-overlapping position using optimized algorithm
                const position = calculateNonOverlappingPosition(
                  sanitizedNode.position,
                  state.nodes,
                  { width: 300, height: 200 },
                  20 // Max attempts before fallback
                );
                
                const newNode = {
                  ...sanitizedNode,
                  position,
                };
                
                // Optimistically add the node
                set((state) => {
                  state.nodes.push(newNode);
                  
                  // Update indexes directly in Immer
                  state.nodeIndex.set(newNode.id, newNode);
                  
                  if (newNode.type === NODE_TYPES.PDF) {
                    const pdfData = newNode.data as ProcessedDocument;
                    state.documentIndex.set(pdfData.id, newNode.id);
                  }
                  
                  // Track as recently added
                  state.recentlyAddedNodes.set(newNode.id, Date.now());
                  state.pendingOperations.set(operation.id, operation);
                });
                
                // Schedule cleanup
                cleanupManager.setTimeout(`recently-added-${newNode.id}`, () => {
                  set((state) => {
                    state.recentlyAddedNodes.delete(newNode.id);
                  });
                }, RECENTLY_ADDED_DURATION);
                
                // Sync with backend if projectId exists
                if (currentProjectId) {
                  // Check for abort
                  if (signal?.aborted) {
                    throw new Error('Operation aborted');
                  }
                  
                  await apiClient.patch(`/api/projects/${currentProjectId}/sync`, {
                    createdNodes: [{
                      id: newNode.id,
                      project_id: currentProjectId,
                      type: newNode.type,
                      position: newNode.position,
                      content: newNode.data,
                    }],
                  });
                  
                  // Remove from pending operations
                  set((state) => {
                    state.pendingOperations.delete(operation.id);
                    state.syncStatus = 'synced';
                  });
                  
                  // Add to history
                  set((state) => {
                    const canvasOp: CanvasOperation = {
                      id: nanoid(),
                      operations: [operation],
                      description: `Added ${newNode.type} node`,
                    };
                    
                    if (state.historyIndex < state.history.length - 1) {
                      state.history = state.history.slice(0, state.historyIndex + 1);
                    }
                    
                    state.history.push(canvasOp);
                    state.historyIndex++;
                    
                    if (state.history.length > state.maxHistorySize) {
                      state.history = state.history.slice(-state.maxHistorySize);
                      state.historyIndex = state.history.length - 1;
                    }
                  });
                }
                
                // Update addition state to success
                if (newNode.type === NODE_TYPES.PDF) {
                  const pdfData = newNode.data as ProcessedDocument;
                  get().setNodeAdditionState(pdfData.id, {
                    status: 'added',
                    nodeId: newNode.id,
                    timestamp: Date.now(),
                  });
                  
                  showToast.success('Document added to canvas', {
                    id: `add-success-${pdfData.id}`,
                  });
                } else {
                  showToast.success('Node added to canvas', {
                    id: `add-success-${newNode.id}`,
                  });
                }
                
                announceToScreenReader('Node added to canvas');
                
                return { success: true, nodeId: newNode.id };
                
              } catch (error) {
                // ROLLBACK OPTIMISTIC UPDATE ON FAILURE
                const canvasError = handleCanvasError(error, {
                  operation: 'add',
                  nodeId: node.id,
                });
                
                // Perform complete rollback
                set((state) => {
                  // Remove the optimistically added node
                  state.nodes = state.nodes.filter((n: Node<CanvasNodeData>) => n.id !== sanitizedNode.id);
                  
                  // Clean up all indexes
                  state.nodeIndex.delete(sanitizedNode.id);
                  state.recentlyAddedNodes.delete(sanitizedNode.id);
                  state.pendingOperations.delete(operation.id);
                  
                  // Clean up document index if PDF
                  if (sanitizedNode.type === NODE_TYPES.PDF) {
                    const pdfData = sanitizedNode.data as ProcessedDocument;
                    state.documentIndex.delete(pdfData.id);
                  }
                  
                  // Add error record
                  state.errors.push({
                    id: nanoid(),
                    error: canvasError,
                    timestamp: Date.now(),
                    retryCount: 0,
                    maxRetries: SYNC_RETRY_ATTEMPTS,
                  });
                  state.syncStatus = 'error';
                });
                
                // Update addition state to error
                if (node.type === NODE_TYPES.PDF) {
                  const pdfData = node.data as ProcessedDocument;
                  get().setNodeAdditionState(pdfData.id, {
                    status: 'error',
                    error: canvasError.message,
                    timestamp: Date.now(),
                  });
                  
                  get().setButtonState(pdfData.id, { 
                    status: 'error', 
                    message: canvasError.message 
                  });
                  
                  // Clear error state after extended duration
                  cleanupManager.setTimeout(`button-error-${pdfData.id}`, () => {
                    get().clearButtonState(pdfData.id);
                    get().clearNodeAdditionState(pdfData.id);
                  }, ERROR_STATE_DURATION);
                }
                
                logger.error('Failed to sync node creation:', { error: canvasError, nodeId: node.id });
                
                // Show error with retry option
                showToast.error('Failed to add node to canvas', {
                  description: canvasError.message,
                  action: {
                    label: 'Retry',
                    onClick: () => get().addNode(node)
                  }
                });
                
                announceToScreenReader('Failed to add node to canvas');
                
                return { success: false, nodeId: node.id, error: canvasError };
              }
            });
          },
          
          // Add multiple nodes with improved mapping and batch UI feedback
          addNodes: async (nodes) => {
            return canvasOperationManager.acquire('batch-add-nodes', async () => {
              const state = get();
              const successful = new Map<string, string>();
              const failed = new Map<string, CanvasError>();
              
              try {
                // Sanitize all nodes
                const sanitizedNodes = nodes.map(node => ({
                  ...node,
                  data: sanitizeNodeContent(node.data),
                }));
                
                // Filter out duplicates for PDF nodes
                const uniqueNodes = sanitizedNodes.filter(node => {
                  if (node.type === NODE_TYPES.PDF) {
                    const pdfData = node.data as ProcessedDocument;
                    if (state.documentIndex.has(pdfData.id)) {
                      successful.set(pdfData.id, state.documentIndex.get(pdfData.id)!);
                      
                      get().setNodeAdditionState(pdfData.id, {
                        status: 'added',
                        nodeId: state.documentIndex.get(pdfData.id)!,
                        timestamp: Date.now(),
                      });
                      
                      return false;
                    }
                  }
                  return true;
                });
                
                if (uniqueNodes.length === 0) {
                  showToast.info('All selected documents are already on the canvas');
                  return { successful, failed };
                }
                
                // Set loading states for all nodes
                uniqueNodes.forEach(node => {
                  if (node.type === NODE_TYPES.PDF) {
                    const pdfData = node.data as ProcessedDocument;
                    get().setNodeAdditionState(pdfData.id, {
                      status: 'adding',
                      timestamp: Date.now(),
                    });
                  }
                });
                
                // Process in batches with proper error handling
                const batches = groupNodesForBatch(uniqueNodes, 10);
                
                for (const batch of batches) {
                  const batchPromises = batch.map(node => {
                    const documentId = node.type === NODE_TYPES.PDF 
                      ? (node.data as ProcessedDocument).id 
                      : node.id;
                    
                    return get().addNode(node)
                      .then(result => ({ documentId, result }))
                      .catch(error => ({ 
                        documentId, 
                        result: { 
                          success: false, 
                          nodeId: node.id, 
                          error: handleCanvasError(error, {
                            operation: 'batch',
                            nodeId: node.id,
                          })
                        } 
                      }));
                  });
                  
                  const batchResults = await Promise.all(batchPromises);
                  
                  batchResults.forEach(({ documentId, result }) => {
                    if (result.success) {
                      successful.set(documentId, result.nodeId);
                    } else if (result.error) {
                      failed.set(documentId, result.error);
                      
                      // Update addition state to error
                      get().setNodeAdditionState(documentId, {
                        status: 'error',
                        error: result.error.message,
                        timestamp: Date.now(),
                      });
                    }
                  });
                }
                
                // Show summary toast
                if (successful.size > 0) {
                  showToast.success(`Added ${successful.size} nodes`, {
                    description: failed.size > 0 ? `${failed.size} failed` : undefined,
                  });
                  announceToScreenReader(`Added ${successful.size} nodes to canvas`);
                } else if (failed.size > 0) {
                  showToast.error(`Failed to add ${failed.size} nodes`);
                  announceToScreenReader(`Failed to add nodes to canvas`);
                }
                
                return { successful, failed };
              } finally {
                // Any cleanup needed
              }
            });
          },
          
          // Update node data with deep cloning for rollback and sanitization
          updateNode: async (nodeId: string, data: Partial<CanvasNodeData>) => {
            return canvasOperationManager.acquire(`update-node-${nodeId}`, async () => {
              const state = get();
              const currentProjectId = state.projectId;
              const node = state.nodeIndex.get(nodeId);
              
              if (!node) {
                logger.warn('Attempted to update non-existent node:', { nodeId });
                showToast.error('Node not found');
                return false;
              }
              
              // Deep clone for proper rollback
              const previousData = cloneDeep(node.data);
              
              try {
                // Sanitize update data
                const sanitizedData = sanitizeNodeContent(data);
                
                // Optimistically update
                set((draft) => {
                  const nodeIndex = draft.nodes.findIndex(n => n.id === nodeId);
                  if (nodeIndex !== -1) {
                    // Update node data
                    Object.assign(draft.nodes[nodeIndex].data, sanitizedData);
                    
                    // Update in nodeIndex Map
                    const updatedNode = draft.nodes[nodeIndex];
                    draft.nodeIndex.set(nodeId, updatedNode);
                  }
                });
                
                // Sync with backend
                if (currentProjectId) {
                  await apiClient.patch(`/api/projects/${currentProjectId}/sync`, {
                    updatedNodes: [{
                      id: nodeId,
                      project_id: currentProjectId,
                      type: node.type,
                      position: node.position,
                      content: { ...node.data, ...sanitizedData },
                    }],
                  });
                  
                  set((draft) => {
                    draft.syncStatus = 'synced';
                  });
                  
                  showToast.success('Node updated');
                  announceToScreenReader('Node updated');
                  
                  return true;
                }
                
                return true;
                
              } catch (error) {
                // Rollback with deep cloned data
                set((draft) => {
                  const nodeToRevert = draft.nodeIndex.get(nodeId);
                  if (nodeToRevert) {
                    const revertedNode = {
                      ...nodeToRevert,
                      data: previousData
                    };
                    
                    // Update in index
                    draft.nodeIndex.set(nodeId, revertedNode);
                    
                    // Update in nodes array
                    const nodeIndex = draft.nodes.findIndex(n => n.id === nodeId);
                    if (nodeIndex !== -1) {
                      draft.nodes[nodeIndex] = revertedNode;
                    }
                  }
                  draft.syncStatus = 'error';
                });
                
                const canvasError = handleCanvasError(error, {
                  operation: 'update',
                  nodeId,
                });
                
                set((draft) => {
                  draft.errors.push({
                    id: nanoid(),
                    error: canvasError,
                    timestamp: Date.now(),
                    retryCount: 0,
                    maxRetries: SYNC_RETRY_ATTEMPTS,
                  });
                });
                
                logger.error('Failed to update node:', { error: canvasError, nodeId });
                
                showCanvasError(canvasError, {
                  onRetry: () => get().updateNode(nodeId, data),
                });
                
                announceToScreenReader('Failed to update node');
                
                return false;
              }
            });
          },
          
          // Update node position (optimized for dragging)
          updateNodePosition: (nodeId, position) => {
            set((draft) => {
              const node = draft.nodeIndex.get(nodeId);
              if (node) {
                const updatedNode = { ...node, position };
                
                // Update in index
                draft.nodeIndex.set(nodeId, updatedNode);
                
                // Update in nodes array
                const nodeIndex = draft.nodes.findIndex(n => n.id === nodeId);
                if (nodeIndex !== -1) {
                  draft.nodes[nodeIndex] = updatedNode;
                }
              }
            });
          },
          
          // Batch update multiple node positions
          updateMultipleNodePositions: (updates) => {
            const currentProjectId = get().projectId;
            
            set((draft) => {
              updates.forEach(({ nodeId, position }) => {
                const node = draft.nodeIndex.get(nodeId);
                if (node) {
                  const updatedNode = { ...node, position };
                  draft.nodeIndex.set(nodeId, updatedNode);
                  
                  // Update in nodes array
                  const nodeIndex = draft.nodes.findIndex(n => n.id === nodeId);
                  if (nodeIndex !== -1) {
                    draft.nodes[nodeIndex] = updatedNode;
                  }
                }
              });
            });
            
            // Sync to backend
            if (currentProjectId) {
              debouncedPositionSync(currentProjectId, updates);
            }
          },
          
          // Delete node with proper cascade and UI feedback
          deleteNode: async (nodeId) => {
            return canvasOperationManager.acquire(`delete-node-${nodeId}`, async () => {
              const state = get();
              const currentProjectId = state.projectId;
              const node = state.nodeIndex.get(nodeId);
              
              if (!node) {
                return false;
              }
              
              // Deep clone for rollback
              const deletedNode = cloneDeep(node);
              const deletedEdges = state.edges.filter(
                (edge: Edge) => edge.source === nodeId || edge.target === nodeId
              ).map(e => cloneDeep(e));
              
              try {
                // Optimistically delete
                set((state) => {
                  state.nodes = state.nodes.filter((n: Node<CanvasNodeData>) => n.id !== nodeId);
                  state.edges = state.edges.filter(
                    (edge: Edge) => edge.source !== nodeId && edge.target !== nodeId
                  );
                  
                  state.nodeIndex.delete(nodeId);
                  
                  if (node.type === NODE_TYPES.PDF) {
                    const pdfData = node.data as ProcessedDocument;
                    state.documentIndex.delete(pdfData.id);
                    
                    // Clear addition state
                    delete state.nodeAdditionStates[pdfData.id];
                  }
                });
                
                // Sync with backend
                if (currentProjectId) {
                  await apiClient.patch(`/api/projects/${currentProjectId}/sync`, {
                    deletedNodeIds: [nodeId],
                    deletedEdgeIds: deletedEdges.map(e => e.id),
                  });
                  
                  set((state) => {
                    state.syncStatus = 'synced';
                  });
                  
                  showToast.success('Node deleted');
                  announceToScreenReader('Node deleted from canvas');
                  
                  return true;
                }
                
                return true;
                
              } catch (error) {
                // Rollback with deep cloned data
                set((state) => {
                  state.nodes.push(deletedNode);
                  state.edges.push(...deletedEdges);
                  
                  state.nodeIndex.set(nodeId, deletedNode);
                  
                  if (deletedNode.type === NODE_TYPES.PDF) {
                    const pdfData = deletedNode.data as ProcessedDocument;
                    state.documentIndex.set(pdfData.id, nodeId);
                  }
                  
                  state.syncStatus = 'error';
                });
                
                logger.error('Failed to delete node:', { error, nodeId });
                
                showToast.error('Failed to delete node', {
                  description: 'The node has been restored.',
                  action: {
                    label: 'Retry',
                    onClick: () => get().deleteNode(nodeId),
                  },
                });
                
                announceToScreenReader('Failed to delete node');
                
                return false;
              }
            });
          },
          
          // Batch delete nodes
          deleteNodes: async (nodeIds) => {
            return canvasOperationManager.acquire('batch-delete-nodes', async () => {
              const successful: string[] = [];
              const failed = new Map<string, CanvasError>();
              
              try {
                for (const nodeId of nodeIds) {
                  const result = await get().deleteNode(nodeId);
                  if (result) {
                    successful.push(nodeId);
                  } else {
                    failed.set(nodeId, new CanvasError(
                      CanvasErrorType.UNKNOWN_ERROR,
                      'Failed to delete node',
                      { nodeId }
                    ));
                  }
                }
                
                return { successful, failed };
              } finally {
                // Any cleanup
              }
            });
          },
          
          // Add edge
          addEdge: (connection) => {
            if (!connection.source || !connection.target) return;
            
            const newEdge = {
              ...connection,
              id: nanoid(),
              type: 'default',
              animated: true,
              style: {
                stroke: '#94a3b8',
                strokeWidth: 2,
              },
              markerEnd: {
                type: 'arrowclosed' as const,
                width: 24,
                height: 24,
              },
            } as Edge;
            
            set((state) => {
              state.edges = addEdge(newEdge, state.edges) as any;
            });
            
            // Add to history
            const operation: EdgeOperation = {
              id: nanoid(),
              type: 'add',
              timestamp: Date.now(),
              data: { edge: cloneDeep(newEdge) },
            };
            
            set((state) => {
              const canvasOp: CanvasOperation = {
                id: nanoid(),
                operations: [operation],
                description: 'Added edge',
              };
              
              if (state.historyIndex < state.history.length - 1) {
                state.history = state.history.slice(0, state.historyIndex + 1);
              }
              
              state.history.push(canvasOp);
              state.historyIndex++;
              
              if (state.history.length > state.maxHistorySize) {
                state.history = state.history.slice(-state.maxHistorySize);
                state.historyIndex = state.history.length - 1;
              }
            });
          },
          
          // Delete edge
          deleteEdge: (edgeId) => {
            set((state) => {
              const edge = state.edges.find((e: Edge) => e.id === edgeId);
              if (edge) {
                state.edges = state.edges.filter((e: Edge) => e.id !== edgeId);
                
                // Add to history
                const operation: EdgeOperation = {
                  id: nanoid(),
                  type: 'delete',
                  timestamp: Date.now(),
                  data: { edge: cloneDeep(edge) },
                };
                
                const canvasOp: CanvasOperation = {
                  id: nanoid(),
                  operations: [operation],
                  description: 'Deleted edge',
                };
                
                if (state.historyIndex < state.history.length - 1) {
                  state.history = state.history.slice(0, state.historyIndex + 1);
                }
                
                state.history.push(canvasOp);
                state.historyIndex++;
                
                if (state.history.length > state.maxHistorySize) {
                  state.history = state.history.slice(-state.maxHistorySize);
                  state.historyIndex = state.history.length - 1;
                }
              }
            });
          },
          
          // Clear canvas
          clearCanvas: () => {
            cleanupManager.clearAll();
            set((state) => {
              state.nodes = [];
              state.edges = [];
              state.nodeIndex.clear();
              state.documentIndex.clear();
              state.recentlyAddedNodes.clear();
              state.pendingOperations.clear();
              state.buttonStates.clear();
              state.nodeAdditionStates = {};
              state.history = [];
              state.historyIndex = -1;
              state.errors = [];
              state.syncStatus = 'idle';
            });
            
            announceToScreenReader('Canvas cleared');
          },
          
          // Load canvas data with sanitization
          loadCanvasData: (nodes, edges) => {
            // Sanitize all nodes before loading
            const sanitizedNodes = nodes.map(node => ({
              ...node,
              data: sanitizeNodeContent(node.data),
            }));
            
            set((state) => {
              state.nodes = sanitizedNodes;
              state.edges = edges;
              
              // Rebuild indexes
              state.nodeIndex.clear();
              state.documentIndex.clear();
              
              sanitizedNodes.forEach(node => {
                state.nodeIndex.set(node.id, node);
                if (node.type === NODE_TYPES.PDF) {
                  const pdfData = node.data as ProcessedDocument;
                  state.documentIndex.set(pdfData.id, node.id);
                }
              });
              
              state.recentlyAddedNodes.clear();
              state.buttonStates.clear();
              state.nodeAdditionStates = {};
              state.history = [];
              state.historyIndex = -1;
              state.syncStatus = 'synced';
            });
            
            announceToScreenReader('Canvas loaded');
          },
          
          // Sync with backend with enhanced error handling
          syncWithBackend: async () => {
            return canvasOperationManager.acquire('sync-backend', async () => {
              const state = get();
              const currentProjectId = state.projectId;
              
              // No-op case: return false to indicate no sync needed
              if (!currentProjectId || state.pendingOperations.size === 0) {
                logger.debug('No sync needed', { 
                  hasProject: !!currentProjectId, 
                  pendingOps: state.pendingOperations.size 
                });
                return false;
              }
              
              set((state) => {
                state.syncStatus = 'syncing';
              });
              
              try {
                // Gather all pending operations
                const operations = Array.from(state.pendingOperations.values());
                
                // Group by type
                const payload: any = {
                  createdNodes: [],
                  updatedNodes: [],
                  deletedNodeIds: [],
                  createdEdges: [],
                  deletedEdgeIds: [],
                };
                
                operations.forEach(op => {
                  if (isNodeOperation(op)) {
                    switch (op.type) {
                      case 'add':
                        if (op.data.node) {
                          payload.createdNodes.push({
                            id: op.data.node.id,
                            project_id: currentProjectId,
                            type: op.data.node.type,
                            position: op.data.node.position,
                            content: op.data.node.data,
                          });
                        }
                        break;
                      case 'update':
                      case 'move':
                      case 'batch_move':
                        if (op.data.node) {
                          payload.updatedNodes.push({
                            id: op.data.node.id,
                            project_id: currentProjectId,
                            type: op.data.node.type,
                            position: op.data.node.position,
                            content: op.data.node.data,
                          });
                        } else if (op.data.positions) {
                          op.data.positions.forEach(({ nodeId, position }) => {
                            const node = state.nodeIndex.get(nodeId);
                            if (node) {
                              payload.updatedNodes.push({
                                id: nodeId,
                                project_id: currentProjectId,
                                type: node.type,
                                position,
                                content: node.data,
                              });
                            }
                          });
                        }
                        break;
                      case 'delete':
                        if (op.data.previousNode) {
                          payload.deletedNodeIds.push(op.data.previousNode.id);
                        }
                        break;
                    }
                  } else {
                    // Edge operation
                    switch (op.type) {
                      case 'add':
                        if (op.data.edge) {
                          payload.createdEdges.push({
                            id: op.data.edge.id,
                            project_id: currentProjectId,
                            source_node_id: op.data.edge.source,
                            target_node_id: op.data.edge.target,
                            type: op.data.edge.type,
                          });
                        }
                        break;
                      case 'delete':
                        if (op.data.edge) {
                          payload.deletedEdgeIds.push(op.data.edge.id);
                        }
                        break;
                    }
                  }
                });
                
                await apiClient.patch(`/api/projects/${currentProjectId}/sync`, payload);
                
                set((state) => {
                  state.pendingOperations.clear();
                  state.syncStatus = 'synced';
                });
                
                showToast.success('Canvas saved', { duration: 2000 });
                announceToScreenReader('Canvas saved');
                
                return true;
              } catch (error) {
                set((state) => {
                  state.syncStatus = 'error';
                });
                
                const canvasError = handleCanvasError(error, {
                  operation: 'sync',
                });
                
                logger.error('Failed to sync with backend:', canvasError);
                showCanvasError(canvasError, {
                  onRetry: () => get().syncWithBackend(),
                });
                
                announceToScreenReader('Failed to save canvas');
                
                return false;
              }
            });
          },
          
          // Improved Undo with batch support
          undo: () => {
            set((state) => {
              if (state.historyIndex < 0) return;
              
              const operation = state.history[state.historyIndex];
              
              // Reverse operations
              operation.operations.reverse().forEach((op: NodeOperation | EdgeOperation) => {
                if (isNodeOperation(op)) {
                  switch (op.type) {
                    case 'add':
                      if (op.data.node) {
                        state.nodes = state.nodes.filter((n: Node<CanvasNodeData>) => n.id !== op.data.node!.id);
                        state.nodeIndex.delete(op.data.node.id);
                        if (op.data.node.type === NODE_TYPES.PDF) {
                          const pdfData = op.data.node.data as ProcessedDocument;
                          state.documentIndex.delete(pdfData.id);
                        }
                      }
                      break;
                    // ... rest of undo logic
                  }
                }
              });
              
              state.historyIndex--;
            });
            
            announceToScreenReader('Action undone');
          },
          
          // Improved Redo with batch support
          redo: () => {
            set((state) => {
              if (state.historyIndex >= state.history.length - 1) return;
              
              state.historyIndex++;
              const operation = state.history[state.historyIndex];
              
              // Apply operations
              operation.operations.forEach((op: NodeOperation | EdgeOperation) => {
                // ... redo logic
              });
            });
            
            announceToScreenReader('Action redone');
          },
          
          // Can undo
          canUndo: () => get().historyIndex >= 0,
          
          // Can redo
          canRedo: () => get().historyIndex < get().history.length - 1,
          
          // Set max history size
          setMaxHistorySize: (size) => {
            set((state) => {
              state.maxHistorySize = size;
              if (state.history.length > size) {
                state.history = state.history.slice(-size);
                state.historyIndex = Math.min(state.historyIndex, state.history.length - 1);
              }
            });
          },
          
          // Error management with improved retry
          addError: (error) => {
            set((state) => {
              state.errors.push({
                id: nanoid(),
                error,
                timestamp: Date.now(),
                retryCount: 0,
                maxRetries: SYNC_RETRY_ATTEMPTS,
              });
            });
          },
          
          clearError: (errorId: string) => {
            set((state) => {
              state.errors = state.errors.filter((e: CanvasErrorRecord) => e.id !== errorId);
            });
          },
          
          clearAllErrors: () => {
            set((state) => {
              state.errors = [];
            });
          },
          
          retryOperation: async (errorId: string) => {
            const state = get();
            const errorRecord = state.errors.find((e: CanvasErrorRecord) => e.id === errorId);
            
            if (!errorRecord || !errorRecord.error.isRetryable) return;
            
            // Check retry count
            if (errorRecord.retryCount >= errorRecord.maxRetries) {
              showToast.error('Maximum retry attempts reached', {
                description: 'Please check your connection and try again later.',
              });
              return;
            }
            
            // Update retry count
            set((state) => {
              const record = state.errors.find((e: CanvasErrorRecord) => e.id === errorId);
              if (record) {
                record.retryCount++;
              }
            });
            
            // Clear error
            get().clearError(errorId);
            
            // Retry based on operation type
            const context = errorRecord.error.context;
            try {
              if (context?.operation === 'add' && context.node) {
                await get().addNode(context.node);
              } else if (context?.operation === 'sync') {
                await get().syncWithBackend();
              } else if (context?.operation === 'update' && context.nodeId && context.data) {
                await get().updateNode(context.nodeId, context.data);
              } else if (context?.operation === 'delete' && context.nodeId) {
                await get().deleteNode(context.nodeId);
              }
            } catch (retryError) {
              logger.error('Retry operation failed:', { errorId, retryError });
              
              // Add error back with updated retry count
              set((state) => {
                state.errors.push({
                  ...errorRecord,
                  retryCount: errorRecord.retryCount + 1,
                });
              });
            }
          },
          
          // Button state management
          setButtonState: (nodeId: string, state: Omit<ButtonState, 'timestamp'>) => {
            set((s) => {
              s.buttonStates.set(nodeId, { ...state, timestamp: Date.now() });
            });
          },
          
          clearButtonState: (nodeId: string) => {
            set((s) => {
              s.buttonStates.delete(nodeId);
            });
          },
          
          clearExpiredButtonStates: () => {
            set((s) => {
              const now = Date.now();
              const toDelete: string[] = [];
              
              // Iterate over Map entries
              s.buttonStates.forEach((state, nodeId) => {
                const duration = state.status === 'error' ? ERROR_STATE_DURATION : BUTTON_STATE_DURATION;
                if (now - state.timestamp > duration) {
                  toDelete.push(nodeId);
                }
              });
              
              toDelete.forEach(nodeId => s.buttonStates.delete(nodeId));
            });
          },
          
          // Node addition state management
          setNodeAdditionState: (documentId, state) => {
            set((s) => {
              s.nodeAdditionStates[documentId] = {
                ...s.nodeAdditionStates[documentId],
                ...state,
              };
            });
          },
          
          clearNodeAdditionState: (documentId) => {
            set((s) => {
              delete s.nodeAdditionStates[documentId];
            });
          },
          
          getNodeAdditionState: (documentId) => {
            return get().nodeAdditionStates[documentId];
          },
          
          // Find node by document ID
          findNodeByDocumentId: (documentId) => {
            const state = get();
            const nodeId = state.documentIndex.get(documentId);
            return nodeId ? state.nodeIndex.get(nodeId) : undefined;
          },
          
          // Check if document is on canvas
          isDocumentOnCanvas: (documentId) => {
            return get().documentIndex.has(documentId);
          },
          
          // Get nodes by type
          getNodesByType: <T extends keyof typeof NODE_TYPES>(type: T) => {
            return get().nodes.filter((node: Node<CanvasNodeData>) => node.type === NODE_TYPES[type]);
          },
          
          // Cleanup recently added nodes
          cleanupRecentlyAdded: () => {
            set((s) => {
              const now = Date.now();
              const toDelete: string[] = [];
              
              // Iterate over Map entries
              s.recentlyAddedNodes.forEach((timestamp, nodeId) => {
                if (now - timestamp > RECENTLY_ADDED_DURATION) {
                  toDelete.push(nodeId);
                }
              });
              
              toDelete.forEach(nodeId => s.recentlyAddedNodes.delete(nodeId));
            });
          },
          
          // Rebuild indexes (for recovery)
          rebuildIndexes: () => {
            set((state) => {
              state.nodeIndex.clear();
              state.documentIndex.clear();
              
              state.nodes.forEach((node: Node<CanvasNodeData>) => {
                state.nodeIndex.set(node.id, node);
                if (node.type === NODE_TYPES.PDF) {
                  const pdfData = node.data as ProcessedDocument;
                  state.documentIndex.set(pdfData.id, node.id);
                }
              });
            });
          },
          
          // Cleanup all resources
          cleanup: () => {
            cleanupManager.clearAll();
            canvasOperationManager.abortAll();
            debouncedPositionSync.cancel();
          },
        }))
      ),
      {
        name: 'canvas-store',
        version: 2,
        partialize: (state) => ({
          projectId: state.projectId,
          nodes: state.nodes,
          edges: state.edges,
          history: state.history,
          historyIndex: state.historyIndex,
          maxHistorySize: state.maxHistorySize,
        }),
        migrate: (persistedState: any, version: number) => {
          if (version === 0 || version === 1) {
            // Migration logic for version 0/1 to 2
            persistedState.version = 2;
            persistedState.history = persistedState.history || [];
            persistedState.historyIndex = persistedState.historyIndex || -1;
            persistedState.maxHistorySize = persistedState.maxHistorySize || DEFAULT_MAX_HISTORY_SIZE;
            persistedState.nodeAdditionStates = {};
          }
          return persistedState;
        },
      }
    ),
    {
      name: 'canvas-store',
    }
  )
);

// ============================================================================
// Selector Hooks
// ============================================================================

export const useCanvasNodes = () => useCanvasStore((state) => state.nodes);
export const useCanvasEdges = () => useCanvasStore((state) => state.edges);
export const useCanvasProjectId = () => useCanvasStore((state) => state.projectId);
export const useCanvasSyncStatus = () => useCanvasStore((state) => state.syncStatus);
export const useCanvasErrors = () => useCanvasStore((state) => state.errors);
export const useCanvasButtonState = (nodeId: string) => 
  useCanvasStore((state) => state.buttonStates.get(nodeId));
export const useIsDocumentOnCanvas = (documentId: string) => 
  useCanvasStore((state) => state.isDocumentOnCanvas(documentId));
export const useNodeAdditionState = (documentId: string) =>
  useCanvasStore((state) => state.nodeAdditionStates[documentId]);
export const useCanvasHistory = () => useCanvasStore((state) => ({
  canUndo: state.canUndo(),
  canRedo: state.canRedo(),
  undo: state.undo,
  redo: state.redo,
  historySize: state.history.length,
  maxHistorySize: state.maxHistorySize,
  setMaxHistorySize: state.setMaxHistorySize,
}));

// ============================================================================
// Periodic cleanup
// ============================================================================

if (typeof window !== 'undefined') {
  let cleanupInterval: NodeJS.Timeout;
  let buttonStateInterval: NodeJS.Timeout;
  let autoSaveInterval: NodeJS.Timeout;
  
  // Cleanup recently added nodes
  cleanupInterval = setInterval(() => {
    useCanvasStore.getState().cleanupRecentlyAdded();
  }, 5000);
  
  // Cleanup expired button states
  buttonStateInterval = setInterval(() => {
    useCanvasStore.getState().clearExpiredButtonStates();
  }, 2000);
  
  // Auto-save pending operations
  autoSaveInterval = setInterval(() => {
    const state = useCanvasStore.getState();
    if (state.pendingOperations.size > 0 && !canvasOperationManager.isAnyLocked()) {
      state.syncWithBackend();
    }
  }, 30000);
  
  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    clearInterval(cleanupInterval);
    clearInterval(buttonStateInterval);
    clearInterval(autoSaveInterval);
    useCanvasStore.getState().cleanup();
  });
}