//File: /components/common/SourceBadge.tsx
// ============================================================================
// Source Badge Component - Enterprise Edition with Enhanced Accessibility
// ============================================================================

import React, { memo, useMemo } from 'react';
import { FileSearch, ChevronDown, FileText, ExternalLink, Hash } from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';

interface SourceBadgeProps {
  sources: string[];
  itemKey: string;
  isExpanded: boolean;
  onToggleExpansion: (key: string) => void;
  onSourceClick: (sourceId: string) => void;
  getDocumentTitle: (docId: string) => string;
}

/**
 * Reusable Source Badge component for displaying and expanding source references
 * Provides a clean UI for source traceability in comparison nodes with full accessibility support
 */
const SourceBadge: React.FC<SourceBadgeProps> = memo(({ 
  sources, 
  itemKey, 
  isExpanded,
  onToggleExpansion,
  onSourceClick,
  getDocumentTitle 
}) => {
  // Handle empty sources gracefully
  if (!sources || sources.length === 0) {
    return null;
  }

  // Remove duplicate source IDs and maintain order
  const uniqueSources = useMemo(() => {
    return Array.from(new Set(sources));
  }, [sources]);

  // Generate tooltip content showing all document IDs
  const tooltipContent = useMemo(() => {
    const sourcesPreview = uniqueSources.slice(0, 3).map(id => id.slice(0, 8)).join(', ');
    const moreCount = uniqueSources.length > 3 ? ` +${uniqueSources.length - 3} more` : '';
    return `Document IDs: ${sourcesPreview}${moreCount}`;
  }, [uniqueSources]);

  return (
    <div className="mt-1" role="region" aria-label="Source references">
      <Tooltip content={tooltipContent}>
        <button
          onClick={() => onToggleExpansion(itemKey)}
          className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900 dark:hover:bg-blue-800 text-blue-700 dark:text-blue-300 rounded-full text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
          aria-label={`${isExpanded ? 'Hide' : 'Show'} ${uniqueSources.length} source document${uniqueSources.length > 1 ? 's' : ''}`}
          aria-expanded={isExpanded}
          aria-controls={`${itemKey}-sources-list`}
        >
          <FileSearch className="w-3 h-3" aria-hidden="true" />
          <span>Sources: {uniqueSources.length}</span>
          <ChevronDown 
            className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            aria-hidden="true" 
          />
        </button>
      </Tooltip>
      
      {isExpanded && (
        <div 
          id={`${itemKey}-sources-list`}
          className="mt-2 ml-4 space-y-1 animate-in slide-in-from-top-2 duration-200"
          role="list"
          aria-label="List of source documents"
        >
          {uniqueSources.map((sourceId, idx) => {
            const title = getDocumentTitle(sourceId);
            const shortId = sourceId.slice(0, 8);
            
            return (
              <Tooltip 
                key={`${itemKey}-source-${sourceId}`}
                content={
                  <div className="text-xs">
                    <div className="font-medium mb-1">{title}</div>
                    <div className="flex items-center gap-1 text-gray-400">
                      <Hash className="w-3 h-3" />
                      <span className="font-mono">ID: {sourceId}</span>
                    </div>
                  </div>
                }
              >
                <button
                  onClick={() => onSourceClick(sourceId)}
                  className="flex items-center gap-1 px-2 py-1 bg-gray-50 hover:bg-gray-100 dark:bg-gray-800 dark:hover:bg-gray-700 rounded text-xs text-gray-700 dark:text-gray-300 transition-colors group w-full text-left focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
                  aria-label={`View source document: ${title}. Document ID: ${shortId}`}
                  role="listitem"
                  tabIndex={0}
                >
                  <FileText 
                    className="w-3 h-3 text-gray-500 group-hover:text-blue-600 dark:text-gray-400 dark:group-hover:text-blue-400 flex-shrink-0" 
                    aria-hidden="true"
                  />
                  <span className="truncate flex-1" style={{ maxWidth: '200px' }}>
                    {title}
                  </span>
                  <span className="text-[10px] text-gray-400 font-mono ml-1">
                    #{shortId}
                  </span>
                  <ExternalLink 
                    className="w-3 h-3 text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" 
                    aria-hidden="true"
                  />
                </button>
              </Tooltip>
            );
          })}
        </div>
      )}
    </div>
  );
});

SourceBadge.displayName = 'SourceBadge';

export default SourceBadge;