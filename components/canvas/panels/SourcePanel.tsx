// File: /components/canvas/panels/SourcePanel.tsx
// ============================================================================

'use client';

/**
 * Performance Notes:
 * For large document lists (100+ items), consider implementing:
 * - Virtual scrolling with react-window or @tanstack/react-virtual
 * - Pagination or infinite scroll with react-query
 * - Search/filter functionality with debounced input
 * 
 * Tailwind Configuration Requirements:
 * Ensure the following utilities are enabled in tailwind.config.js:
 * 
 * module.exports = {
 *   safelist: [
 *     'ring-2', 'ring-blue-500', 'ring-offset-2', 
 *     'animate-pulse', 'animate-drag-feedback'
 *   ],
 *   theme: {
 *     extend: {
 *       animation: {
 *         'drag-feedback': 'pulse 0.2s ease-in-out'
 *       }
 *     }
 *   }
 * }
 * 
 * Keyboard Drag Integration:
 * This component dispatches 'keyboard-drag' events. Ensure CanvasView.tsx includes:
 * 
 * useEffect(() => {
 *   const handleKeyboardDrag = (e: CustomEvent) => {
 *     const { format, data } = e.detail;
 *     if (format === 'application/researchmate-pdf') {
 *       const doc = JSON.parse(data);
 *       reactFlowInstance?.addNodes([{
 *         id: generateUniqueId(),
 *         type: 'documentNode',
 *         position: { x: 100, y: 100 },
 *         data: doc
 *       }]);
 *     }
 *   };
 *   
 *   document.addEventListener('keyboard-drag', handleKeyboardDrag as EventListener);
 *   return () => document.removeEventListener('keyboard-drag', handleKeyboardDrag as EventListener);
 * }, [reactFlowInstance]);
 */

import React, { useEffect, useRef, useCallback, useState } from 'react';
import { useProcessedDocuments } from '@/hooks/useProcessedDocuments';
import type { DocumentListItem } from '@/types/api/documents';
import { XCircle, BookOpen } from 'lucide-react';

// Constants
const EMPTY_MESSAGE = "Your processed documents will appear here.";
const ERROR_MESSAGE = "Sorry, we couldn't load your documents.";
const LOADING_ARIA_LABEL = "Loading documents...";
const PANEL_TITLE = "Source Documents";
const UNKNOWN_AUTHOR = "Unknown author";
const DRAG_INSTRUCTIONS = "Press Enter or Space to add document to canvas, or drag with mouse.";
const DRAG_READY_MESSAGE = "Document ready to add to canvas";
const KEYBOARD_DRAG_ANNOUNCEMENT = "Preparing to add document to canvas";
const FEEDBACK_DURATION_MS = 200;

// Generate unique ID for drag instructions with safe character handling
const DRAG_INSTRUCTIONS_ID = `drag-instructions-${PANEL_TITLE
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')}`;

// CSS classes for drag feedback (safelist in Tailwind config)
const DRAG_FEEDBACK_CLASSES = ['ring-2', 'ring-blue-500', 'ring-offset-2'];
const FEEDBACK_ANIMATION_CLASS = 'animate-drag-feedback';

// Component-external event handlers for optimal performance
const createDragStartHandler = (doc: DocumentListItem) => 
  (e: React.DragEvent<HTMLDivElement>) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/researchmate-pdf', JSON.stringify(doc));
    e.currentTarget.setAttribute('aria-grabbed', 'true');
  };

const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
  e.currentTarget.setAttribute('aria-grabbed', 'false');
  // Clean up any residual feedback classes
  e.currentTarget.classList.remove(...DRAG_FEEDBACK_CLASSES, FEEDBACK_ANIMATION_CLASS);
};

const resetAriaGrabbed = (element: HTMLElement) => {
  element.setAttribute('aria-grabbed', 'false');
  element.classList.remove(...DRAG_FEEDBACK_CLASSES, FEEDBACK_ANIMATION_CLASS);
};

export default function SourcePanel(): JSX.Element {
  const { documents, isLoading, error, mutate, status } = useProcessedDocuments();
  const isError = status === 'error';
  const hasInitialFocus = useRef(false);
  const firstDocumentRef = useRef<HTMLDivElement>(null);
  const focusTimeout = useRef<number>();
  const feedbackTimeouts = useRef<Map<string, number>>(new Map());
  const [keyboardFeedbackId, setKeyboardFeedbackId] = useState<string | null>(null);
  const [globalAnnouncement, setGlobalAnnouncement] = useState<string>('');

  // Enhanced focus management with double requestAnimationFrame for complete rendering
  useEffect(() => {
    if (!isLoading && !isError && documents.length > 0 && !hasInitialFocus.current) {
      hasInitialFocus.current = true;
      
      // Double requestAnimationFrame ensures DOM is completely rendered
      const focusFirstItem = () => {
        window.requestAnimationFrame(() => {
          if (!document.activeElement || document.activeElement === document.body) {
            firstDocumentRef.current?.focus();
          }
        });
      };
      
      focusTimeout.current = window.requestAnimationFrame(focusFirstItem);
    }
    
    // Cleanup function
    return () => {
      if (focusTimeout.current) {
        cancelAnimationFrame(focusTimeout.current);
      }
    };
  }, [isLoading, isError, documents.length]);

  // Component unmount cleanup - including global announcements
  useEffect(() => {
    return () => {
      // Clear all pending feedback timeouts
      feedbackTimeouts.current.forEach(timeoutId => clearTimeout(timeoutId));
      feedbackTimeouts.current.clear();
      
      // Clear global announcement to prevent updates on unmounted component
      setGlobalAnnouncement('');
    };
  }, []);

  // Memoized keyboard handler with enhanced feedback and aria-grabbed management
  const createKeyDownHandler = useCallback((doc: DocumentListItem) => 
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        
        // Set feedback state and global announcement
        setKeyboardFeedbackId(doc.id);
        setGlobalAnnouncement(KEYBOARD_DRAG_ANNOUNCEMENT);
        
        // Apply visual feedback classes
        e.currentTarget.classList.add(...DRAG_FEEDBACK_CLASSES, FEEDBACK_ANIMATION_CLASS);
        e.currentTarget.setAttribute('aria-grabbed', 'true');
        
        // Dispatch keyboard-drag event for CanvasView
        const keyboardDragEvent = new CustomEvent('keyboard-drag', {
          detail: {
            format: 'application/researchmate-pdf',
            data: JSON.stringify(doc),
            sourceElement: e.currentTarget
          },
          bubbles: true
        });
        
        document.dispatchEvent(keyboardDragEvent);
        
        // Clear previous timeout for this document if exists
        const existingTimeout = feedbackTimeouts.current.get(doc.id);
        if (existingTimeout) {
          clearTimeout(existingTimeout);
        }
        
        // Clear feedback after configured duration
        const timeoutId = window.setTimeout(() => {
          resetAriaGrabbed(e.currentTarget);
          setKeyboardFeedbackId(null);
          setGlobalAnnouncement('');
          feedbackTimeouts.current.delete(doc.id);
        }, FEEDBACK_DURATION_MS);
        
        feedbackTimeouts.current.set(doc.id, timeoutId);
      }
    }, []);

  // Memoized aria label generator
  const getDocumentAriaLabel = useCallback((doc: DocumentListItem): string => {
    const title = doc.title || 'Untitled document';
    const authors = Array.isArray(doc.authors) ? doc.authors : [];
    const authorsText = authors.length > 0 ? authors.join(', ') : UNKNOWN_AUTHOR;
    const year = (doc.year && typeof doc.year === 'number') ? ` (${doc.year})` : '';
    const feedbackText = keyboardFeedbackId === doc.id ? ` - ${DRAG_READY_MESSAGE}` : '';
    return `"${title}" by ${authorsText}${year}${feedbackText}`;
  }, [keyboardFeedbackId]);

  // Enhanced metadata renderer for future extensibility
  const renderDocumentMetadata = useCallback((doc: DocumentListItem): string => {
    const authors = Array.isArray(doc.authors) ? doc.authors : [];
    const authorsText = authors.length > 0 ? authors.join(', ') : UNKNOWN_AUTHOR;
    
    // Extensible metadata array - add new fields here as needed
    const metadata = [
      authorsText,
      doc.year && typeof doc.year === 'number' ? doc.year : null,
      // Future fields can be added here:
      // doc.journalName,
      // doc.pages,
      // doc.doi
    ].filter(Boolean);
    
    return metadata.join(' • ');
  }, []);

  // Retry handler for error state
  const handleRetry = useCallback(() => {
    mutate();
  }, [mutate]);

  return (
    <aside
      role="complementary"
      aria-label={PANEL_TITLE}
      className="w-80 flex-shrink-0 bg-white border-r border-gray-200 flex flex-col"
    >
      <h2 className="sr-only">{PANEL_TITLE}</h2>
      
      {/* Global announcement area for keyboard drag feedback */}
      {globalAnnouncement && (
        <div className="sr-only" aria-live="assertive" aria-atomic="true">
          {globalAnnouncement}
        </div>
      )}
      
      {/* Scrollable container with proper overflow handling */}
      <div className="flex-1 overflow-y-auto p-4">
        
        {/* Unified semantic list with comprehensive ARIA attributes */}
        <ul
          role="list"
          aria-live="polite"
          aria-busy={isLoading}
          aria-atomic="true"
          aria-label={PANEL_TITLE}
          aria-describedby={DRAG_INSTRUCTIONS_ID}
          className="space-y-2"
        >
          
          {/* Hidden instructions as first child for optimal semantics */}
          <li className="sr-only">
            <div id={DRAG_INSTRUCTIONS_ID}>
              {DRAG_INSTRUCTIONS}
            </div>
          </li>
          
          {/* Loading State */}
          {isLoading && (
            <>
              {/* Screen reader announcement with alert role for immediate attention */}
              <li role="alert" aria-live="assertive">
                <span className="sr-only">{LOADING_ARIA_LABEL}</span>
              </li>
              
              {/* Visual skeleton items */}
              {Array.from({ length: 5 }).map((_, i) => (
                <li key={`skeleton-${i}`} role="listitem" aria-hidden="true">
                  <div className="h-16 bg-gray-200 rounded-md animate-pulse p-3 border border-gray-100">
                    <div className="h-4 bg-gray-300 rounded-md w-3/4 mb-2"></div>
                    <div className="h-3 bg-gray-300 rounded-md w-1/2"></div>
                  </div>
                </li>
              ))}
            </>
          )}

          {/* Error State with Retry */}
          {isError && (
            <li role="listitem">
              <div className="flex items-start text-red-600 p-3 bg-red-50 border border-red-200 rounded-md">
                <XCircle 
                  className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5" 
                  aria-hidden="true"
                  role="img" 
                  aria-label="Error indicator"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-red-800">{ERROR_MESSAGE}</div>
                  {error?.message && (
                    <div className="text-sm text-red-600 mt-1 break-words">
                      {error.message}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="mt-2 text-sm text-blue-600 hover:text-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 rounded-sm px-1 py-0.5"
                    aria-label="Retry loading documents"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            </li>
          )}

          {/* Empty State */}
          {!isLoading && !isError && documents.length === 0 && (
            <li role="listitem">
              <div className="flex items-center justify-center text-gray-500 p-6 text-center">
                <BookOpen 
                  className="w-6 h-6 mr-2 flex-shrink-0" 
                  aria-hidden="true"
                  role="img"
                  aria-label="Empty documents indicator"
                />
                <span>{EMPTY_MESSAGE}</span>
              </div>
            </li>
          )}

          {/* Success State - Document List */}
          {!isLoading && !isError && documents.length > 0 && (
            documents.map((doc, index) => (
              <li key={doc.id} role="listitem">
                <div
                  ref={index === 0 ? firstDocumentRef : undefined}
                  role="button"
                  tabIndex={0}
                  draggable
                  aria-grabbed="false"
                  onDragStart={createDragStartHandler(doc)}
                  onDragEnd={handleDragEnd}
                  onKeyDown={createKeyDownHandler(doc)}
                  className="p-3 border border-gray-200 rounded-md hover:bg-gray-50 hover:border-gray-300 cursor-move focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-150 ease-in-out"
                  aria-label={getDocumentAriaLabel(doc)}
                >
                  <div className="font-semibold text-gray-900 truncate leading-tight" title={doc.title || 'Untitled document'}>
                    {doc.title || 'Untitled document'}
                  </div>
                  <div className="text-sm text-gray-600 truncate mt-1 leading-relaxed">
                    {renderDocumentMetadata(doc)}
                  </div>
                  
                  {/* Screen reader feedback for keyboard interactions */}
                  {keyboardFeedbackId === doc.id && (
                    <div className="sr-only" aria-live="assertive">
                      {DRAG_READY_MESSAGE}
                    </div>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </aside>
  );
}