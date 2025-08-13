//File: /components/canvas/nodes/NoteNode.tsx
// ============================================================================
// Note: Parent component must use useCallback for onTextChange to ensure memo effectiveness
import React, { memo, useState, useRef, useEffect, useCallback } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import dynamic from 'next/dynamic';
import { apiClient } from '@/lib/apiClient';
import { toast } from 'sonner';

// Dynamically import the toolbar to reduce initial bundle size
const TextSelectionToolbar = dynamic(
  () => import('../menus/TextSelectionToolbar'),
  { ssr: false }
);

export interface NoteNodeData {
  text: string;
}

interface NoteNodeProps extends NodeProps<NoteNodeData> {
  onTextChange?: (id: string, newText: string) => void;
}

interface ToolbarState {
  isOpen: boolean;
  top: number;
  left: number;
  selectedText: string;
  selectionStart: number;
  selectionEnd: number;
}

const propsAreEqual = (
  prevProps: NoteNodeProps,
  nextProps: NoteNodeProps
): boolean => {
  return (
    prevProps.id === nextProps.id &&
    prevProps.selected === nextProps.selected &&
    prevProps.data.text === nextProps.data.text &&
    prevProps.onTextChange === nextProps.onTextChange
  );
};

const NoteNode: React.FC<NoteNodeProps> = ({ 
  id, 
  data, 
  selected, 
  onTextChange 
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(data.text || '');
  const [lastHeight, setLastHeight] = useState<number>(40);
  const [toolbarState, setToolbarState] = useState<ToolbarState>({
    isOpen: false,
    top: 0,
    left: 0,
    selectedText: '',
    selectionStart: 0,
    selectionEnd: 0
  });
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectionTimeoutRef = useRef<NodeJS.Timeout>();
  
  // Text history for undo/redo functionality
  const [textHistory, setTextHistory] = useState<string[]>([data.text || '']);
  const [historyIndex, setHistoryIndex] = useState(0);
  const historyTimeoutRef = useRef<NodeJS.Timeout>();

  // Add to text history with debouncing
  const addToHistory = useCallback((newText: string) => {
    // Clear any pending history update
    if (historyTimeoutRef.current) {
      clearTimeout(historyTimeoutRef.current);
    }
    
    // Debounce history updates to avoid too many entries
    historyTimeoutRef.current = setTimeout(() => {
      setTextHistory(prev => {
        // Remove any history after current index
        const newHistory = prev.slice(0, historyIndex + 1);
        
        // Add new text if different from last entry
        if (newHistory[newHistory.length - 1] !== newText) {
          newHistory.push(newText);
          
          // Limit history size to prevent memory issues
          if (newHistory.length > 50) {
            newHistory.shift();
          }
        }
        
        return newHistory;
      });
      
      setHistoryIndex(prev => Math.min(prev + 1, 49));
    }, 500); // 500ms debounce
  }, [historyIndex]);

  // Handle undo/redo
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      const previousText = textHistory[newIndex];
      setHistoryIndex(newIndex);
      setEditText(previousText);
      
      // Trigger save
      if (onTextChange) {
        onTextChange(id, previousText);
      }
    }
  }, [historyIndex, textHistory, id, onTextChange]);

  const handleRedo = useCallback(() => {
    if (historyIndex < textHistory.length - 1) {
      const newIndex = historyIndex + 1;
      const nextText = textHistory[newIndex];
      setHistoryIndex(newIndex);
      setEditText(nextText);
      
      // Trigger save
      if (onTextChange) {
        onTextChange(id, nextText);
      }
    }
  }, [historyIndex, textHistory, id, onTextChange]);

  // Update edit text when data.text changes from external sources
  useEffect(() => {
    if (!isEditing) {
      setEditText(data.text || '');
      // Reset history when external changes occur
      setTextHistory([data.text || '']);
      setHistoryIndex(0);
    }
  }, [data.text, isEditing]);

  // Auto-resize textarea
  const adjustTextareaHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      const newHeight = Math.max(40, textarea.scrollHeight);
      textarea.style.height = `${newHeight}px`;
      setLastHeight(newHeight);
    }
  }, []);

  // Calculate toolbar position based on textarea selection with dynamic font metrics
  const calculateToolbarPosition = useCallback((textarea: HTMLTextAreaElement) => {
    const { selectionStart, selectionEnd, value } = textarea;
    
    if (selectionStart === selectionEnd) return null;

    // Get textarea position and computed styles
    const textareaRect = textarea.getBoundingClientRect();
    const computedStyle = window.getComputedStyle(textarea);
    
    // Get actual font metrics
    const lineHeight = parseFloat(computedStyle.lineHeight) || 24;
    const fontSize = parseFloat(computedStyle.fontSize) || 14;
    
    // Create a hidden div to measure text width more accurately
    const measureDiv = document.createElement('div');
    measureDiv.style.cssText = `
      position: absolute;
      visibility: hidden;
      white-space: pre-wrap;
      width: ${textarea.clientWidth}px;
      font-family: ${computedStyle.fontFamily};
      font-size: ${computedStyle.fontSize};
      line-height: ${computedStyle.lineHeight};
      padding: ${computedStyle.padding};
    `;
    
    // Get text before selection
    const textBeforeSelection = value.substring(0, selectionStart);
    measureDiv.textContent = textBeforeSelection;
    document.body.appendChild(measureDiv);
    
    // Calculate position based on measured dimensions
    const lines = Math.floor(measureDiv.offsetHeight / lineHeight);
    document.body.removeChild(measureDiv);
    
    // Calculate toolbar position
    const top = textareaRect.top + (lines * lineHeight) - 40; // Position above selection
    const left = textareaRect.left + (textareaRect.width / 2); // Center horizontally
    
    return {
      top: Math.max(10, top),
      left: Math.max(10, Math.min(window.innerWidth - 200, left))
    };
  }, []);

  // Handle text selection
  const handleTextSelection = useCallback(() => {
    if (!isEditing || !textareaRef.current) return;

    // Clear any pending timeout
    if (selectionTimeoutRef.current) {
      clearTimeout(selectionTimeoutRef.current);
    }

    // Delay to ensure selection is complete
    selectionTimeoutRef.current = setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;

      const { selectionStart, selectionEnd, value } = textarea;
      
      if (selectionStart !== selectionEnd) {
        const selectedText = value.substring(selectionStart, selectionEnd);
        const position = calculateToolbarPosition(textarea);
        
        if (position) {
          setToolbarState({
            isOpen: true,
            top: position.top,
            left: position.left,
            selectedText,
            selectionStart,
            selectionEnd
          });
        }
      } else {
        setToolbarState(prev => ({ ...prev, isOpen: false }));
      }
    }, 100);
  }, [isEditing, calculateToolbarPosition]);

  // Replace selected text with new text
  const replaceSelectedText = useCallback((newText: string) => {
    if (!textareaRef.current) return;

    const { selectionStart, selectionEnd } = toolbarState;
    const currentText = editText;
    
    const beforeSelection = currentText.substring(0, selectionStart);
    const afterSelection = currentText.substring(selectionEnd);
    const updatedText = beforeSelection + newText + afterSelection;
    
    setEditText(updatedText);
    
    // Add to history immediately for AI operations
    setTextHistory(prev => {
      const newHistory = [...prev.slice(0, historyIndex + 1), updatedText];
      if (newHistory.length > 50) newHistory.shift();
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, 49));
    
    // Trigger auto-save
    if (onTextChange) {
      onTextChange(id, updatedText);
    }

    // Close toolbar
    setToolbarState(prev => ({ ...prev, isOpen: false }));

    // Restore focus and set cursor position
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const newCursorPos = selectionStart + newText.length;
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 50);
  }, [toolbarState, editText, id, onTextChange, historyIndex]);

  // AI action handlers
  const handleAIAction = useCallback(async (mode: 'paraphrase' | 'expand' | 'summarize') => {
    const { selectedText } = toolbarState;
    
    if (!selectedText) return;

    try {
      const response = await apiClient.post('/api/ai/rewrite', {
        text: selectedText,
        mode
      });

      if (response.data.rewrittenText) {
        replaceSelectedText(response.data.rewrittenText);
        
        // Show warning if text was potentially truncated
        if (response.data.warning) {
          toast.warning(response.data.warning);
        } else {
          toast.success(`Text ${mode}d successfully`);
        }
      }
    } catch (error: any) {
      console.error('AI rewrite error:', error);
      
      // Handle specific error cases with proper type checking
      const status = error?.response?.status;
      
      if (status === 429) {
        toast.error('Too many requests. Please wait a moment.');
      } else if (status === 401) {
        toast.error('Please sign in to use AI features');
      } else if (status === 504) {
        toast.error('Request timed out. Try with shorter text.');
      } else {
        toast.error(`Failed to ${mode} text. Please try again.`);
      }
      
      throw error; // Re-throw for loading state handling
    }
  }, [toolbarState, replaceSelectedText]);

  // Handle double-click to start editing
  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isEditing && onTextChange) {
      setIsEditing(true);
      setEditText(data.text || '');
    }
  }, [isEditing, onTextChange, data.text]);

  // Handle saving changes
  const handleSave = useCallback(() => {
    if (onTextChange && editText !== data.text) {
      onTextChange(id, editText);
    }
    setIsEditing(false);
    setToolbarState(prev => ({ ...prev, isOpen: false }));
  }, [id, editText, onTextChange, data.text]);

  // Handle canceling changes
  const handleCancel = useCallback(() => {
    setEditText(data.text || '');
    setIsEditing(false);
    setToolbarState(prev => ({ ...prev, isOpen: false }));
  }, [data.text]);

  // Handle blur event
  const handleBlur = useCallback((e: React.FocusEvent) => {
    // Don't blur if clicking on toolbar
    const relatedTarget = e.relatedTarget as HTMLElement;
    if (relatedTarget?.closest('[role="toolbar"]')) {
      e.preventDefault();
      return;
    }
    
    handleSave();
  }, [handleSave]);

  // Handle key events
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSave();
    } else if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      handleUndo();
    } else if ((e.metaKey || e.ctrlKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
      e.preventDefault();
      handleRedo();
    }
  }, [handleCancel, handleSave, handleUndo, handleRedo]);

  // Handle text change
  const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newText = e.target.value;
    setEditText(newText);
    addToHistory(newText);
  }, [addToHistory]);

  // Auto-focus and adjust height when editing starts
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      const length = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(length, length);
      adjustTextareaHeight();
    }
  }, [isEditing, adjustTextareaHeight]);

  // Adjust textarea height when text changes
  useEffect(() => {
    if (isEditing) {
      adjustTextareaHeight();
    }
  }, [editText, isEditing, adjustTextareaHeight]);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (selectionTimeoutRef.current) {
        clearTimeout(selectionTimeoutRef.current);
      }
      if (historyTimeoutRef.current) {
        clearTimeout(historyTimeoutRef.current);
      }
    };
  }, []);

  const displayText = data.text || 'Double-click to edit';
  const isEmpty = !data.text || data.text.trim() === '';

  return (
    <>
      <div
        ref={containerRef}
        role="note"
        tabIndex={0}
        aria-label={data.text || 'Empty note'}
        className={`
          relative group
          bg-yellow-100 dark:bg-yellow-900/30
          border-2 border-yellow-400 dark:border-yellow-600
          rounded-lg p-4 min-w-[180px] max-w-[280px]
          shadow-md hover:shadow-lg transition-shadow
          ${isEditing ? 'cursor-text' : 'cursor-pointer'}
          ${selected ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-transparent' : ''}
          focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
          ${isEmpty && !isEditing ? 'opacity-75' : ''}
        `}
        onDoubleClick={handleDoubleClick}
      >
        <Handle
          type="target"
          position={Position.Top}
          className="w-3 h-3 bg-gray-500 dark:bg-gray-400 border-2 border-white dark:border-gray-800 opacity-50"
          isConnectable={true}
        />
        
        {isEditing ? (
          <textarea
            ref={textareaRef}
            value={editText}
            onChange={handleTextChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onMouseUp={handleTextSelection}
            onKeyUp={handleTextSelection}
            onSelect={handleTextSelection}
            className={`
              w-full resize-none border-none outline-none 
              bg-transparent text-sm text-gray-800 dark:text-gray-100
              placeholder-gray-400 dark:placeholder-gray-500
              min-h-[40px] leading-relaxed
            `}
            placeholder="Enter your note..."
            style={{ 
              fontFamily: 'inherit',
              lineHeight: '1.5',
            }}
            aria-label="Note text editor"
          />
        ) : (
          <div 
            className={`
              text-sm text-gray-800 dark:text-gray-100 
              whitespace-pre-wrap break-words select-none
              leading-relaxed
              ${isEmpty ? 'text-gray-500 dark:text-gray-400 italic' : ''}
            `}
            style={{
              minHeight: `${lastHeight}px`,
              transition: 'min-height 0.1s ease-out'
            }}
            aria-live="polite"
            aria-atomic="true"
          >
            {displayText}
          </div>
        )}
        
        <Handle
          type="source"
          position={Position.Bottom}
          className="w-3 h-3 bg-gray-500 dark:bg-gray-400 border-2 border-white dark:border-gray-800 opacity-50"
          isConnectable={true}
        />
        
        {/* Editing hint tooltip */}
        {!isEditing && onTextChange && (
          <div className="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            <div className="bg-gray-800 text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap">
              Double-click to edit
            </div>
          </div>
        )}
        
        {/* Editing mode hints */}
        {isEditing && (
          <div className="absolute -bottom-7 left-0 right-0 flex justify-center opacity-0 group-hover:opacity-60 transition-opacity pointer-events-none">
            <div className="bg-gray-800 text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap">
              Cmd/Ctrl+Z: Undo • Cmd/Ctrl+Y: Redo • Esc: Cancel
            </div>
          </div>
        )}
      </div>

      {/* Text Selection Toolbar */}
      {toolbarState.isOpen && (
        <TextSelectionToolbar
          position={{ top: toolbarState.top, left: toolbarState.left }}
          onParaphrase={() => handleAIAction('paraphrase')}
          onExpand={() => handleAIAction('expand')}
          onSummarize={() => handleAIAction('summarize')}
          onClose={() => setToolbarState(prev => ({ ...prev, isOpen: false }))}
        />
      )}
    </>
  );
};

export default memo(NoteNode, propsAreEqual);