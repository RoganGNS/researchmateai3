// File: /components/canvas/enhancements/EdgeStyling.tsx
// Enhanced edge creation with selection styling
import { Edge, EdgeChange, applyEdgeChanges, MarkerType } from 'reactflow';
import { nanoid } from 'nanoid';

// Define custom edge data type for future extensions
export interface CustomEdgeData {
  label?: string;
}

// Default edge configuration
export const DEFAULT_EDGE_CONFIG = {
  type: 'default' as const,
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
  markerStart: {
    type: MarkerType.ArrowClosed,
    width: 20,
    height: 20,
  },
};

// Helper function to create edges with default styling
export const createEdge = (params: Partial<Edge<CustomEdgeData>>): Edge<CustomEdgeData> => {
  // Ensure we have required fields
  const id = params.id || nanoid();
  const source = params.source || '';
  const target = params.target || '';
  
  // Create the edge with proper typing
  const edge: Edge<CustomEdgeData> = {
    id,
    source,
    target,
    type: params.type || DEFAULT_EDGE_CONFIG.type,
    animated: params.animated !== undefined ? params.animated : DEFAULT_EDGE_CONFIG.animated,
    style: {
      ...DEFAULT_EDGE_CONFIG.style,
      ...params.style,
    },
    markerEnd: params.markerEnd || DEFAULT_EDGE_CONFIG.markerEnd,
    markerStart: params.markerStart || DEFAULT_EDGE_CONFIG.markerStart,
    data: params.data || {},
  };

  // Add any additional properties from params
  return { ...edge, ...params } as Edge<CustomEdgeData>;
};

// Custom hook for edge styling on selection
export const useEdgeSelection = () => {
  const onEdgesChange = (changes: EdgeChange[], edges: Edge<CustomEdgeData>[]) => {
    const nextEdges = applyEdgeChanges(changes, edges);
    
    // Apply selection styling
    const styledEdges = nextEdges.map(edge => ({
      ...edge,
      style: {
        ...edge.style,
        stroke: edge.selected ? '#3b82f6' : '#94a3b8',
        strokeWidth: edge.selected ? 3 : 2,
        transition: 'stroke 0.2s ease, stroke-width 0.2s ease',
      },
      // Markers inherit color from the edge stroke, so we don't need to set color separately
      markerEnd: edge.markerEnd,
      markerStart: edge.markerStart,
    }));
    
    return styledEdges;
  };

  return { onEdgesChange };
};

// Alternative approach with custom marker styling
export const createStyledEdge = (
  params: Partial<Edge<CustomEdgeData>>, 
  isSelected: boolean = false
): Edge<CustomEdgeData> => {
  const baseEdge = createEdge(params);
  
  return {
    ...baseEdge,
    style: {
      ...baseEdge.style,
      stroke: isSelected ? '#3b82f6' : '#94a3b8',
      strokeWidth: isSelected ? 3 : 2,
      transition: 'stroke 0.2s ease, stroke-width 0.2s ease',
    },
    className: isSelected ? 'selected-edge' : '',
  };
};

// CSS to be added to your global styles or component:
/*
.react-flow__edge.selected-edge .react-flow__edge-path {
  stroke: #3b82f6;
  stroke-width: 3;
}

.react-flow__edge.selected-edge marker {
  fill: #3b82f6;
}
*/

// Example usage in CanvasView.tsx:
/*
import { createEdge, useEdgeSelection } from '@/components/canvas/enhancements/EdgeStyling';

// In your component:
const { onEdgesChange: handleEdgeChanges } = useEdgeSelection();

// Replace your current onEdgesChange with:
const onEdgesChange = useCallback((changes: EdgeChange[]) => {
  const styledEdges = handleEdgeChanges(changes, edges);
  setEdges(styledEdges);
}, [edges, setEdges, handleEdgeChanges]);

// When creating new edges:
const onConnect = useCallback((params: Connection) => {
  setEdges((eds) => addEdge(createEdge(params), eds));
}, [setEdges]);
*/