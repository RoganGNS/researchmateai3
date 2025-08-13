//File: /components/canvas/menus/TextSelectionToolbar.tsx
// ============================================================================
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { 
  Type, 
  Maximize2, 
  Minimize2, 
  Loader2, 
  X,
  AlertCircle 
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface TextSelectionToolbarProps {
  position: { top: number; left: number };
  onParaphrase: () => Promise<void>;
  onExpand: () => Promise<void>;
  onSummarize: () => Promise<void>;
  onClose: () => void;
}

type ActionType = 'paraphrase' | 'expand' | 'summarize' | null;

const TextSelectionToolbar: React.FC<TextSelectionToolbarProps> = ({
  position,
  onParaphrase,
  onExpand,
  onSummarize,
  onClose
}) => {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState<ActionType>(null);
  const [error, setError] = useState<string | null>(null);
  const [adjustedPosition, setAdjustedPosition] = useState(position);
  const [focusedIndex, setFocusedIndex] = useState(0);
  
  // Button refs for keyboard navigation
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Adjust position to ensure toolbar stays within viewport
  useEffect(() => {
    if (toolbarRef.current) {
      const rect = toolbarRef.current.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      
      let newLeft = position.left;
      let newTop = position.top;

      // Horizontal adjustment
      if (rect.right > viewportWidth - 10) {
        newLeft = viewportWidth - rect.width - 10;
      } else if (rect.left < 10) {
        newLeft = 10;
      }

      // Vertical adjustment
      if (rect.top < 10) {
        newTop = position.top + 50; // Show below selection
      }

      setAdjustedPosition({ top: newTop, left: newLeft });
    }
  }, [position]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const totalButtons = 4; // 3 action buttons + 1 close button
    
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        onClose();
        break;
        
      case 'Tab':
        e.preventDefault();
        if (e.shiftKey) {
          // Move focus backward
          setFocusedIndex(prev => (prev - 1 + totalButtons) % totalButtons);
        } else {
          // Move focus forward
          setFocusedIndex(prev => (prev + 1) % totalButtons);
        }
        break;
        
      case 'ArrowLeft':
        e.preventDefault();
        setFocusedIndex(prev => (prev - 1 + totalButtons) % totalButtons);
        break;
        
      case 'ArrowRight':
        e.preventDefault();
        setFocusedIndex(prev => (prev + 1) % totalButtons);
        break;
    }
  }, [onClose]);

  // Focus management
  useEffect(() => {
    const button = buttonRefs.current[focusedIndex];
    if (button && !loading) {
      button.focus();
    }
  }, [focusedIndex, loading]);

  // Set up event listeners
  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Handle click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        // Delay to allow button clicks to process
        setTimeout(onClose, 100);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  // Auto-focus first button on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      buttonRefs.current[0]?.focus();
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  const handleAction = async (action: ActionType, handler: () => Promise<void>) => {
    setLoading(action);
    setError(null);
    
    try {
      await handler();
      // Success - toolbar will close automatically via onClose in handler
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setTimeout(() => setError(null), 3000);
    } finally {
      setLoading(null);
    }
  };

  const setButtonRef = (index: number) => (el: HTMLButtonElement | null) => {
    buttonRefs.current[index] = el;
  };

  return (
    <AnimatePresence>
      <motion.div
        ref={toolbarRef}
        initial={{ opacity: 0, scale: 0.9, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: -10 }}
        transition={{ duration: 0.15 }}
        style={{
          position: 'fixed',
          top: adjustedPosition.top,
          left: adjustedPosition.left,
          zIndex: 9999,
        }}
        className="flex items-center gap-1 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 p-1"
        role="toolbar"
        aria-label="Text manipulation toolbar"
      >
        {/* Paraphrase Button */}
        <button
          ref={setButtonRef(0)}
          onClick={() => handleAction('paraphrase', onParaphrase)}
          disabled={loading !== null}
          className={`
            relative group p-2 rounded-md transition-all
            ${loading === 'paraphrase' 
              ? 'bg-blue-100 dark:bg-blue-900/30' 
              : 'hover:bg-gray-100 dark:hover:bg-gray-700'}
            ${loading !== null && loading !== 'paraphrase' ? 'opacity-50 cursor-not-allowed' : ''}
            focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1
          `}
          aria-label="Paraphrase selected text"
          title="Paraphrase (Tab to navigate)"
        >
          {loading === 'paraphrase' ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
          ) : (
            <Type className="w-4 h-4 text-gray-700 dark:text-gray-300" />
          )}
          <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Paraphrase
          </span>
        </button>

        {/* Expand Button */}
        <button
          ref={setButtonRef(1)}
          onClick={() => handleAction('expand', onExpand)}
          disabled={loading !== null}
          className={`
            relative group p-2 rounded-md transition-all
            ${loading === 'expand' 
              ? 'bg-green-100 dark:bg-green-900/30' 
              : 'hover:bg-gray-100 dark:hover:bg-gray-700'}
            ${loading !== null && loading !== 'expand' ? 'opacity-50 cursor-not-allowed' : ''}
            focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-1
          `}
          aria-label="Expand selected text"
          title="Expand"
        >
          {loading === 'expand' ? (
            <Loader2 className="w-4 h-4 animate-spin text-green-600 dark:text-green-400" />
          ) : (
            <Maximize2 className="w-4 h-4 text-gray-700 dark:text-gray-300" />
          )}
          <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Expand
          </span>
        </button>

        {/* Summarize Button */}
        <button
          ref={setButtonRef(2)}
          onClick={() => handleAction('summarize', onSummarize)}
          disabled={loading !== null}
          className={`
            relative group p-2 rounded-md transition-all
            ${loading === 'summarize' 
              ? 'bg-purple-100 dark:bg-purple-900/30' 
              : 'hover:bg-gray-100 dark:hover:bg-gray-700'}
            ${loading !== null && loading !== 'summarize' ? 'opacity-50 cursor-not-allowed' : ''}
            focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-1
          `}
          aria-label="Summarize selected text"
          title="Summarize"
        >
          {loading === 'summarize' ? (
            <Loader2 className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-400" />
          ) : (
            <Minimize2 className="w-4 h-4 text-gray-700 dark:text-gray-300" />
          )}
          <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Summarize
          </span>
        </button>

        {/* Separator */}
        <div className="w-px h-6 bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Close Button */}
        <button
          ref={setButtonRef(3)}
          onClick={onClose}
          className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-1"
          aria-label="Close toolbar (Esc)"
          title="Close (Esc)"
        >
          <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
        </button>

        {/* Error Message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="absolute left-full ml-2 top-1/2 -translate-y-1/2 flex items-center gap-2 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 px-3 py-1.5 rounded-md shadow-md whitespace-nowrap"
          >
            <AlertCircle className="w-4 h-4" />
            <span className="text-sm">{error}</span>
          </motion.div>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

export default TextSelectionToolbar;