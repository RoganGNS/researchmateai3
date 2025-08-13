// File: /hooks/useAutoSave.ts

import { useEffect, useRef, useState, useCallback } from 'react';
import { Node, Edge } from 'reactflow';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import isEqual from 'fast-deep-equal';
import supabase from '@/lib/supabase/client';

// Custom debounce implementation
interface DebouncedFunction<T extends (...args: any[]) => any> {
  (...args: Parameters<T>): void;
  cancel: () => void;
  flush: () => ReturnType<T> | undefined;
}

function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number,
  options: { leading?: boolean; trailing?: boolean } = {}
): DebouncedFunction<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Parameters<T> | null = null;
  let lastThis: any = null;
  let lastCallTime: number | null = null;
  let result: ReturnType<T> | undefined;

  const { leading = false, trailing = true } = options;

  const invokeFunc = () => {
    if (lastArgs && lastThis) {
      result = func.apply(lastThis, lastArgs);
      lastArgs = null;
      lastThis = null;
    }
    return result;
  };

  const debounced = function (this: any, ...args: Parameters<T>) {
    const now = Date.now();
    const isInvoking = !lastCallTime;

    lastArgs = args;
    lastThis = this;
    lastCallTime = now;

    if (timeoutId) {
      clearTimeout(timeoutId);
    }

    if (isInvoking && leading) {
      invokeFunc();
    }

    timeoutId = setTimeout(() => {
      timeoutId = null;
      lastCallTime = null;
      if (trailing && lastArgs) {
        invokeFunc();
      }
    }, wait);
  };

  debounced.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    lastArgs = null;
    lastThis = null;
    lastCallTime = null;
  };

  debounced.flush = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    return invokeFunc();
  };

  return debounced;
}

// Type definitions
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface UseAutoSaveOptions {
  projectId: string;
  nodes: Node[];
  edges: Edge[];
  debounceMs?: number;
  enableHistory?: boolean;
  positionThreshold?: number; // Threshold for position changes (in pixels)
}

// Specific types for sync payload matching API
interface NodeData {
  id: string;
  project_id: string;
  type: string;
  position: { x: number; y: number };
  content: {
    text?: string;
    color?: string;
    width?: number;
    height?: number;
    // Explicitly list allowed fields, no [key: string]: any
  };
}

interface EdgeData {
  id: string;
  project_id: string;
  source_node_id: string;
  target_node_id: string;
  type?: string;
  data?: Record<string, any>;
  label?: string;
}

interface SyncPayload {
  updatedNodes?: NodeData[];
  createdNodes?: NodeData[];
  deletedNodeIds?: string[];
  updatedEdges?: EdgeData[];
  createdEdges?: EdgeData[];
  deletedEdgeIds?: string[];
}

interface SyncResponse {
  success: boolean;
  timestamp: string;
  version?: number;
  updatedAt?: string;
}

interface DiffHistoryItem {
  timestamp: Date;
  payload: SyncPayload;
  version?: number;
}

// Optimistic update context
interface MutationContext {
  previousData: any;
}

// Constants
const MAX_BEACON_SIZE = 55000; // 55KB safety limit for Safari compatibility
const STATUS_DISPLAY_DURATION = 3000;
const ERROR_DISPLAY_DURATION = 5000;
const BEACON_SIZE_BUFFER = 0.9; // Use 90% of max size for safety
const DEFAULT_POSITION_THRESHOLD = 1; // Ignore position changes smaller than 1px

// Helper to extract comparable fields from node with whitelist
function getComparableNodeData(node: Node): Record<string, any> {
  return {
    position: node.position,
    type: node.type,
    text: node.data?.text,
    color: node.data?.color,
    width: node.data?.width,
    height: node.data?.height
  };
}

// Helper to check if position change is significant
function isSignificantPositionChange(
  pos1: { x: number; y: number },
  pos2: { x: number; y: number },
  threshold: number
): boolean {
  const dx = Math.abs(pos1.x - pos2.x);
  const dy = Math.abs(pos1.y - pos2.y);
  return dx >= threshold || dy >= threshold;
}

// Helper to compare specific fields only
function hasNodeChanged(node1: Node, node2: Node, positionThreshold: number): boolean {
  // Check position change with threshold
  if (!isSignificantPositionChange(node1.position, node2.position, positionThreshold)) {
    // Position change is too small, check other properties
    const data1 = { ...getComparableNodeData(node1), position: undefined };
    const data2 = { ...getComparableNodeData(node2), position: undefined };
    return !isEqual(data1, data2);
  }
  
  // Position change is significant or other properties changed
  return !isEqual(getComparableNodeData(node1), getComparableNodeData(node2));
}

function hasEdgeChanged(edge1: Edge, edge2: Edge): boolean {
  return (
    edge1.source !== edge2.source ||
    edge1.target !== edge2.target ||
    edge1.type !== edge2.type ||
    !isEqual(edge1.data, edge2.data) ||
    (edge1 as any).label !== (edge2 as any).label
  );
}

// Calculate accurate byte size
function getByteSize(str: string): number {
  return new Blob([str]).size;
}

// Sanitize node content to only include allowed fields
function sanitizeNodeContent(data: any): NodeData['content'] {
  return {
    ...(data?.text !== undefined && { text: data.text }),
    ...(data?.color !== undefined && { color: data.color }),
    ...(data?.width !== undefined && { width: data.width }),
    ...(data?.height !== undefined && { height: data.height })
  };
}

export function useAutoSave({ 
  projectId, 
  nodes, 
  edges, 
  debounceMs = 2000,
  enableHistory = false,
  positionThreshold = DEFAULT_POSITION_THRESHOLD
}: UseAutoSaveOptions) {
  const queryClient = useQueryClient();
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  
  // Refs for lifecycle management
  const isMountedRef = useRef(true);
  const previousNodesRef = useRef<Node[]>([]);
  const previousEdgesRef = useRef<Edge[]>([]);
  const isInitialLoadRef = useRef(true);
  const statusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingPromiseRef = useRef<Promise<void> | null>(null);
  const saveCounterRef = useRef(0);
  const authTokenRef = useRef<string | null>(null);
  const tokenExpiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyRef = useRef<DiffHistoryItem[]>([]);
  const debouncedSaveRef = useRef<DebouncedFunction<() => void> | null>(null);
  const authUnsubscribeRef = useRef<(() => void) | null>(null);
  const effectRunRef = useRef<boolean>(false); // For React 18 StrictMode
  
  // Store latest state refs
  const latestNodesRef = useRef<Node[]>(nodes);
  const latestEdgesRef = useRef<Edge[]>(edges);
  
  // Update latest refs
  latestNodesRef.current = nodes;
  latestEdgesRef.current = edges;

  // Get auth token with caching
  const getAuthToken = useCallback(async (): Promise<string | null> => {
    // Return cached token if available
    if (authTokenRef.current) {
      return authTokenRef.current;
    }
    
    const { data: { session } } = await supabase.auth.getSession();
    authTokenRef.current = session?.access_token || null;
    
    // Clear previous timer if exists
    if (tokenExpiryTimerRef.current) {
      clearTimeout(tokenExpiryTimerRef.current);
      tokenExpiryTimerRef.current = null;
    }
    
    // Clear cache after token expires
    if (session?.expires_at) {
      const expiresIn = session.expires_at * 1000 - Date.now();
      tokenExpiryTimerRef.current = setTimeout(() => {
        authTokenRef.current = null;
        tokenExpiryTimerRef.current = null;
      }, Math.max(0, expiresIn - 60000)); // Refresh 1 min before expiry
    }
    
    return authTokenRef.current;
  }, []);

  // Listen to auth state changes (Supabase v2 compatible)
  useEffect(() => {
    const authListener = supabase.auth.onAuthStateChange((event, session) => {
      // Clear cached token on any auth change
      authTokenRef.current = null;
      
      // Clear expiry timer
      if (tokenExpiryTimerRef.current) {
        clearTimeout(tokenExpiryTimerRef.current);
        tokenExpiryTimerRef.current = null;
      }
      
      // Set new token if available
      if (session?.access_token) {
        authTokenRef.current = session.access_token;
        
        // Set new expiry timer
        if (session.expires_at) {
          const expiresIn = session.expires_at * 1000 - Date.now();
          tokenExpiryTimerRef.current = setTimeout(() => {
            authTokenRef.current = null;
            tokenExpiryTimerRef.current = null;
          }, Math.max(0, expiresIn - 60000));
        }
      }
    });

    // Store unsubscribe function if available
    if (authListener?.data?.subscription?.unsubscribe) {
      authUnsubscribeRef.current = () => authListener.data.subscription.unsubscribe();
    }

    return () => {
      authUnsubscribeRef.current?.();
    };
  }, []);

  // Calculate differences with optimized performance
  const calculateDiff = useCallback((
    currentNodes: Node[],
    currentEdges: Edge[],
    prevNodes: Node[],
    prevEdges: Edge[]
  ): SyncPayload => {
    const payload: SyncPayload = {};

    // Create maps for O(1) lookup
    const prevNodeMap = new Map(prevNodes.map(node => [node.id, node]));
    const prevEdgeMap = new Map(prevEdges.map(edge => [edge.id, edge]));
    const currentNodeMap = new Map(currentNodes.map(node => [node.id, node]));
    const currentEdgeMap = new Map(currentEdges.map(edge => [edge.id, edge]));

    // Process nodes
    const createdNodes: NodeData[] = [];
    const updatedNodes: NodeData[] = [];
    const deletedNodeIds: string[] = [];

    // Check for created and updated nodes
    currentNodes.forEach(node => {
      const prevNode = prevNodeMap.get(node.id);
      
      // Only include necessary fields to reduce payload size
      const nodeData: NodeData = {
        id: node.id,
        project_id: projectId,
        type: node.type || 'default',
        position: node.position,
        content: sanitizeNodeContent(node.data)
      };
      
      if (!prevNode) {
        createdNodes.push(nodeData);
      } else if (hasNodeChanged(node, prevNode, positionThreshold)) {
        updatedNodes.push(nodeData);
      }
    });

    // Check for deleted nodes
    prevNodes.forEach(node => {
      if (!currentNodeMap.has(node.id)) {
        deletedNodeIds.push(node.id);
      }
    });

    // Process edges
    const createdEdges: EdgeData[] = [];
    const updatedEdges: EdgeData[] = [];
    const deletedEdgeIds: string[] = [];

    // Check for created and updated edges
    currentEdges.forEach(edge => {
      const prevEdge = prevEdgeMap.get(edge.id);
      
      const edgeData: EdgeData = {
        id: edge.id,
        project_id: projectId,
        source_node_id: edge.source,
        target_node_id: edge.target,
        ...(edge.type && { type: edge.type }),
        ...(edge.data && { data: edge.data }),
        ...((edge as any).label && { label: (edge as any).label })
      };
      
      if (!prevEdge) {
        createdEdges.push(edgeData);
      } else if (hasEdgeChanged(edge, prevEdge)) {
        updatedEdges.push(edgeData);
      }
    });

    // Check for deleted edges
    prevEdges.forEach(edge => {
      if (!currentEdgeMap.has(edge.id)) {
        deletedEdgeIds.push(edge.id);
      }
    });

    // Build payload with sorted arrays for consistent ordering
    if (createdNodes.length > 0) {
      payload.createdNodes = createdNodes.sort((a, b) => a.id.localeCompare(b.id));
    }
    if (updatedNodes.length > 0) {
      payload.updatedNodes = updatedNodes.sort((a, b) => a.id.localeCompare(b.id));
    }
    if (deletedNodeIds.length > 0) {
      payload.deletedNodeIds = deletedNodeIds.sort();
    }
    if (createdEdges.length > 0) {
      payload.createdEdges = createdEdges.sort((a, b) => a.id.localeCompare(b.id));
    }
    if (updatedEdges.length > 0) {
      payload.updatedEdges = updatedEdges.sort((a, b) => a.id.localeCompare(b.id));
    }
    if (deletedEdgeIds.length > 0) {
      payload.deletedEdgeIds = deletedEdgeIds.sort();
    }

    return payload;
  }, [projectId, positionThreshold]);

  // Clear status timeout safely
  const clearStatusTimeout = useCallback(() => {
    if (statusTimeoutRef.current) {
      clearTimeout(statusTimeoutRef.current);
      statusTimeoutRef.current = null;
    }
  }, []);

  // Set status with auto-clear
  const setStatusWithTimeout = useCallback((status: SaveStatus, duration: number) => {
    if (!isMountedRef.current) return;
    
    clearStatusTimeout();
    setSaveStatus(status);
    
    if (status !== 'idle' && status !== 'saving') {
      statusTimeoutRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setSaveStatus('idle');
        }
      }, duration);
    }
  }, [clearStatusTimeout]);

  // Sync mutation using React Query with proper optimistic updates
  const syncMutation = useMutation<SyncResponse, Error, { payload: SyncPayload; saveId: number }, MutationContext>({
    mutationFn: async ({ payload, saveId }) => {
      const token = await getAuthToken();
      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `${projectId}-${saveId}`,
        ...(token && { 'Authorization': `Bearer ${token}` })
      };
      
      const response = await fetch(`/api/projects/${projectId}/sync`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to save changes');
      }

      return response.json();
    },
    onMutate: async ({ saveId }) => {
      if (!isMountedRef.current) return { previousData: null };
      
      clearStatusTimeout();
      setSaveStatus('saving');
      
      // Cancel any outgoing refetches to avoid overwriting optimistic update
      await queryClient.cancelQueries({ queryKey: ['project', projectId] });
      
      // Snapshot the previous value
      const previousData = queryClient.getQueryData(['project', projectId]);
      
      // Return context for potential rollback
      return { previousData };
    },
    onSuccess: (data, { payload, saveId }) => {
      if (!isMountedRef.current) return;
      
      // Only update if this is the latest save
      if (saveId === saveCounterRef.current) {
        setStatusWithTimeout('saved', STATUS_DISPLAY_DURATION);
        setLastSaved(new Date());
        
        // Update previous state
        previousNodesRef.current = [...latestNodesRef.current];
        previousEdgesRef.current = [...latestEdgesRef.current];
        
        // Add to history if enabled (fixed array mutation)
        if (enableHistory) {
          const newItem: DiffHistoryItem = {
            timestamp: new Date(),
            payload,
            version: data.version
          };
          
          if (historyRef.current.length >= 50) {
            // Use splice to maintain same array reference
            historyRef.current.splice(0, historyRef.current.length - 49);
          }
          historyRef.current.push(newItem);
        }
        
        // Optimistically update query data with all server metadata
        queryClient.setQueryData(['project', projectId], (oldData: any) => {
          if (!oldData) return oldData;
          
          return {
            ...oldData,
            nodes: latestNodesRef.current,
            edges: latestEdgesRef.current,
            version: data.version,
            updatedAt: data.updatedAt || data.timestamp
          };
        });
      }
    },
    onError: (error, { saveId }, context) => {
      if (!isMountedRef.current) return;
      
      console.error('Auto-save error:', error);
      
      // Only update if this is the latest save
      if (saveId === saveCounterRef.current) {
        setStatusWithTimeout('error', ERROR_DISPLAY_DURATION);
        
        // Rollback to previous data if available
        if (context?.previousData) {
          queryClient.setQueryData(['project', projectId], context.previousData);
        }
      }
    }
  });

  // Perform sync with proper queuing
  const performSync = useCallback(async (payload: SyncPayload): Promise<void> => {
    // Skip empty payloads
    if (Object.keys(payload).length === 0) return;
    
    // Wait for previous save to complete
    if (savingPromiseRef.current) {
      try {
        await savingPromiseRef.current;
      } catch {
        // Previous save failed, continue with new one
      }
    }
    
    const saveId = ++saveCounterRef.current;
    
    const promise = syncMutation.mutateAsync({ payload, saveId }).then(() => undefined);
    savingPromiseRef.current = promise;
    
    try {
      await promise;
    } finally {
      if (savingPromiseRef.current === promise) {
        savingPromiseRef.current = null;
      }
    }
  }, [syncMutation]);

  // Force save for immediate sync
  const forceSave = useCallback(async (): Promise<void> => {
    const currentNodes = latestNodesRef.current;
    const currentEdges = latestEdgesRef.current;
    const diff = calculateDiff(currentNodes, currentEdges, previousNodesRef.current, previousEdgesRef.current);
    
    if (Object.keys(diff).length > 0) {
      await performSync(diff);
    }
  }, [calculateDiff, performSync]);

  // Beacon save for page unload (optimized for sync)
  const beaconSave = useCallback(() => {
    const currentNodes = latestNodesRef.current;
    const currentEdges = latestEdgesRef.current;
    const diff = calculateDiff(currentNodes, currentEdges, previousNodesRef.current, previousEdgesRef.current);
    
    if (Object.keys(diff).length === 0) return;
    
    // Use cached token to avoid async operations during unload
    const token = authTokenRef.current;
    
    const payloadObj = {
      projectId,
      ...(token && { token }),
      ...diff
    };
    
    const payloadStr = JSON.stringify(payloadObj);
    const payloadSize = getByteSize(payloadStr);
    const sizeLimit = MAX_BEACON_SIZE * BEACON_SIZE_BUFFER;
    
    // First, try to save to localStorage as backup
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(`unsaved-changes-${projectId}`, payloadStr);
      }
    } catch (e) {
      console.warn('Failed to backup to localStorage', e);
    }
    
    // Check payload size for beacon
    if (payloadSize > sizeLimit) {
      console.warn(`Beacon payload too large (${payloadSize} bytes), attempting compression`);
      
      // Calculate priority order for partial save
      const criticalDiff: SyncPayload & { projectId: string; token?: string } = {
        projectId,
        ...(token && { token })
      };
      
      let currentSize = getByteSize(JSON.stringify(criticalDiff));
      
      // Priority: deletions > creations > updates
      const addIfFits = (key: keyof SyncPayload, value: any) => {
        const testPayload = { ...criticalDiff, [key]: value };
        const newSize = getByteSize(JSON.stringify(testPayload));
        if (newSize < sizeLimit) {
          (criticalDiff as any)[key] = value;
          currentSize = newSize;
          return true;
        }
        return false;
      };
      
      // Try to include in priority order
      if (diff.deletedNodeIds) addIfFits('deletedNodeIds', diff.deletedNodeIds);
      if (diff.deletedEdgeIds) addIfFits('deletedEdgeIds', diff.deletedEdgeIds);
      if (diff.createdNodes) addIfFits('createdNodes', diff.createdNodes);
      if (diff.createdEdges) addIfFits('createdEdges', diff.createdEdges);
      
      // For updates, try to include as many as possible
      if (diff.updatedNodes) {
        const minimalNodes = diff.updatedNodes.map(n => ({
          id: n.id,
          project_id: n.project_id,
          position: n.position,
          type: n.type,
          content: { text: n.content.text }
        }));
        addIfFits('updatedNodes', minimalNodes);
      }
      
      if (diff.updatedEdges) {
        addIfFits('updatedEdges', diff.updatedEdges);
      }
      
      const criticalPayloadStr = JSON.stringify(criticalDiff);
      
      if (Object.keys(criticalDiff).length > 2) { // More than just projectId and token
        // Send beacon and clear localStorage on success
        if (navigator.sendBeacon(`/api/projects/${projectId}/sync-beacon`, criticalPayloadStr)) {
          try {
            localStorage.removeItem(`unsaved-changes-${projectId}`);
          } catch (e) {
            // Ignore localStorage errors
          }
        }
      } else {
        console.error('Unable to send beacon - payload too large even after compression');
      }
    } else {
      // Note: sendBeacon doesn't support custom headers, token is in payload
      if (navigator.sendBeacon(`/api/projects/${projectId}/sync-beacon`, payloadStr)) {
        try {
          localStorage.removeItem(`unsaved-changes-${projectId}`);
        } catch (e) {
          // Ignore localStorage errors
        }
      }
    }
  }, [projectId, calculateDiff]);

  // Create debounced save function with dynamic debounce time support
  useEffect(() => {
    // Cancel previous debounced function
    if (debouncedSaveRef.current) {
      debouncedSaveRef.current.cancel();
    }
    
    // Create new debounced function
    debouncedSaveRef.current = debounce(() => {
      const currentNodes = latestNodesRef.current;
      const currentEdges = latestEdgesRef.current;
      const diff = calculateDiff(currentNodes, currentEdges, previousNodesRef.current, previousEdgesRef.current);
      
      if (Object.keys(diff).length > 0) {
        performSync(diff);
      }
    }, Math.max(0, debounceMs), { leading: false, trailing: true });
  }, [debounceMs, calculateDiff, performSync]);

  // Monitor changes (with React 18 StrictMode handling)
  useEffect(() => {
    // Handle React 18 StrictMode double invocation
    if (process.env.NODE_ENV === 'development') {
      if (effectRunRef.current) return;
      effectRunRef.current = true;
    }
    
    if (isInitialLoadRef.current) {
      previousNodesRef.current = [...nodes];
      previousEdgesRef.current = [...edges];
      isInitialLoadRef.current = false;
      return;
    }

    debouncedSaveRef.current?.();
    
    // Reset effect run flag for next render
    return () => {
      if (process.env.NODE_ENV === 'development') {
        effectRunRef.current = false;
      }
    };
  }, [nodes, edges]);

  // Lifecycle management
  useEffect(() => {
    const handleBeforeUnload = () => {
      beaconSave();
    };

    const handlePageHide = () => {
      beaconSave();
    };
    
    // Check for unsaved changes from previous session
    const checkUnsavedChanges = async () => {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        
        const unsavedKey = `unsaved-changes-${projectId}`;
        const unsavedData = localStorage.getItem(unsavedKey);
        if (unsavedData) {
          try {
            const { projectId: _, token: __, ...diff } = JSON.parse(unsavedData);
            await performSync(diff);
            localStorage.removeItem(unsavedKey);
          } catch (e) {
            console.error('Failed to recover unsaved changes', e);
            localStorage.removeItem(unsavedKey); // Clean up corrupted data
          }
        }
      } catch (storageError) {
        // localStorage might be disabled in private mode
        console.warn('Unable to check for unsaved changes:', storageError);
      }
    };
    
    checkUnsavedChanges();

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      isMountedRef.current = false;
      
      // Cancel debounced save
      debouncedSaveRef.current?.cancel();
      
      // Use beacon save on unmount
      beaconSave();
      
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
      
      // Cleanup status timeout
      clearStatusTimeout();
      
      // Cleanup token expiry timer
      if (tokenExpiryTimerRef.current) {
        clearTimeout(tokenExpiryTimerRef.current);
        tokenExpiryTimerRef.current = null;
      }
    };
  }, [beaconSave, clearStatusTimeout, performSync, projectId]);

  // Undo functionality (if history is enabled)
  const undo = useCallback((): void => {
    if (!enableHistory || historyRef.current.length === 0) {
      console.warn('Undo feature is not available. History is empty or disabled.');
      return;
    }
    
    // Safe user notification instead of throwing
    if (typeof window !== 'undefined') {
      alert('Undo feature is under development. Please check back later.');
    }
  }, [enableHistory]);

  return {
    saveStatus,
    lastSaved,
    forceSave,
    isSaving: syncMutation.isPending,
    history: enableHistory ? historyRef.current : undefined,
    undo: enableHistory ? undo : undefined
  };
}