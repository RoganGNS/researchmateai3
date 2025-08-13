//File: /components/canvas/menus/ExportMenu.tsx
// ============================================================================

import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { FileText, FileJson, FileDown, FileType, Loader2, X, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ExportMenuProps {
  onExportMarkdown: () => void;
  onExportJSON: () => void;
  onExportDocx: () => void;
  onExportPdf: () => void;
  isLoading: boolean;
  onClose: () => void;
  anchorElement?: HTMLElement | null;
  lastExportedFormat?: string; // Track last exported format
}

// Future-proof: Support dynamic export formats
interface ExportMenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  handler: () => void;
  extension: string;
}

const ExportMenu: React.FC<ExportMenuProps> = ({
  onExportMarkdown,
  onExportJSON,
  onExportDocx,
  onExportPdf,
  isLoading,
  onClose,
  anchorElement,
  lastExportedFormat
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [error, setError] = useState<string | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [recentlyExported, setRecentlyExported] = useState<string | null>(lastExportedFormat || null);

  // Update recently exported when prop changes
  useEffect(() => {
    if (lastExportedFormat) {
      setRecentlyExported(lastExportedFormat);
      // Clear the indicator after 5 seconds
      const timer = setTimeout(() => setRecentlyExported(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [lastExportedFormat]);

  // Define menu items for easier extension
  const menuItems: ExportMenuItem[] = [
    {
      id: 'markdown',
      label: 'Export as Markdown',
      icon: FileText,
      handler: onExportMarkdown,
      extension: '.md'
    },
    {
      id: 'json',
      label: 'Export as JSON',
      icon: FileJson,
      handler: onExportJSON,
      extension: '.json'
    },
    {
      id: 'docx',
      label: 'Export as Word',
      icon: FileType,
      handler: onExportDocx,
      extension: '.docx'
    },
    {
      id: 'pdf',
      label: 'Export as PDF',
      icon: FileDown,
      handler: onExportPdf,
      extension: '.pdf'
    }
  ];

  // Calculate menu position with useLayoutEffect for faster initial positioning
  useLayoutEffect(() => {
    if (!anchorElement || !menuRef.current) return;

    const updatePosition = () => {
      const anchorRect = anchorElement.getBoundingClientRect();
      const menuRect = menuRef.current!.getBoundingClientRect();
      
      let top = anchorRect.bottom + 8;
      let left = anchorRect.left;

      // Adjust if menu would overflow viewport
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      // Horizontal adjustment
      if (left + menuRect.width > viewportWidth - 16) {
        left = anchorRect.right - menuRect.width;
      }

      // Vertical adjustment - show above if not enough space below
      if (top + menuRect.height > viewportHeight - 16) {
        top = anchorRect.top - menuRect.height - 8;
      }

      setPosition({ top, left });
    };

    updatePosition();
    
    // Update position on window resize
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true); // Capture phase for nested scrolls
    
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorElement]);

  // Handle keyboard navigation with arrow keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
          
        case 'ArrowUp':
          e.preventDefault();
          setFocusedIndex(prev => 
            prev > 0 ? prev - 1 : menuItems.length - 1
          );
          break;
          
        case 'ArrowDown':
          e.preventDefault();
          setFocusedIndex(prev => 
            prev < menuItems.length - 1 ? prev + 1 : 0
          );
          break;
          
        case 'Enter':
          e.preventDefault();
          if (!isLoading && menuItems[focusedIndex]) {
            handleExport(menuItems[focusedIndex].id, menuItems[focusedIndex].handler);
          }
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, focusedIndex, isLoading, menuItems]);

  // Focus management
  useEffect(() => {
    const button = menuRef.current?.querySelectorAll('button[role="menuitem"]')[focusedIndex];
    if (button instanceof HTMLElement) {
      button.focus();
    }
  }, [focusedIndex]);

  // Handle click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        // Check if click is on the anchor element (export button)
        if (anchorElement && anchorElement.contains(e.target as Node)) {
          return;
        }
        onClose();
      }
    };

    // Delay to prevent immediate closing when menu opens
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [onClose, anchorElement]);

  // Initial focus
  useEffect(() => {
    setFocusedIndex(0);
  }, []);

  // Enhanced onClose that returns focus to anchor
  const handleClose = useCallback(() => {
    onClose();
    // Return focus to anchor element for accessibility
    requestAnimationFrame(() => {
      anchorElement?.focus();
    });
  }, [onClose, anchorElement]);

  const handleExport = useCallback((format: string, handler: () => void) => {
    setError(null);
    try {
      handler();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
      setTimeout(() => setError(null), 3000);
    }
  }, []);

  return (
    <AnimatePresence>
      <motion.div
        ref={menuRef}
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        transition={{ duration: 0.15 }}
        style={{
          position: 'fixed',
          top: position.top,
          left: position.left,
          zIndex: 50,
        }}
        className={`
          bg-white dark:bg-gray-800 rounded-lg shadow-lg 
          border border-gray-200 dark:border-gray-700 py-2 
          min-w-[200px] max-w-[90vw] md:max-w-[400px]
          ${menuItems.length > 5 ? 'max-h-[400px] overflow-y-auto' : ''}
        `}
        role="menu"
        aria-label="Export options"
      >
        {/* Error message */}
        {error && (
          <div className="px-3 py-2 mb-2 bg-red-50 dark:bg-red-900/20 border-b border-red-200 dark:border-red-800">
            <div className="flex items-center gap-2 text-red-700 dark:text-red-300 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          </div>
        )}

        {/* Scrollable menu items container */}
        <div className={menuItems.length > 5 ? 'overflow-y-auto max-h-[300px]' : ''}>
          {/* Dynamic menu items */}
          {menuItems.map((item, index) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => handleExport(item.id, item.handler)}
                onMouseEnter={() => setFocusedIndex(index)}
                disabled={isLoading}
                className={`
                  w-full px-4 py-2 text-left flex items-center gap-3 transition-colors
                  ${isLoading 
                    ? 'opacity-50 cursor-not-allowed' 
                    : 'hover:bg-gray-100 dark:hover:bg-gray-700'}
                  ${focusedIndex === index ? 'bg-gray-100 dark:bg-gray-700' : ''}
                  focus:outline-none focus:bg-gray-100 dark:focus:bg-gray-700
                `}
                role="menuitem"
                aria-label={item.label}
                tabIndex={focusedIndex === index ? 0 : -1}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-gray-500 flex-shrink-0" />
                ) : (
                  <Icon className="w-4 h-4 text-gray-600 dark:text-gray-400 flex-shrink-0" />
                )}
                <span className="text-sm text-gray-700 dark:text-gray-300 flex-1">
                  {item.label}
                </span>
                {recentlyExported === item.id && (
                  <span className="text-xs text-green-600 dark:text-green-400 mr-2">
                    ✓ Exported
                  </span>
                )}
                <span className="ml-auto text-xs text-gray-500 dark:text-gray-500">
                  {item.extension}
                </span>
              </button>
            );
          })}
        </div>

        {/* Divider */}
        <div className="my-2 border-t border-gray-200 dark:border-gray-700" />

        {/* Close button */}
        <button
          onClick={handleClose}
          className="w-full px-4 py-2 text-left flex items-center gap-3 transition-colors hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:bg-gray-100 dark:focus:bg-gray-700"
          role="menuitem"
          aria-label="Close menu (Esc)"
          tabIndex={0}
        >
          <X className="w-4 h-4 text-gray-600 dark:text-gray-400 flex-shrink-0" />
          <span className="text-sm text-gray-700 dark:text-gray-300">
            Cancel
          </span>
          <span className="ml-auto text-xs text-gray-500 dark:text-gray-500">
            Esc
          </span>
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

export default ExportMenu;