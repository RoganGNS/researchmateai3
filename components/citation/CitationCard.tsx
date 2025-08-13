// File: /components/citation/CitationCard.tsx
// ============================================================================
// Citation Card Component - Enterprise Edition with Full Format Support
// ============================================================================

import React, { memo, useState, useCallback } from 'react';
import { 
  Copy, 
  Check, 
  Trash2, 
  BookOpen, 
  FileText,
  Edit,
  Tag,
  Calendar,
  Users,
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { showToast } from '@/utils/toastManager';
import type { Citation, CitationFormats } from '@/lib/types';

/**
 * Props for CitationCard component
 */
export interface CitationCardProps {
  /** The citation object to display */
  citation: Citation;
  /** Callback when remove button is clicked */
  onRemove: (id: string) => void;
  /** Optional callback when edit is requested */
  onEdit?: (citation: Citation) => void;
  /** Optional callback when citation is selected */
  onSelect?: (id: string, selected: boolean) => void;
  /** Whether the card is selected */
  selected?: boolean;
  /** Whether to show expanded details by default */
  defaultExpanded?: boolean;
  /** Custom className for styling */
  className?: string;
  /** Whether the card is in compact mode */
  compact?: boolean;
}

/**
 * Format button configuration
 */
interface FormatButton {
  key: keyof CitationFormats;
  label: string;
  icon: React.ReactNode;
  color: string;
}

/**
 * Available citation format buttons
 */
const FORMAT_BUTTONS: FormatButton[] = [
  { key: 'apa', label: 'APA', icon: <FileText size={14} />, color: 'blue' },
  { key: 'mla', label: 'MLA', icon: <FileText size={14} />, color: 'green' },
  { key: 'chicago', label: 'Chicago', icon: <FileText size={14} />, color: 'purple' },
  { key: 'ieee', label: 'IEEE', icon: <FileText size={14} />, color: 'orange' },
  { key: 'harvard', label: 'Harvard', icon: <FileText size={14} />, color: 'red' },
  { key: 'bibtex', label: 'BibTeX', icon: <BookOpen size={14} />, color: 'gray' },
];

/**
 * Copy button with feedback animation
 */
const CopyButton = memo<{
  format: keyof CitationFormats;
  label: string;
  content: string;
  icon: React.ReactNode;
  color: string;
  compact?: boolean;
}>(({ format, label, content, icon, color, compact = false }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!content) {
      showToast.warning(`${label} format not available`);
      return;
    }

    const result = await copyToClipboard(content);
    
    if (result.success) {
      setCopied(true);
      showToast.success(`${label} citation copied to clipboard`);
      
      // Reset copied state after animation
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast.error('Failed to copy citation', {
        description: result.error,
      });
    }
  }, [content, label]);

  const buttonClasses = compact
    ? `
        px-2 py-1 text-xs rounded
        transition-all duration-200 transform
        ${copied ? 'scale-95' : 'hover:scale-105'}
        ${copied ? `bg-green-500 text-white` : `bg-${color}-50 hover:bg-${color}-100 text-${color}-700`}
        border ${copied ? 'border-green-500' : `border-${color}-200`}
        flex items-center gap-1
        font-medium
      `
    : `
        px-3 py-2 text-sm rounded-lg
        transition-all duration-200 transform
        ${copied ? 'scale-95' : 'hover:scale-105'}
        ${copied ? `bg-green-500 text-white` : `bg-${color}-50 hover:bg-${color}-100 text-${color}-700`}
        border ${copied ? 'border-green-500' : `border-${color}-200`}
        flex items-center gap-2
        font-medium shadow-sm hover:shadow
      `;

  return (
    <button
      onClick={handleCopy}
      className={buttonClasses}
      title={`Copy ${label} format`}
      aria-label={`Copy ${label} format citation`}
      disabled={!content}
    >
      {copied ? <Check size={compact ? 12 : 14} /> : icon}
      <span>{label}</span>
      {copied && !compact && (
        <span className="text-xs">Copied!</span>
      )}
    </button>
  );
});

CopyButton.displayName = 'CopyButton';

/**
 * Citation metadata display
 */
const CitationMetadata = memo<{
  citation: Citation;
  compact?: boolean;
}>(({ citation, compact = false }) => {
  const { metadata } = citation;
  
  if (!metadata) return null;

  const metadataItems = [
    {
      icon: <Users size={14} />,
      label: 'Authors',
      value: metadata.authors?.join(', '),
      show: metadata.authors && metadata.authors.length > 0,
    },
    {
      icon: <Calendar size={14} />,
      label: 'Year',
      value: metadata.year,
      show: !!metadata.year,
    },
    {
      icon: <BookOpen size={14} />,
      label: 'Journal',
      value: metadata.journal,
      show: !!metadata.journal,
    },
    {
      icon: <ExternalLink size={14} />,
      label: 'DOI',
      value: metadata.doi,
      show: !!metadata.doi,
      isLink: true,
    },
  ].filter(item => item.show);

  if (metadataItems.length === 0) return null;

  return (
    <div className={`${compact ? 'mt-2' : 'mt-3'} space-y-1`}>
      {metadataItems.map((item, index) => (
        <div 
          key={index} 
          className="flex items-start gap-2 text-gray-600 dark:text-gray-400"
        >
          <span className="mt-0.5 text-gray-400">{item.icon}</span>
          <div className="flex-1 text-sm">
            <span className="font-medium">{item.label}:</span>{' '}
            {item.isLink && item.value ? (
              <a 
                href={`https://doi.org/${item.value}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline"
              >
                {item.value}
              </a>
            ) : (
              <span className="text-gray-700 dark:text-gray-300">{item.value}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
});

CitationMetadata.displayName = 'CitationMetadata';

/**
 * Citation Card Component
 * 
 * A reusable component to display a single citation with copy buttons for different formats.
 * Supports expansion to show metadata and notes.
 * 
 * @example
 * ```tsx
 * <CitationCard
 *   citation={citationData}
 *   onRemove={(id) => removeCitation(id)}
 *   onEdit={(citation) => openEditModal(citation)}
 * />
 * ```
 */
export const CitationCard = memo<CitationCardProps>(({
  citation,
  onRemove,
  onEdit,
  onSelect,
  selected = false,
  defaultExpanded = false,
  className = '',
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [removing, setRemoving] = useState(false);

  const handleRemove = useCallback(() => {
    setRemoving(true);
    // Animate before removing
    setTimeout(() => {
      onRemove(citation.id);
      showToast.success('Citation removed');
    }, 200);
  }, [citation.id, onRemove]);

  const handleEdit = useCallback(() => {
    if (onEdit) {
      onEdit(citation);
    }
  }, [citation, onEdit]);

  const handleSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (onSelect) {
      onSelect(citation.id, e.target.checked);
    }
  }, [citation.id, onSelect]);

  const toggleExpanded = useCallback(() => {
    setExpanded(prev => !prev);
  }, []);

  const cardClasses = `
    relative p-4 rounded-lg border transition-all duration-200
    ${removing ? 'opacity-0 transform scale-95' : 'opacity-100 transform scale-100'}
    ${selected ? 'border-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'}
    ${compact ? 'shadow-sm' : 'shadow-md hover:shadow-lg'}
    ${className}
  `;

  return (
    <div className={cardClasses}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          {/* Selection checkbox */}
          {onSelect && (
            <input
              type="checkbox"
              checked={selected}
              onChange={handleSelect}
              className="mr-3 mt-1"
              aria-label={`Select citation: ${citation.sourceTitle}`}
            />
          )}
          
          {/* Title */}
          <h3 className={`${compact ? 'text-sm' : 'text-base'} font-semibold text-gray-900 dark:text-gray-100 line-clamp-2`}>
            {citation.sourceTitle}
          </h3>
          
          {/* Tags */}
          {citation.tags && citation.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {citation.tags.map((tag, index) => (
                <span
                  key={index}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-full"
                >
                  <Tag size={10} />
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
        
        {/* Action buttons */}
        <div className="flex items-center gap-1">
          {onEdit && (
            <button
              onClick={handleEdit}
              className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
              title="Edit citation"
              aria-label="Edit citation"
            >
              <Edit size={16} />
            </button>
          )}
          
          <button
            onClick={toggleExpanded}
            className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors"
            title={expanded ? 'Collapse' : 'Expand'}
            aria-label={expanded ? 'Collapse details' : 'Expand details'}
            aria-expanded={expanded}
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          
          <button
            onClick={handleRemove}
            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
            title="Remove citation"
            aria-label="Remove citation"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      
      {/* Expanded content */}
      {expanded && (
        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
          <CitationMetadata citation={citation} compact={compact} />
          
          {/* Notes */}
          {citation.notes && (
            <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-900 rounded-md">
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-1">Notes</h4>
              <p className="text-sm text-gray-700 dark:text-gray-300">{citation.notes}</p>
            </div>
          )}
          
          {/* Created date */}
          {citation.createdAt && (
            <div className="mt-3 text-xs text-gray-500">
              Added: {new Date(citation.createdAt).toLocaleDateString()}
            </div>
          )}
        </div>
      )}
      
      {/* Format buttons */}
      <div className={`${expanded ? 'mt-4' : 'mt-3'} flex flex-wrap gap-2`}>
        {FORMAT_BUTTONS.map(button => (
          <CopyButton
            key={button.key}
            format={button.key}
            label={button.label}
            content={citation.formats[button.key]}
            icon={button.icon}
            color={button.color}
            compact={compact}
          />
        ))}
      </div>
    </div>
  );
});

CitationCard.displayName = 'CitationCard';

export default CitationCard;