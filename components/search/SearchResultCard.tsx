//File: /components/search/SearchResultCard.tsx
// ============================================================================
// SearchResultCard Component - AI-Enhanced Paper Display with Security
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { 
  FileText, Calendar, Users, Award, ChevronDown, ChevronUp, 
  Plus, CheckSquare, Square, ExternalLink, Sparkles, Quote,
  Check, AlertTriangle, Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { sanitizeHtml } from '@/utils/sanitizer';

interface Author {
  name: string;
}

interface AISummary {
  researchQuestion: string | null;
  methodology: string | null;
  keyFindings: string | null;
  aiConfidenceScore: number | null;
  aiError?: string;
}

interface SearchResult {
  paperId: string;
  title: string;
  abstract: string | null;
  year: number | null;
  authors: Author[];
  citationCount: number;
  doi: string | null;
  aiSummary: AISummary;
}

interface SearchResultCardProps {
  result: SearchResult;
  isSelected: boolean;
  isAdded?: boolean;
  addedStatus?: 'adding' | 'added' | 'duplicate' | 'error';
  onAddToCanvas: (paperId: string) => void;
  onToggleSelect: (paperId: string, event?: React.MouseEvent) => void;
  // Fixed: Proper typing for HTML5 drag and drop
  onDragStart?: (paperId: string, event: React.DragEvent<HTMLDivElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent) => void;
  tabIndex?: number;
  'aria-selected'?: boolean;
}

const SearchResultCard: React.FC<SearchResultCardProps> = ({
  result,
  isSelected,
  isAdded = false,
  addedStatus,
  onAddToCanvas,
  onToggleSelect,
  onDragStart,
  onKeyDown,
  tabIndex = 0,
  'aria-selected': ariaSelected,
}) => {
  const [showAbstract, setShowAbstract] = useState(false);
  const abstractRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to abstract when expanded
  useEffect(() => {
    if (showAbstract && abstractRef.current) {
      abstractRef.current.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'nearest' 
      });
    }
  }, [showAbstract]);

  // Render confidence score as visual indicator
  const renderConfidenceScore = (score: number | null) => {
    if (!score) return null;
    
    const stars = Array.from({ length: 5 }, (_, i) => i + 1);
    const level = Math.floor(score);
    const labels = ['Very Low', 'Low', 'Moderate', 'High', 'Very High'];
    const label = labels[level - 1] || 'Unknown';
    const color = score >= 4 ? 'text-green-600' : score >= 3 ? 'text-yellow-600' : 'text-orange-600';

    return (
      <div className="flex items-center gap-2">
        <span className="text-xs text-gray-500">AI Confidence:</span>
        <div className="flex items-center gap-0.5" aria-label={`AI confidence: ${label}`}>
          {stars.map(star => (
            <Sparkles
              key={star}
              className={`w-3.5 h-3.5 ${star <= score ? color : 'text-gray-300'}`}
              fill={star <= score ? 'currentColor' : 'none'}
            />
          ))}
        </div>
        <span className={`text-xs ${color} font-medium`}>{label}</span>
      </div>
    );
  };

  const handleKeyDownAction = (e: React.KeyboardEvent<HTMLButtonElement>, action: () => void) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  };

  // Fixed: HTML5 drag start handler with correct typing
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    if (onDragStart) {
      // Set drag data for accessibility and functionality
      e.dataTransfer.setData('text/plain', result.paperId);
      e.dataTransfer.effectAllowed = 'copy';
      onDragStart(result.paperId, e);
    }
  };

  // Secure click handlers to prevent XSS
  const handleAddToCanvas = (e: React.MouseEvent) => {
    e.stopPropagation();
    onAddToCanvas(result.paperId);
  };

  const handleToggleSelect = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleSelect(result.paperId, e);
  };

  const handleToggleAbstract = () => {
    setShowAbstract(!showAbstract);
  };

  // Validate and sanitize DOI for security
  const getValidatedDOILink = (doi: string | null): string | null => {
    if (!doi) return null;
    // Basic DOI validation regex
    const doiPattern = /^10\.\d{4,}\/[-._;()\/:a-zA-Z0-9]+$/;
    if (doiPattern.test(doi)) {
      return `https://doi.org/${encodeURIComponent(doi)}`;
    }
    return null;
  };

  const validatedDOILink = getValidatedDOILink(result.doi);

  // Get add button content based on status
  const getAddButtonContent = () => {
    switch (addedStatus) {
      case 'adding':
        return (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Adding...</span>
          </>
        );
      case 'added':
      case 'duplicate':
        return (
          <>
            <Check className="w-4 h-4" />
            <span>Added</span>
          </>
        );
      case 'error':
        return (
          <>
            <AlertTriangle className="w-4 h-4" />
            <span>Failed</span>
          </>
        );
      default:
        return (
          <>
            <Plus className="w-4 h-4" />
            <span>Add to Canvas</span>
          </>
        );
    }
  };
  
  const getAddButtonClassName = () => {
    const baseClass = "flex-1 flex items-center justify-center gap-2 px-4 py-2.5 font-medium rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-offset-2";
    
    switch (addedStatus) {
      case 'adding':
        return `${baseClass} bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 cursor-wait`;
      case 'added':
      case 'duplicate':
        return `${baseClass} bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300 focus:ring-green-500`;
      case 'error':
        return `${baseClass} bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-900/30 focus:ring-red-500`;
      default:
        return `${baseClass} bg-blue-600 hover:bg-blue-700 text-white focus:ring-blue-500`;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
    >
      <article
        className={`
          bg-white dark:bg-gray-800 rounded-lg border-2 
          ${isSelected ? 'border-blue-500 shadow-lg ring-2 ring-blue-200 dark:ring-blue-900' : 'border-gray-200 dark:border-gray-700'}
          p-6 transition-all duration-200 hover:shadow-md
          ${onDragStart ? 'cursor-move' : 'cursor-pointer'}
        `}
        draggable={!!onDragStart}
        onDragStart={onDragStart ? handleDragStart : undefined}
        onClick={handleToggleSelect}
        onKeyDown={onKeyDown}
        tabIndex={tabIndex}
        role="checkbox"
        aria-checked={isSelected}
        aria-selected={ariaSelected}
        aria-label={`Select paper: ${result.title}`}
      >
        {/* Header Section */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2 line-clamp-2">
              {validatedDOILink ? (
                <a
                  href={validatedDOILink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors inline-flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.title) }}
                />
              ) : (
                <span dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.title) }} />
              )}
              {validatedDOILink && <ExternalLink className="w-4 h-4 inline ml-1" />}
            </h3>
            
            {/* Metadata */}
            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
              {result.authors.length > 0 && (
                <div className="flex items-center gap-1">
                  <Users className="w-4 h-4" />
                  <span className="line-clamp-1">
                    {result.authors.slice(0, 3).map(a => sanitizeHtml(a.name)).join(', ')}
                    {result.authors.length > 3 && ` +${result.authors.length - 3} more`}
                  </span>
                </div>
              )}
              
              {result.year && (
                <div className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  <span>{result.year}</span>
                </div>
              )}
              
              <div className="flex items-center gap-1">
                <Award className="w-4 h-4" />
                <span>{result.citationCount} citations</span>
              </div>
            </div>
          </div>

          {/* Selection Checkbox */}
          <button
            onClick={handleToggleSelect}
            onKeyDown={(e) => handleKeyDownAction(e, () => onToggleSelect(result.paperId))}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
            aria-label={isSelected ? 'Deselect for comparison' : 'Select for comparison'}
            tabIndex={-1}
          >
            {isSelected ? (
              <CheckSquare className="w-5 h-5 text-blue-600" />
            ) : (
              <Square className="w-5 h-5 text-gray-400" />
            )}
          </button>
        </div>

        {/* AI Summary Section - "Insight First" Design */}
        <div className="mb-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-medium text-blue-900 dark:text-blue-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              AI-Powered Insights
            </h4>
            {renderConfidenceScore(result.aiSummary.aiConfidenceScore)}
          </div>

          {result.aiSummary.aiError ? (
            <p className="text-sm text-red-600 dark:text-red-400 italic">
              {sanitizeHtml(result.aiSummary.aiError)}
            </p>
          ) : (
            <div className="space-y-3">
              {result.aiSummary.researchQuestion && (
                <div>
                  <h5 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Research Question
                  </h5>
                  <p 
                    className="text-sm text-gray-900 dark:text-gray-100"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.aiSummary.researchQuestion) }}
                  />
                </div>
              )}
              
              {result.aiSummary.methodology && (
                <div>
                  <h5 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Methodology
                  </h5>
                  <p 
                    className="text-sm text-gray-900 dark:text-gray-100"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.aiSummary.methodology) }}
                  />
                </div>
              )}
              
              {result.aiSummary.keyFindings && (
                <div>
                  <h5 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Key Findings
                  </h5>
                  <p 
                    className="text-sm text-gray-900 dark:text-gray-100"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.aiSummary.keyFindings) }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Progressive Disclosure - Abstract Toggle */}
        {result.abstract && (
          <div className="mb-4">
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleToggleAbstract();
              }}
              onKeyDown={(e) => handleKeyDownAction(e, handleToggleAbstract)}
              className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
              aria-expanded={showAbstract}
              aria-controls={`abstract-${result.paperId}`}
              tabIndex={-1}
            >
              {showAbstract ? (
                <>
                  <ChevronUp className="w-4 h-4" />
                  Hide Abstract
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" />
                  Show Abstract
                </>
              )}
            </button>
            
            <AnimatePresence>
              {showAbstract && (
                <motion.div
                  ref={abstractRef}
                  id={`abstract-${result.paperId}`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg">
                    <h5 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      Original Abstract
                    </h5>
                    <p 
                      className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(result.abstract) }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Action Buttons - Workflow Integration */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleAddToCanvas}
            disabled={addedStatus === 'adding' || addedStatus === 'added' || addedStatus === 'duplicate'}
            onKeyDown={(e) => handleKeyDownAction(e, () => onAddToCanvas(result.paperId))}
            className={getAddButtonClassName()}
            aria-label={`Add "${result.title}" to canvas`}
            tabIndex={-1}
          >
            {getAddButtonContent()}
          </button>
        </div>

        {/* Future Feature Placeholder - Authoritative Citations */}
        <div className="mt-4 p-3 bg-gray-50 dark:bg-gray-900/30 rounded-lg border border-dashed border-gray-300 dark:border-gray-700">
          <div className="flex items-center gap-2 text-gray-400">
            <Quote className="w-4 h-4" />
            <span className="text-xs italic">Authoritative Citations - Coming Soon</span>
          </div>
        </div>
      </article>
    </motion.div>
  );
};

export default SearchResultCard;