//File: /components/canvas/menus/CanvasPaneMenu.tsx
// ============================================================================

import React from 'react';
import { GitCompare, Layers, X } from 'lucide-react';

interface CanvasPaneMenuProps {
  onClose: () => void;
  onCompareDocuments: () => void;
  disabledCompare?: boolean;
  onBatchCompare?: () => void;
  selectedCount?: number;
}

const CanvasPaneMenu: React.FC<CanvasPaneMenuProps> = ({
  onClose,
  onCompareDocuments,
  disabledCompare = true,
  onBatchCompare,
  selectedCount = 0,
}) => {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 p-1 min-w-[200px]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 dark:border-gray-700">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Canvas Menu</span>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded transition-colors"
          aria-label="Close menu"
        >
          <X className="w-3 h-3 text-gray-500 dark:text-gray-400" />
        </button>
      </div>
      
      <div className="py-1">
        <button
          onClick={() => {
            onCompareDocuments();
            onClose();
          }}
          disabled={disabledCompare}
          className={`
            w-full flex items-center gap-3 px-3 py-2 text-sm text-left
            ${disabledCompare 
              ? 'text-gray-400 dark:text-gray-600 cursor-not-allowed' 
              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
            }
            transition-colors
          `}
        >
          <GitCompare className="w-4 h-4" />
          <span>Compare Documents</span>
          {selectedCount > 0 && (
            <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">
              ({selectedCount} selected)
            </span>
          )}
        </button>
        
        {onBatchCompare && selectedCount >= 6 && (
          <button
            onClick={() => {
              onBatchCompare();
              onClose();
            }}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-left text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <Layers className="w-4 h-4" />
            <span>Batch Compare</span>
            <span className="ml-auto text-xs text-gray-500 dark:text-gray-400">
              ({Math.floor(selectedCount / 5)} batches)
            </span>
          </button>
        )}
      </div>
      
      {disabledCompare && (
        <div className="px-3 py-2 border-t border-gray-200 dark:border-gray-700">
          <p className="text-xs text-gray-500 dark:text-gray-400 italic">
            Select at least 2 PDF documents to compare
          </p>
        </div>
      )}
    </div>
  );
};

export default CanvasPaneMenu;