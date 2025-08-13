// File: /components/canvas/nodes/PdfNode.tsx
// ============================================================================

'use client';

import { memo, useRef, useCallback } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import type { ProcessedDocument } from '@/types/api/documents';
import { FileText } from 'lucide-react';

// Type for PDF node data
export type PdfNodeData = ProcessedDocument;

// Extend NodeProps to include style
interface ExtendedNodeProps<T = any> extends NodeProps<T> {
  style?: React.CSSProperties;
}

// TODO(i18n): Replace with useTranslation hook
// const { t } = useTranslation();
// const FALLBACK_TEXT = {
//   UNKNOWN_AUTHOR: t('pdf.unknownAuthor'),
//   YEAR_UNKNOWN: t('pdf.yearUnknown'),
//   UNTITLED_DOCUMENT: t('pdf.untitledDocument'),
// };

const FALLBACK_TEXT = {
  UNKNOWN_AUTHOR: 'Unknown Author',
  YEAR_UNKNOWN: 'Year unknown',
  UNTITLED_DOCUMENT: 'Untitled Document',
} as const;

const PdfNode: React.FC<ExtendedNodeProps<PdfNodeData>> = (props) => {
  const { data, style = {}, selected } = props;
  
  const cleanId = data.id.replace(/[^a-z0-9_-]/gi, '');
  
  // Generate stable ID once on mount
  const hintIdRef = useRef<string>();
  if (!hintIdRef.current) {
    hintIdRef.current = `pdf-node-hint-${cleanId || Math.random().toString(36).slice(2, 8)}`;
  }
  const hintId = hintIdRef.current;
  
  // Handle keyboard interaction (optional - remove if not needed)
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      // Example: props.onNodeClick?.(data.id);
      console.log('Node activated:', data.id);
    }
  }, [data.id]);
  
  const authorsText = data.authors && data.authors.length > 0 
    ? data.authors.join(', ') 
    : FALLBACK_TEXT.UNKNOWN_AUTHOR;
  const yearText = data.year != null ? data.year : FALLBACK_TEXT.YEAR_UNKNOWN;
  const title = data.title || FALLBACK_TEXT.UNTITLED_DOCUMENT;
  
  const baseClass = 'bg-blue-50 border-2 border-blue-200 rounded-lg p-4 w-72 shadow-md min-h-[5rem] transition-shadow duration-200';
  const selectedClass = selected ? 'ring-2 ring-blue-400 shadow-lg' : '';
  const wrapperClass = [baseClass, selectedClass].filter(Boolean).join(' ');
  
  return (
    <div 
      style={style}
      className={wrapperClass}
      data-selected={selected}
      tabIndex={0}
      role="button"
      aria-label={`PDF Document: ${title}`}
      aria-describedby={hintId}
      onKeyDown={handleKeyDown}
    >
      <div id={hintId} className="sr-only">
        Use drag handles to connect. Press Enter to activate.
      </div>
      
      <Handle 
        type="target" 
        position={Position.Top} 
        isConnectable={true}
        className="w-3 h-3 bg-blue-500 border-2 border-white shadow-sm hover:bg-blue-600 transition-colors"
        aria-label="Connect input to this PDF document"
      />
      
      <div className="space-y-2">
        <div className="flex items-center space-x-2 mb-3">
          <FileText className="w-6 h-6 text-blue-600 flex-shrink-0" aria-hidden="true" />
          <div className="text-lg font-bold text-gray-900 truncate flex-1" title={title}>
            {title}
          </div>
        </div>
        
        <div className="text-sm text-gray-700 leading-relaxed" title={authorsText}>
          {authorsText}
        </div>
        
        <div className="text-sm text-gray-500 italic">
          {yearText}
        </div>
      </div>
      
      <Handle 
        type="source" 
        position={Position.Bottom} 
        isConnectable={true}
        className="w-3 h-3 bg-green-500 border-2 border-white shadow-sm hover:bg-green-600 transition-colors"
        aria-label="Connect output from this PDF document"
      />
    </div>
  );
};

// Memoize with custom comparison
const propsAreEqual = (
  prevProps: ExtendedNodeProps<PdfNodeData>,
  nextProps: ExtendedNodeProps<PdfNodeData>
): boolean => {
  return (
    prevProps.id === nextProps.id &&
    prevProps.selected === nextProps.selected &&
    prevProps.data.id === nextProps.data.id &&
    prevProps.data.title === nextProps.data.title &&
    JSON.stringify(prevProps.data.authors) === JSON.stringify(nextProps.data.authors) &&
    prevProps.data.year === nextProps.data.year
  );
};

export default memo(PdfNode, propsAreEqual) as React.FC<NodeProps<PdfNodeData>>;