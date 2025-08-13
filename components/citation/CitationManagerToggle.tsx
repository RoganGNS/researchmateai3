// File: /components/citation/CitationManagerToggle.tsx
// ============================================================================
// Citation Manager Toggle Button - For Canvas and PDF Viewer Integration
// ============================================================================

import React, { useState, useEffect, useCallback } from 'react';
import { BookOpen, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { CitationManagerPanel } from '@/components/canvas/panels/CitationManagerPanel';
import { useCitationStore, useCitationCount } from '@/stores/citationStore';
import { showToast } from '@/utils/toastManager';

/**
 * Props for Citation Manager Toggle
 */
interface CitationManagerToggleProps {
  /** Initial open state */
  defaultOpen?: boolean;
  /** Position of the toggle button */
  position?: 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
  /** Whether to show badge with citation count */
  showBadge?: boolean;
  /** Custom className for the button */
  className?: string;
  /** Callback when panel opens */
  onOpen?: () => void;
  /** Callback when panel closes */
  onClose?: () => void;
}

/**
 * Citation Manager Toggle Component
 * Provides a floating button to open/close the citation manager panel
 */
export const CitationManagerToggle: React.FC<CitationManagerToggleProps> = ({
  defaultOpen = false,
  position = 'bottom-right',
  showBadge = true,
  className = '',
  onOpen,
  onClose,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const citationCount = useCitationCount();
  
  // Position styles based on prop
  const positionStyles = {
    'top-right': 'top-4 right-4',
    'bottom-right': 'bottom-4 right-4',
    'top-left': 'top-4 left-4',
    'bottom-left': 'bottom-4 left-4',
  };

  /**
   * Toggle panel visibility
   */
  const handleToggle = useCallback(() => {
    const newState = !isOpen;
    setIsOpen(newState);
    
    if (newState) {
      onOpen?.();
    } else {
      onClose?.();
    }
  }, [isOpen, onOpen, onClose]);

  /**
   * Handle keyboard shortcut (Cmd/Ctrl + Shift + C)
   */
  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key === 'C') {
      event.preventDefault();
      handleToggle();
    }
  }, [handleToggle]);

  /**
   * Listen for custom events from other components
   */
  const handleCustomEvent = useCallback((event: CustomEvent<{ open?: boolean }>) => {
    if (event.detail.open !== undefined) {
      setIsOpen(event.detail.open);
      if (event.detail.open) {
        onOpen?.();
      } else {
        onClose?.();
      }
    } else {
      handleToggle();
    }
  }, [handleToggle, onOpen, onClose]);

  // Set up event listeners
  useEffect(() => {
    // Keyboard shortcut
    window.addEventListener('keydown', handleKeyDown);
    
    // Custom events for programmatic control
    window.addEventListener('toggle-citation-manager' as any, handleCustomEvent);
    window.addEventListener('open-citation-manager' as any, () => setIsOpen(true));
    window.addEventListener('close-citation-manager' as any, () => setIsOpen(false));
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('toggle-citation-manager' as any, handleCustomEvent);
      window.removeEventListener('open-citation-manager' as any, () => setIsOpen(true));
      window.removeEventListener('close-citation-manager' as any, () => setIsOpen(false));
    };
  }, [handleKeyDown, handleCustomEvent]);

  // Show notification when new citations are added
  useEffect(() => {
    let previousCount = citationCount;
    
    const checkForNewCitations = () => {
      if (citationCount > previousCount && !isOpen) {
        showToast.info('New citation added', {
          description: 'Click to view in Citation Manager',
          action: {
            label: 'Open',
            onClick: () => setIsOpen(true),
          },
        });
      }
      previousCount = citationCount;
    };
    
    const interval = setInterval(checkForNewCitations, 1000);
    return () => clearInterval(interval);
  }, [citationCount, isOpen]);

  return (
    <>
      {/* Floating Toggle Button */}
      <motion.button
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0, opacity: 0 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={handleToggle}
        className={`
          fixed z-40
          ${positionStyles[position]}
          ${isOpen ? 'hidden' : 'flex'}
          items-center justify-center
          w-14 h-14
          bg-blue-600 hover:bg-blue-700
          text-white
          rounded-full
          shadow-lg hover:shadow-xl
          transition-all duration-200
          ${className}
        `}
        title="Citation Manager (⌘⇧C)"
        aria-label="Open Citation Manager"
      >
        <BookOpen size={24} />
        
        {/* Citation count badge */}
        {showBadge && citationCount > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 
              min-w-[20px] h-5 px-1
              bg-red-500 text-white text-xs font-bold
              rounded-full
              flex items-center justify-center"
          >
            {citationCount > 99 ? '99+' : citationCount}
          </motion.span>
        )}
      </motion.button>

      {/* Citation Manager Panel */}
      <AnimatePresence>
        {isOpen && (
          <CitationManagerPanel
            isOpen={isOpen}
            onToggle={setIsOpen}
            compact={false}
          />
        )}
      </AnimatePresence>
    </>
  );
};

/**
 * Simplified Citation Manager Button for embedding in toolbars
 */
export const CitationManagerButton: React.FC<{
  onClick?: () => void;
  showCount?: boolean;
  className?: string;
}> = ({ onClick, showCount = true, className = '' }) => {
  const citationCount = useCitationCount();
  
  const handleClick = () => {
    const event = new CustomEvent('toggle-citation-manager');
    window.dispatchEvent(event);
    onClick?.();
  };
  
  return (
    <button
      onClick={handleClick}
      className={`
        flex items-center gap-2 px-3 py-2
        bg-blue-600 hover:bg-blue-700
        text-white rounded-lg shadow-sm
        text-sm font-medium transition-colors
        ${className}
      `}
      title="Citation Manager (⌘⇧C)"
    >
      <BookOpen size={16} />
      <span>Citations</span>
      {showCount && citationCount > 0 && (
        <span className="ml-1 px-1.5 py-0.5 bg-blue-500 rounded-full text-xs">
          {citationCount}
        </span>
      )}
    </button>
  );
};

export default CitationManagerToggle;