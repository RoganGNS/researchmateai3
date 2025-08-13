// File: /components/canvas/nodes/ComparisonNode.tsx
// ============================================================================
// Comparison Node Component - Enterprise Edition with Source Traceability
// ============================================================================

import React, { memo, useState, useRef, useCallback } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import type { Node } from 'reactflow';
import { 
  FileText, GitBranch, Search, Grid3x3, Download, Lightbulb, 
  Info, X, RefreshCw, ChevronDown, ExternalLink, FileSearch,
  CheckCircle, AlertCircle
} from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';
import { 
  exportToMarkdown, exportToJSON, exportToDocx, exportToPdf, 
  downloadFile, generateFilename, formatFileSize 
} from '@/lib/utils/export';
import { apiClient } from '@/lib/apiClient';
import { useCanvas } from '@/contexts/CanvasContext';
import { createComponentLogger } from '@/lib/utils/logger-helpers';
import ExportMenu from '@/components/canvas/menus/ExportMenu';
import SourceBadge from '@/components/common/SourceBadge';
import { toast } from 'sonner';
import { nanoid } from 'nanoid';

const logger = createComponentLogger('ComparisonNode');

/**
 * Enhanced data structure for comparison node with source tracking
 */
export interface ComparisonNodeData {
  commonThemes: Array<{
    statement: string;
    sources: string[];
  }>;
  coreDifferences: Array<{
    statement: string;
    sources: string[];
  }>;
  researchGaps: Array<{
    statement: string;
    sources: string[];
  }>;
  methodologyMatrix: Array<{
    documentId: string;
    documentTitle: string;
    methodology: string;
    sampleSize: string;
    keyVariables: string;
  }>;
  // Optional metadata
  nodeType?: 'comparison';
  createdAt?: string;
  comparisonId?: string;
  metadata?: {
    documentCount: number;
    generatedAt: string;
    sourceTrackingEnabled: boolean;
  };
}

// Define the PDF node data structure
interface PdfNodeData {
  id: string;
  title?: string;
  [key: string]: any;
}

interface RelatedSuggestion {
  title: string;
  rationale: string;
  keywords: string[];
  searchQuery: string;
}

// Constants for file size limits
const MAX_EXPORT_SIZE_MB = 5;
const MAX_EXPORT_SIZE_BYTES = MAX_EXPORT_SIZE_MB * 1024 * 1024;
const WARNING_EXPORT_SIZE_BYTES = 1 * 1024 * 1024; // 1MB warning threshold

/**
 * Enhanced Comparison Node component with source traceability
 */
const ComparisonNode: React.FC<NodeProps<ComparisonNodeData>> = ({ 
  data, 
  selected,
  id 
}) => {
  // Fixed: Added proper typing for useCanvas hook
  const canvasContext = useCanvas();
  const projectId = canvasContext?.projectId;
  const focusNode = canvasContext?.focusNode;
  // Get nodes from ReactFlow instance
  const reactFlowInstance = canvasContext?.reactFlowInstance?.current;
  const nodes = reactFlowInstance?.getNodes() as Array<Node<any>> | undefined || [];
  
  const nodeLogger = logger.child({ nodeId: id, projectId });
  
  const { 
    commonThemes = [], 
    coreDifferences = [], 
    researchGaps = [], 
    methodologyMatrix = [],
    metadata
  } = data;

  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<RelatedSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [lastExportedFormat, setLastExportedFormat] = useState<string | undefined>(undefined);
  const [expandedSources, setExpandedSources] = useState<Set<string>>(new Set());
  const exportButtonRef = useRef<HTMLButtonElement>(null);

  // Helper function to handle source click - focus on the source node
  const handleSourceClick = useCallback((sourceId: string) => {
    nodeLogger.info('Source node focus requested', { sourceId });
    
    // Fixed: Properly typed node search
    const sourceNode = nodes?.find((node) => 
      node.type === 'pdf' && node.data?.id === sourceId
    );
    
    if (sourceNode && focusNode) {
      focusNode(sourceNode.id);
      toast.info('Focusing on source document', {
        description: sourceNode.data?.title || 'Document',
        duration: 2000
      });
    } else {
      toast.warning('Source document not found on canvas');
    }
  }, [nodes, focusNode, nodeLogger]);

  // Toggle source expansion
  const toggleSourceExpansion = useCallback((key: string) => {
    setExpandedSources(prev => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  }, []);

  // Helper to get document title from ID
  const getDocumentTitle = useCallback((docId: string): string => {
    const doc = methodologyMatrix.find(m => m.documentId === docId);
    if (doc) return doc.documentTitle;
    
    // Fixed: Properly typed node search
    const node = nodes?.find((n) => 
      n.type === 'pdf' && n.data?.id === docId
    );
    
    return node?.data?.title || `Document ${docId.slice(0, 8)}`;
  }, [methodologyMatrix, nodes]);

  // Load AI suggestions
  const loadSuggestions = useCallback(async (regenerate: boolean = false) => {
    if (loadingSuggestions) return;
    
    setLoadingSuggestions(true);
    nodeLogger.info('Loading AI suggestions', { regenerate });
    
    try {
      // Simulate AI suggestion generation - replace with actual API call
      const response = await apiClient.post('/api/ai/suggest-literature', {
        commonThemes,
        coreDifferences,
        researchGaps,
        regenerate
      });
      
      if (response.data?.suggestions) {
        setSuggestions(response.data.suggestions);
        setShowSuggestions(true);
        toast.success('Literature suggestions generated');
      }
    } catch (error) {
      nodeLogger.error('Failed to load suggestions', { error });
      toast.error('Failed to generate suggestions');
    } finally {
      setLoadingSuggestions(false);
    }
  }, [commonThemes, coreDifferences, researchGaps, loadingSuggestions, nodeLogger]);

  // Export handlers
  const handleExportMarkdown = useCallback(async () => {
    setExportLoading(true);
    try {
      // Pass data as ComparisonNodeData with title as second parameter
      const content = exportToMarkdown(
        data,  // Pass the entire data object
        'Comparison Report'  // Title as second parameter
      );
      
      await downloadFile(
        content,
        generateFilename('comparison-report', 'md'),
        'text/markdown'
      );
      
      setLastExportedFormat('markdown');
      toast.success('Exported as Markdown');
    } catch (error) {
      nodeLogger.error('Export failed', { error, format: 'markdown' });
      toast.error('Export failed');
    } finally {
      setExportLoading(false);
      setIsExportMenuOpen(false);
    }
  }, [data, nodeLogger]);

  const handleExportJSON = useCallback(async () => {
    setExportLoading(true);
    try {
      // Pass data as ComparisonNodeData
      const content = exportToJSON(data);
      
      await downloadFile(
        content,
        generateFilename('comparison-report', 'json'),
        'application/json'
      );
      
      setLastExportedFormat('json');
      toast.success('Exported as JSON');
    } catch (error) {
      nodeLogger.error('Export failed', { error, format: 'json' });
      toast.error('Export failed');
    } finally {
      setExportLoading(false);
      setIsExportMenuOpen(false);
    }
  }, [data, nodeLogger]);

  const handleExportDocx = useCallback(async () => {
    setExportLoading(true);
    try {
      // Pass data as ComparisonNodeData with title as second parameter
      const blob = await exportToDocx(
        data,  // Pass the entire data object
        'Comparison Report'  // Title as second parameter
      );
      
      await downloadFile(
        blob,
        generateFilename('comparison-report', 'docx'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      
      setLastExportedFormat('docx');
      toast.success('Exported as Word Document');
    } catch (error) {
      nodeLogger.error('Export failed', { error, format: 'docx' });
      toast.error('Export failed');
    } finally {
      setExportLoading(false);
      setIsExportMenuOpen(false);
    }
  }, [data, nodeLogger]);

  const handleExportPdf = useCallback(async () => {
    setExportLoading(true);
    try {
      // Pass data as ComparisonNodeData with title as second parameter
      const blob = await exportToPdf(
        data,  // Pass the entire data object
        'Comparison Report'  // Title as second parameter
      );
      
      await downloadFile(
        blob,
        generateFilename('comparison-report', 'pdf'),
        'application/pdf'
      );
      
      setLastExportedFormat('pdf');
      toast.success('Exported as PDF');
    } catch (error) {
      nodeLogger.error('Export failed', { error, format: 'pdf' });
      toast.error('Export failed');
    } finally {
      setExportLoading(false);
      setIsExportMenuOpen(false);
    }
  }, [data, nodeLogger]);

  return (
    <div 
      className={`
        bg-gray-100 dark:bg-gray-800 border-2 border-gray-300 dark:border-gray-600 rounded-lg shadow-lg
        ${selected ? 'ring-2 ring-blue-500 ring-offset-2' : ''}
        min-w-[400px] max-w-[600px] p-4
        transition-all duration-200 ease-in-out
      `}
    >
      {/* Header with export button and source tracking indicator */}
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-300 dark:border-gray-600">
        <FileText className="w-5 h-5 text-gray-600 dark:text-gray-400" />
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 flex-1">
          Comparison Report
        </h3>
        
        {/* Source Tracking Indicator */}
        {metadata?.sourceTrackingEnabled && (
          <Tooltip content="This comparison includes source document tracking">
            <div className="flex items-center gap-1 px-2 py-1 bg-green-100 dark:bg-green-900 rounded text-xs">
              <CheckCircle className="w-3 h-3 text-green-600 dark:text-green-400" />
              <span className="text-green-700 dark:text-green-300">Source Tracking</span>
            </div>
          </Tooltip>
        )}
        
        <Tooltip content="Get AI suggestions for related literature">
          <button
            onClick={() => loadSuggestions(false)}
            disabled={loadingSuggestions}
            className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors"
            aria-label="Get AI suggestions"
          >
            <Lightbulb className={`w-4 h-4 ${loadingSuggestions ? 'text-gray-400 animate-pulse' : 'text-yellow-600'}`} />
          </button>
        </Tooltip>
        
        {/* Unified Export Button */}
        <div className="relative">
          <Tooltip content="Export report">
            <button
              ref={exportButtonRef}
              onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
              disabled={exportLoading}
              className={`
                flex items-center gap-1 px-2 py-1.5 
                bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600
                rounded transition-colors
                ${exportLoading ? 'opacity-50 cursor-not-allowed' : ''}
                ${isExportMenuOpen ? 'bg-gray-300 dark:bg-gray-600' : ''}
              `}
              aria-label="Export options"
              aria-expanded={isExportMenuOpen}
              aria-haspopup="menu"
            >
              <Download className="w-4 h-4 text-gray-600 dark:text-gray-300" />
              <span className="text-sm text-gray-700 dark:text-gray-200">Export</span>
              <ChevronDown className={`w-3 h-3 text-gray-600 dark:text-gray-300 transition-transform ${isExportMenuOpen ? 'rotate-180' : ''}`} />
            </button>
          </Tooltip>
          
          {/* Export Menu */}
          {isExportMenuOpen && (
            <ExportMenu
              onExportMarkdown={handleExportMarkdown}
              onExportJSON={handleExportJSON}
              onExportDocx={handleExportDocx}
              onExportPdf={handleExportPdf}
              isLoading={exportLoading}
              onClose={() => setIsExportMenuOpen(false)}
              anchorElement={exportButtonRef.current}
              lastExportedFormat={lastExportedFormat}
            />
          )}
        </div>
      </div>

      {/* Common Themes Section with Source Tracking */}
      {commonThemes.length > 0 && (
        <div className="mb-4" role="region" aria-labelledby="common-themes-heading">
          <div className="flex items-center gap-2 mb-2">
            <GitBranch className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h4 id="common-themes-heading" className="font-medium text-gray-700 dark:text-gray-300">
              Common Themes
            </h4>
            <Tooltip content="Shared concepts and topics across compared documents">
              <Info 
                className="w-3 h-3 text-gray-400" 
                tabIndex={0} 
                role="img"
                aria-label="Information about common themes" 
              />
            </Tooltip>
          </div>
          <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400 ml-6" role="list">
            {commonThemes.map((theme, index) => {
              const itemKey = `theme-${index}`;
              return (
                <li key={itemKey} className="relative" role="listitem">
                  <div className="flex items-start">
                    <span className="mr-2" aria-hidden="true">•</span>
                    <div className="flex-1">
                      <span>{theme.statement}</span>
                      <SourceBadge 
                        sources={theme.sources} 
                        itemKey={itemKey}
                        isExpanded={expandedSources.has(itemKey)}
                        onToggleExpansion={toggleSourceExpansion}
                        onSourceClick={handleSourceClick}
                        getDocumentTitle={getDocumentTitle}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Core Differences Section with Source Tracking */}
      {coreDifferences.length > 0 && (
        <div className="mb-4" role="region" aria-labelledby="core-differences-heading">
          <div className="flex items-center gap-2 mb-2">
            <GitBranch className="w-4 h-4 text-orange-600" aria-hidden="true" />
            <h4 id="core-differences-heading" className="font-medium text-gray-700 dark:text-gray-300">
              Core Differences
            </h4>
            <Tooltip content="Key differences in approach, findings, or conclusions">
              <Info 
                className="w-3 h-3 text-gray-400" 
                tabIndex={0} 
                role="img"
                aria-label="Information about core differences" 
              />
            </Tooltip>
          </div>
          <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400 ml-6" role="list">
            {coreDifferences.map((difference, index) => {
              const itemKey = `diff-${index}`;
              return (
                <li key={itemKey} className="relative" role="listitem">
                  <div className="flex items-start">
                    <span className="mr-2" aria-hidden="true">•</span>
                    <div className="flex-1">
                      <span>{difference.statement}</span>
                      <SourceBadge 
                        sources={difference.sources} 
                        itemKey={itemKey}
                        isExpanded={expandedSources.has(itemKey)}
                        onToggleExpansion={toggleSourceExpansion}
                        onSourceClick={handleSourceClick}
                        getDocumentTitle={getDocumentTitle}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Research Gaps Section with Source Tracking */}
      {researchGaps.length > 0 && (
        <div className="mb-4" role="region" aria-labelledby="research-gaps-heading">
          <div className="flex items-center gap-2 mb-2">
            <Search className="w-4 h-4 text-purple-600" aria-hidden="true" />
            <h4 id="research-gaps-heading" className="font-medium text-gray-700 dark:text-gray-300">
              Research Gaps
            </h4>
            <Tooltip content="Potential areas for future research based on the comparison">
              <Info 
                className="w-3 h-3 text-gray-400" 
                tabIndex={0} 
                role="img"
                aria-label="Information about research gaps" 
              />
            </Tooltip>
          </div>
          <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400 ml-6" role="list">
            {researchGaps.map((gap, index) => {
              const itemKey = `gap-${index}`;
              return (
                <li key={itemKey} className="relative" role="listitem">
                  <div className="flex items-start">
                    <span className="mr-2" aria-hidden="true">•</span>
                    <div className="flex-1">
                      <span>{gap.statement}</span>
                      <SourceBadge 
                        sources={gap.sources} 
                        itemKey={itemKey}
                        isExpanded={expandedSources.has(itemKey)}
                        onToggleExpansion={toggleSourceExpansion}
                        onSourceClick={handleSourceClick}
                        getDocumentTitle={getDocumentTitle}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Methodology Matrix Section with Enhanced Source Links */}
      {methodologyMatrix.length > 0 && (
        <div className="mb-2" role="region" aria-labelledby="methodology-matrix-heading">
          <div className="flex items-center gap-2 mb-2">
            <Grid3x3 className="w-4 h-4 text-green-600" aria-hidden="true" />
            <h4 id="methodology-matrix-heading" className="font-medium text-gray-700 dark:text-gray-300">
              Methodology Matrix
            </h4>
            <Tooltip content="Comparison of research methods across documents">
              <Info 
                className="w-3 h-3 text-gray-400" 
                tabIndex={0} 
                role="img"
                aria-label="Information about methodology matrix" 
              />
            </Tooltip>
          </div>
          <div className="overflow-x-auto" role="table" aria-label="Methodology comparison table">
            <table className="min-w-full text-sm border border-gray-200 dark:border-gray-700 rounded">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-300 border-b border-r dark:border-gray-700">
                    Document
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-300 border-b border-r dark:border-gray-700">
                    Methodology
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-300 border-b border-r dark:border-gray-700">
                    Sample Size
                  </th>
                  <th scope="col" className="px-3 py-2 text-left font-medium text-gray-700 dark:text-gray-300 border-b dark:border-gray-700">
                    Key Variables
                  </th>
                </tr>
              </thead>
              <tbody>
                {methodologyMatrix.map((row, index) => {
                  const shortId = row.documentId.slice(0, 8);
                  return (
                    <tr 
                      key={`method-${row.documentId}`} 
                      className={index % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-900'}
                    >
                      <td className="px-3 py-2 border-r dark:border-gray-700">
                        <Tooltip content={`Document ID: ${row.documentId}`}>
                          <button
                            onClick={() => handleSourceClick(row.documentId)}
                            className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 truncate max-w-[150px] flex items-center gap-1 group focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 rounded px-1"
                            aria-label={`View document: ${row.documentTitle}. ID: ${shortId}`}
                          >
                            <span className="truncate">{row.documentTitle}</span>
                            <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                          </button>
                        </Tooltip>
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-400 border-r dark:border-gray-700">
                        {row.methodology}
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-400 border-r dark:border-gray-700">
                        {row.sampleSize}
                      </td>
                      <td className="px-3 py-2 text-gray-600 dark:text-gray-400">
                        {row.keyVariables}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Document Count Badge */}
      {metadata?.documentCount && (
        <div className="mt-3 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-500">
          <AlertCircle className="w-3 h-3" />
          <span>Based on {metadata.documentCount} documents</span>
          {metadata.generatedAt && (
            <span className="ml-auto">
              Generated: {new Date(metadata.generatedAt).toLocaleDateString()}
            </span>
          )}
        </div>
      )}

      {/* Related Literature Suggestions */}
      {showSuggestions && suggestions.length > 0 && (
        <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h4 className="font-medium text-blue-800 dark:text-blue-200">Related Literature Suggestions</h4>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => loadSuggestions(true)}
                className="p-1 hover:bg-blue-100 dark:hover:bg-blue-800 rounded"
                aria-label="Regenerate suggestions"
                title="Regenerate suggestions"
              >
                <RefreshCw className="w-3 h-3 text-blue-600 dark:text-blue-400" />
              </button>
              <button
                onClick={() => setShowSuggestions(false)}
                className="p-1 hover:bg-blue-100 dark:hover:bg-blue-800 rounded"
                aria-label="Close suggestions"
              >
                <X className="w-3 h-3 text-blue-600 dark:text-blue-400" />
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {suggestions.map((suggestion, index) => (
              <div key={`suggestion-${index}`} className="text-sm">
                <div className="font-medium text-blue-900 dark:text-blue-100">{suggestion.title}</div>
                <div className="text-xs text-blue-700 dark:text-blue-300 mt-1">{suggestion.rationale}</div>
                <div className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                  Search: <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded">{suggestion.searchQuery}</code>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Handles for connections */}
      <Handle
        type="target"
        position={Position.Top}
        className="w-3 h-3 bg-gray-400 border-2 border-white dark:border-gray-800"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="w-3 h-3 bg-gray-400 border-2 border-white dark:border-gray-800"
      />
    </div>
  );
};

ComparisonNode.displayName = 'ComparisonNode';

export default memo(ComparisonNode);