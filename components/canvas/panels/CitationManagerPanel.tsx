// File: /components/canvas/panels/CitationManagerPanel.tsx (Part 1)
// ============================================================================
// Citation Manager Panel - Enterprise Edition with Full Feature Set
// ============================================================================

import React, { memo, useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Search,
  Filter,
  Download,
  Upload,
  Trash2,
  BookOpen,
  Tag,
  Calendar,
  CheckSquare,
  Square,
  FileText,
  FolderOpen,
  AlertCircle,
  Plus,
  Settings,
  Copy
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { CitationCard } from '@/components/citation/CitationCard';
import {
  useCitationStore,
  useAllCitations,
  useSelectedCitations,
  useAllTags,
  useCitationSearch,
  useHasSelectedCitations,
  useCitationStats
} from '@/stores/citationStore';
import type { Citation, CitationExportFormat } from '@/lib/types';
import { showToast } from '@/utils/toastManager';
import { logger } from '@/lib/utils/logger';

/**
 * Panel props
 */
export interface CitationManagerPanelProps {
  /** Whether the panel is open */
  isOpen?: boolean;
  /** Callback when panel is toggled */
  onToggle?: (open: boolean) => void;
  /** Default width of the panel */
  defaultWidth?: number;
  /** Minimum width of the panel */
  minWidth?: number;
  /** Maximum width of the panel */
  maxWidth?: number;
  /** Custom className */
  className?: string;
  /** Whether to show in compact mode */
  compact?: boolean;
}

/**
 * Filter state interface
 */
interface FilterState {
  searchQuery: string;
  selectedTags: string[];
  dateRange: {
    start: Date | null;
    end: Date | null;
  };
  sortBy: 'date' | 'title' | 'author';
  sortOrder: 'asc' | 'desc';
}

/**
 * Export dialog component
 */
const ExportDialog = memo<{
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
}>(({ isOpen, onClose, selectedCount }) => {
  const { exportCitations } = useCitationStore();
  const selectedCitations = useSelectedCitations();
  const [format, setFormat] = useState<CitationExportFormat>('all');
  const [exportSelected, setExportSelected] = useState(false);

  const handleExport = useCallback(() => {
    try {
      const citationIds = exportSelected && selectedCount > 0
        ? selectedCitations.map(c => c.id)
        : undefined;
      
      const exportData = exportCitations(format, citationIds);
      
      if (!exportData) {
        showToast.error('No citations to export');
        return;
      }
      
      // Create download
      const blob = new Blob([exportData], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `citations_${format}_${Date.now()}.${format === 'bibtex' ? 'bib' : 'txt'}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      showToast.success(`Citations exported as ${format.toUpperCase()}`);
      onClose();
    } catch (error) {
      logger.error('Export failed', { error });
      showToast.error('Failed to export citations');
    }
  }, [exportCitations, selectedCitations, format, exportSelected, selectedCount, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-6 w-96"
      >
        <h3 className="text-lg font-semibold mb-4">Export Citations</h3>
        
        <div className="space-y-4">
          {/* Export scope */}
          {selectedCount > 0 && (
            <div className="space-y-2">
              <label className="text-sm font-medium">Export Scope</label>
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={!exportSelected}
                    onChange={() => setExportSelected(false)}
                  />
                  <span className="text-sm">All citations</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={exportSelected}
                    onChange={() => setExportSelected(true)}
                  />
                  <span className="text-sm">Selected citations ({selectedCount})</span>
                </label>
              </div>
            </div>
          )}
          
          {/* Format selection */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as CitationExportFormat)}
              className="w-full px-3 py-2 border rounded-lg"
            >
              <option value="all">All Formats (JSON)</option>
              <option value="apa">APA</option>
              <option value="mla">MLA</option>
              <option value="chicago">Chicago</option>
              <option value="ieee">IEEE</option>
              <option value="harvard">Harvard</option>
              <option value="bibtex">BibTeX</option>
            </select>
          </div>
        </div>
        
        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg"
          >
            Export
          </button>
        </div>
      </motion.div>
    </div>
  );
});

ExportDialog.displayName = 'ExportDialog';
/**
 * Citation Manager Panel Component
 * 
 * A comprehensive sidebar panel for managing all generated citations.
 * Provides search, filter, export, and batch operations.
 * 
 * @example
 * ```tsx
 * <CitationManagerPanel
 *   isOpen={showCitations}
 *   onToggle={setShowCitations}
 * />
 * ```
 */
export const CitationManagerPanel = memo<CitationManagerPanelProps>(({
  isOpen = true,
  onToggle,
  defaultWidth = 400,
  minWidth = 320,
  maxWidth = 600,
  className = '',
  compact = false
}) => {
  // Store hooks
  const citations = useAllCitations();
  const allTags = useAllTags();
  const hasSelection = useHasSelectedCitations();
  const stats = useCitationStats();
  const {
    removeCitation,
    clearAllCitations,
    toggleCitationSelection,
    selectAllCitations,
    clearSelection,
    removeCitations,
    importCitations,
    searchCitations,
    getCitationsByTag
  } = useCitationStore();

  // Local state
  const [collapsed, setCollapsed] = useState(!isOpen);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Computed values
  const selectedCitations = useSelectedCitations();
  const selectedCount = selectedCitations.length;

  // Filter citations based on search and tags
  const filteredCitations = useMemo(() => {
    let results = citations;
    
    // Apply search filter
    if (searchQuery.trim()) {
      results = searchCitations(searchQuery);
    }
    
    // Apply tag filter
    if (selectedTags.length > 0) {
      results = results.filter(citation =>
        selectedTags.some(tag =>
          citation.tags?.some(t => t.toLowerCase() === tag.toLowerCase())
        )
      );
    }
    
    return results;
  }, [citations, searchQuery, selectedTags, searchCitations]);

  // Handlers
  const handleToggle = useCallback(() => {
    const newState = !collapsed;
    setCollapsed(newState);
    onToggle?.(!newState);
  }, [collapsed, onToggle]);

  const handleClearAll = useCallback(() => {
    if (citations.length === 0) return;
    
    if (window.confirm('Are you sure you want to clear all citations? This cannot be undone.')) {
      clearAllCitations();
      showToast.success('All citations cleared');
    }
  }, [citations.length, clearAllCitations]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedCount === 0) return;
    
    if (window.confirm(`Delete ${selectedCount} selected citation(s)?`)) {
      const ids = selectedCitations.map(c => c.id);
      removeCitations(ids);
      clearSelection();
      setBulkSelectMode(false);
      showToast.success(`${selectedCount} citation(s) deleted`);
    }
  }, [selectedCount, selectedCitations, removeCitations, clearSelection]);

  const handleImport = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const format = file.name.endsWith('.bib') ? 'bibtex' : 'json';
        importCitations(content, format);
        showToast.success('Citations imported successfully');
      } catch (error) {
        logger.error('Import failed', { error });
        showToast.error('Failed to import citations');
      }
    };
    reader.readAsText(file);
    
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [importCitations]);

  const handleTagToggle = useCallback((tag: string) => {
    setSelectedTags(prev =>
      prev.includes(tag)
        ? prev.filter(t => t !== tag)
        : [...prev, tag]
    );
  }, []);

  // Panel animation variants
  const panelVariants = {
    open: { x: 0, opacity: 1 },
    closed: { x: '100%', opacity: 0 }
  };

  return (
    <>
      {/* Toggle button */}
      <button
        onClick={handleToggle}
        className={`
          fixed right-0 top-1/2 -translate-y-1/2 z-40
          bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700
          shadow-lg rounded-l-lg p-2 hover:bg-gray-50 dark:hover:bg-gray-700
          transition-all duration-200
          ${collapsed ? '' : 'translate-x-full'}
        `}
        aria-label={collapsed ? 'Open citation manager' : 'Close citation manager'}
      >
        {collapsed ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
      </button>

      {/* Main panel */}
      <motion.div
        initial={false}
        animate={collapsed ? 'closed' : 'open'}
        variants={panelVariants}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className={`
          fixed right-0 top-0 h-full z-30
          bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700
          shadow-xl overflow-hidden
          ${className}
        `}
        style={{ width: defaultWidth }}
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className="flex-shrink-0 border-b border-gray-200 dark:border-gray-700 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <BookOpen size={20} />
                Citation Manager
              </h2>
              <button
                onClick={handleToggle}
                className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                aria-label="Close panel"
              >
                <X size={20} />
              </button>
            </div>
            
            {/* Stats */}
            <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400">
              <span>{stats.total} citation{stats.total !== 1 ? 's' : ''}</span>
              {selectedCount > 0 && (
                <span className="text-blue-600">{selectedCount} selected</span>
              )}
            </div>
          </div>

          {/* Toolbar */}
          <div className="flex-shrink-0 border-b border-gray-200 dark:border-gray-700 p-3">
            {/* Search */}
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="Search citations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            
            {/* Action buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setBulkSelectMode(!bulkSelectMode)}
                className={`
                  px-3 py-1.5 text-xs rounded-lg border transition-colors
                  ${bulkSelectMode 
                    ? 'bg-blue-50 border-blue-300 text-blue-700' 
                    : 'bg-white border-gray-300 hover:bg-gray-50'}
                `}
              >
                {bulkSelectMode ? <CheckSquare size={14} /> : <Square size={14} />}
                <span className="ml-1">Select</span>
              </button>
              
              {bulkSelectMode && (
                <>
                  <button
                    onClick={selectAllCitations}
                    className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50"
                  >
                    Select All
                  </button>
                  <button
                    onClick={clearSelection}
                    className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50"
                  >
                    Clear
                  </button>
                </>
              )}
              
              <button
                onClick={() => setShowFilters(!showFilters)}
                className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50"
              >
                <Filter size={14} className="inline mr-1" />
                Filters
              </button>
              
              <button
                onClick={() => setShowExportDialog(true)}
                className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50"
              >
                <Download size={14} className="inline mr-1" />
                Export
              </button>
              
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50"
              >
                <Upload size={14} className="inline mr-1" />
                Import
              </button>
              
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.bib,.txt"
                onChange={handleImport}
                className="hidden"
                aria-label="Import citations"
              />
              
              {selectedCount > 0 && (
                <button
                  onClick={handleDeleteSelected}
                  className="px-3 py-1.5 text-xs rounded-lg border border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
                >
                  <Trash2 size={14} className="inline mr-1" />
                  Delete ({selectedCount})
                </button>
              )}
            </div>
            
            {/* Tag filters */}
            {showFilters && allTags.length > 0 && (
              <div className="mt-3 pt-3 border-t">
                <div className="text-xs font-medium text-gray-600 mb-2">Filter by tags:</div>
                <div className="flex flex-wrap gap-1">
                  {allTags.map(tag => (
                    <button
                      key={tag}
                      onClick={() => handleTagToggle(tag)}
                      className={`
                        px-2 py-1 text-xs rounded-full transition-colors
                        ${selectedTags.includes(tag)
                          ? 'bg-blue-100 text-blue-700 border border-blue-300'
                          : 'bg-gray-100 text-gray-600 border border-gray-300 hover:bg-gray-200'}
                      `}
                    >
                      <Tag size={10} className="inline mr-1" />
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Citations list */}
          <div className="flex-1 overflow-y-auto p-4">
            {filteredCitations.length === 0 ? (
              <div className="text-center py-12">
                <FolderOpen className="mx-auto text-gray-400 mb-3" size={48} />
                <p className="text-gray-600 dark:text-gray-400 font-medium">
                  {citations.length === 0 
                    ? 'Your generated citations will appear here'
                    : 'No citations match your filters'}
                </p>
                {citations.length === 0 && (
                  <p className="text-sm text-gray-500 mt-2">
                    Right-click in a PDF to generate citations
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <AnimatePresence mode="popLayout">
                  {filteredCitations.map(citation => (
                    <motion.div
                      key={citation.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.2 }}
                    >
                      <CitationCard
                        citation={citation}
                        onRemove={removeCitation}
                        onSelect={bulkSelectMode ? toggleCitationSelection : undefined}
                        selected={bulkSelectMode && selectedCitations.some(c => c.id === citation.id)}
                        compact={compact}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* Footer */}
          {citations.length > 0 && (
            <div className="flex-shrink-0 border-t border-gray-200 dark:border-gray-700 p-3">
              <button
                onClick={handleClearAll}
                className="w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                Clear All Citations
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {/* Export dialog */}
      <AnimatePresence>
        {showExportDialog && (
          <ExportDialog
            isOpen={showExportDialog}
            onClose={() => setShowExportDialog(false)}
            selectedCount={selectedCount}
          />
        )}
      </AnimatePresence>
    </>
  );
});

CitationManagerPanel.displayName = 'CitationManagerPanel';

export default CitationManagerPanel;