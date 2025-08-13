// File: /components/canvas/nodes/EditableNoteNode.tsx
// Inline editing for note nodes
import React, { memo, useState, useCallback, useRef, useEffect } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';

export interface EditableNoteNodeData {
  text: string;
  onTextChange?: (nodeId: string, newText: string) => void;
}

const EditableNoteNode: React.FC<NodeProps<EditableNoteNodeData>> = ({ data, selected, dragging, id }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(data.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  
  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
  }, []);
  
  const handleSave = useCallback(() => {
    setIsEditing(false);
    // Update node data through parent callback
    if (data.onTextChange) {
      data.onTextChange(id, editText);
    }
  }, [id, editText, data]);
  
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      setEditText(data.text);
      setIsEditing(false);
    }
  }, [data.text, handleSave]);
  
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
    }
  }, [isEditing]);
  
  // Update local state when data changes
  useEffect(() => {
    setEditText(data.text);
  }, [data.text]);
  
  return (
    <div
      role="button"
      tabIndex={0}
      onDoubleClick={handleDoubleClick}
      data-testid="editable-note-node"
      className={`
        bg-yellow-100 dark:bg-yellow-900/30
        border-2 border-yellow-400 dark:border-yellow-600
        rounded-lg p-4 min-w-[180px] max-w-[280px]
        shadow-md hover:shadow-lg transition-shadow
        ${selected ? 'ring-2 ring-blue-500 ring-offset-2' : ''}
        ${dragging ? 'opacity-50 cursor-grabbing' : 'cursor-pointer'}
        focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
      `}
    >
      <Handle 
        type="target" 
        position={Position.Top}
        className={`
          w-3 h-3 border-2 border-white dark:border-gray-800
          ${selected ? 'bg-blue-500 opacity-100' : 'bg-gray-500 dark:bg-gray-400 opacity-50'}
          hover:opacity-100 transition-opacity
        `}
        isConnectable={true}
      />
      
      {isEditing ? (
        <textarea
          ref={textareaRef}
          value={editText}
          onChange={(e) => setEditText(e.target.value)}
          onBlur={handleSave}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent border-none outline-none resize-none text-sm text-gray-800 dark:text-gray-100"
          style={{ minHeight: '60px' }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <div className="text-sm text-gray-800 dark:text-gray-100 whitespace-pre-wrap break-words select-text">
          {data.text || 'Empty note'}
        </div>
      )}
      
      <Handle 
        type="source" 
        position={Position.Bottom}
        className={`
          w-3 h-3 border-2 border-white dark:border-gray-800
          ${selected ? 'bg-blue-500 opacity-100' : 'bg-gray-500 dark:bg-gray-400 opacity-50'}
          hover:opacity-100 transition-opacity
        `}
        isConnectable={true}
      />
    </div>
  );
};

export default memo(EditableNoteNode);