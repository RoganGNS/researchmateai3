//File: /components/analysis/AnalysisResultViewer.tsx
// ============================================================================
// Analysis Result Viewer - Enterprise-Grade Document Analysis Display
// ============================================================================

import React, { useState, useCallback } from 'react';
import { 
  FileText, FileSearch, ExternalLink, Quote, Copy, 
  Download, BookOpen, ChevronDown, ChevronUp, Tag,
  Calendar, User, Link as LinkIcon, Hash, Loader2
} from 'lucide-react';
import { ProcessedDocument, SourceSnippet, extractAnalysisData } from '@/types/api/documents';
import { useCitationStore } from '@/stores/citationStore';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { showToast } from '@/utils/toastManager';
import { logger } from '@/lib/utils/logger';
import { apiClient } from '@/lib/apiClient';
import type { Citation } from '@/lib/types';

interface AnalysisResultViewerProps {
  document: ProcessedDocument;
  onClose?: () => void;
  showPdfViewer?: boolean;
  onCitationGenerated?: (citation: Citation) => void;
}

/**
 * Enterprise-grade component for displaying comprehensive document analysis
 * Maintains the "Absolute Traceability" principle with source snippets
 */
const AnalysisResultViewer: React.FC<AnalysisResultViewerProps> = ({
  document: documentProp,  // Renamed to avoid conflict with global document
  onClose,
  showPdfViewer = true,
  onCitationGenerated
}) => {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    question: true,
    methods: true,
    findings: true,
    keywords: true,
    sources: true
  });
  const [generatingCitation, setGeneratingCitation] = useState(false);
  const { addCitation } = useCitationStore();

  // Toggle section expansion
  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  // Extract analysis data using the helper function
  const analysisData = extractAnalysisData(documentProp);

  /**
   * Generate citation for this document
   * Enterprise-grade with complete error handling and validation
   */
  const handleGenerateCitation = useCallback(async () => {
    try {
      setGeneratingCitation(true);
      
      // Validate document has minimum required data
      if (!documentProp.title && !documentProp.pdf_url) {
        showToast.warning('Insufficient document information', {
          description: 'Document needs at least a title or URL to generate citation.',
        });
        return;
      }
      
      // Prepare citation request with all available data
      const citationRequest = {
        title: documentProp.title || 'Untitled Document',
        authors: documentProp.authors || [],
        year: documentProp.year,
        journal: documentProp.journal || undefined,
        doi: documentProp.doi || undefined,
        url: documentProp.pdf_url || undefined,
        publisher: documentProp.publisher || undefined,
        pages: documentProp.pages || undefined,
        volume: documentProp.volume || undefined,
        issue: documentProp.issue || undefined,
        accessDate: new Date().toISOString().split('T')[0],
      };

      // Call API to generate citation formats
      const response = await apiClient.post<{
        formats: Citation['formats'];
        metadata: any;
      }>('/api/citations/generate', citationRequest);

      // Create citation object with complete metadata
      const newCitation: Omit<Citation, 'id' | 'createdAt'> = {
        sourceTitle: citationRequest.title,
        formats: response.formats,
        metadata: {
          documentId: documentProp.id,  // Fixed: using documentProp.id
          authors: documentProp.authors,
          year: documentProp.year !== null ? documentProp.year : undefined,
          journal: documentProp.journal,
          doi: documentProp.doi,
          url: documentProp.pdf_url,
          publisher: documentProp.publisher,
          pages: documentProp.pages,
          volume: documentProp.volume,
          issue: documentProp.issue,
          generatedAt: new Date().toISOString(),
          analysisAvailable: Boolean(documentProp.analysis_result),
        },
        tags: ['analysis-viewer', `doc-${documentProp.id}`, documentProp.status],
        notes: documentProp.abstract ? `Abstract: ${documentProp.abstract.substring(0, 200)}...` : undefined,
      };

      // Add to citation store
      const citationId = addCitation(newCitation);
      
      // Create full citation with ID
      const fullCitation: Citation = {
        ...newCitation,
        id: citationId,
        createdAt: new Date().toISOString(),
      };

      showToast.success('Citation generated successfully', {
        description: 'Added to your Citation Manager',
        action: {
          label: 'View',
          onClick: () => {
            const event = new CustomEvent('open-citation-manager');
            window.dispatchEvent(event);
          },
        },
      });

      // Call callback if provided
      onCitationGenerated?.(fullCitation);
      
      logger.info('Citation generated from analysis viewer', {
        citationId,
        documentId: documentProp.id,
        hasAnalysis: Boolean(documentProp.analysis_result),
      });
      
    } catch (error: any) {
      logger.error('Failed to generate citation', { 
        error, 
        documentId: documentProp.id,
        errorMessage: error.message,
        errorStatus: error.status,
      });
      
      // Provide user-friendly error messages
      if (error.status === 429) {
        showToast.error('Rate limit exceeded', {
          description: 'Please wait a moment before generating another citation.',
        });
      } else if (error.status === 503) {
        showToast.error('Service temporarily unavailable', {
          description: 'Please try again in a few moments.',
        });
      } else {
        showToast.error('Failed to generate citation', {
          description: error.message || 'An unexpected error occurred. Please try again.',
          action: {
            label: 'Retry',
            onClick: () => handleGenerateCitation(),
          },
        });
      }
    } finally {
      setGeneratingCitation(false);
    }
  }, [documentProp, addCitation, onCitationGenerated]);

  /**
   * Copy document title with validation
   */
  const handleCopyTitle = useCallback(async () => {
    const title = documentProp.title || 'Untitled Document';
    const result = await copyToClipboard(title);
    
    if (result.success) {
      showToast.success('Title copied to clipboard');
    } else {
      showToast.error('Failed to copy title', {
        description: result.error || 'Please try selecting and copying manually.',
      });
    }
  }, [documentProp.title]);

  /**
   * Download PDF with proper error handling
   */
  const handleDownloadPdf = useCallback(async () => {
    if (!documentProp.pdf_url) {
      showToast.error('PDF URL not available', {
        description: 'This document does not have an associated PDF file.',
      });
      return;
    }

    try {
      showToast.loading('Starting PDF download...');
      
      const response = await fetch(documentProp.pdf_url);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      
      // Fixed: Using proper variable names to avoid conflict with global document
      const downloadLink = window.document.createElement('a');
      downloadLink.href = url;
      downloadLink.download = `${documentProp.title || 'document'}.pdf`;
      window.document.body.appendChild(downloadLink);
      downloadLink.click();
      window.document.body.removeChild(downloadLink);
      URL.revokeObjectURL(url);
      
      showToast.success('PDF download started', {
        description: 'Check your downloads folder.',
      });
      
      logger.info('PDF downloaded successfully', {
        documentId: documentProp.id,
        title: documentProp.title,
      });
      
    } catch (error: any) {
      logger.error('Failed to download PDF', { 
        error, 
        documentId: documentProp.id,
        url: documentProp.pdf_url,
      });
      
      showToast.error('Failed to download PDF', {
        description: 'Please try opening the PDF in a new tab instead.',
        action: {
          label: 'Open in Tab',
          onClick: handleOpenExternal,
        },
      });
    }
  }, [documentProp]);

  /**
   * Open PDF in new tab with validation
   */
  const handleOpenExternal = useCallback(() => {
    if (documentProp.pdf_url) {
      window.open(documentProp.pdf_url, '_blank', 'noopener,noreferrer');
      showToast.success('PDF opened in new tab');
      
      logger.info('PDF opened externally', {
        documentId: documentProp.id,
        url: documentProp.pdf_url,
      });
    } else {
      showToast.error('PDF URL not available', {
        description: 'This document does not have an associated PDF file.',
      });
    }
  }, [documentProp.pdf_url, documentProp.id]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
      {/* Left Column - AI Analysis */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 overflow-y-auto">
        {/* Header with Actions */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900 flex items-center">
            <FileSearch className="h-5 w-5 mr-2 text-indigo-600" />
            AI Analysis Summary
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handleGenerateCitation}
              disabled={generatingCitation}
              className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 
                       text-white rounded-lg text-sm font-medium transition-colors 
                       disabled:cursor-not-allowed flex items-center gap-1"
              title="Generate Citation"
              aria-label="Generate Citation"
            >
              {generatingCitation ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Quote className="h-4 w-4" />
                  <span>Cite</span>
                </>
              )}
            </button>
            <button
              onClick={handleCopyTitle}
              className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 
                       rounded-lg transition-colors"
              title="Copy Title"
              aria-label="Copy Title"
            >
              <Copy className="h-4 w-4" />
            </button>
            {documentProp.pdf_url && (
              <>
                <button
                  onClick={handleDownloadPdf}
                  className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 
                           rounded-lg transition-colors"
                  title="Download PDF"
                  aria-label="Download PDF"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  onClick={handleOpenExternal}
                  className="p-1.5 text-gray-600 hover:text-gray-900 hover:bg-gray-100 
                           rounded-lg transition-colors"
                  title="Open in New Tab"
                  aria-label="Open in New Tab"
                >
                  <ExternalLink className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Document Metadata */}
        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Document Information</h3>
          <div className="space-y-1 text-sm">
            {documentProp.authors && documentProp.authors.length > 0 && (
              <div className="flex items-center text-gray-600">
                <User className="h-3 w-3 mr-2 flex-shrink-0" />
                <span className="truncate" title={documentProp.authors.join(', ')}>
                  {documentProp.authors.join(', ')}
                </span>
              </div>
            )}
            {documentProp.year && (
              <div className="flex items-center text-gray-600">
                <Calendar className="h-3 w-3 mr-2 flex-shrink-0" />
                {documentProp.year}
              </div>
            )}
            {documentProp.journal && (
              <div className="flex items-center text-gray-600">
                <BookOpen className="h-3 w-3 mr-2 flex-shrink-0" />
                <span className="truncate" title={documentProp.journal}>
                  {documentProp.journal}
                </span>
              </div>
            )}
            {documentProp.doi && (
              <div className="flex items-center text-gray-600">
                <LinkIcon className="h-3 w-3 mr-2 flex-shrink-0" />
                <span className="truncate" title={`DOI: ${documentProp.doi}`}>
                  DOI: {documentProp.doi}
                </span>
              </div>
            )}
            {documentProp.publisher && (
              <div className="flex items-center text-gray-600">
                <Hash className="h-3 w-3 mr-2 flex-shrink-0" />
                <span className="truncate" title={documentProp.publisher}>
                  {documentProp.publisher}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Research Question */}
          <div>
            <button
              onClick={() => toggleSection('question')}
              className="w-full flex items-center justify-between text-lg font-semibold 
                       text-gray-800 mb-2 hover:text-indigo-600 transition-colors"
              aria-expanded={expandedSections.question}
              aria-controls="research-question-section"
            >
              Research Question
              {expandedSections.question ? 
                <ChevronUp className="h-4 w-4" /> : 
                <ChevronDown className="h-4 w-4" />
              }
            </button>
            {expandedSections.question && (
              <div id="research-question-section">
                <p className="text-gray-600 leading-relaxed pl-4 border-l-2 border-indigo-200">
                  {analysisData.research_question}
                </p>
              </div>
            )}
          </div>

          {/* Methods */}
          <div>
            <button
              onClick={() => toggleSection('methods')}
              className="w-full flex items-center justify-between text-lg font-semibold 
                       text-gray-800 mb-2 hover:text-indigo-600 transition-colors"
              aria-expanded={expandedSections.methods}
              aria-controls="methods-section"
            >
              Methods
              {expandedSections.methods ? 
                <ChevronUp className="h-4 w-4" /> : 
                <ChevronDown className="h-4 w-4" />
              }
            </button>
            {expandedSections.methods && (
              <div id="methods-section">
                <p className="text-gray-600 leading-relaxed pl-4 border-l-2 border-indigo-200">
                  {analysisData.methods}
                </p>
              </div>
            )}
          </div>

          {/* Findings */}
          <div>
            <button
              onClick={() => toggleSection('findings')}
              className="w-full flex items-center justify-between text-lg font-semibold 
                       text-gray-800 mb-2 hover:text-indigo-600 transition-colors"
              aria-expanded={expandedSections.findings}
              aria-controls="findings-section"
            >
              Findings
              {expandedSections.findings ? 
                <ChevronUp className="h-4 w-4" /> : 
                <ChevronDown className="h-4 w-4" />
              }
            </button>
            {expandedSections.findings && (
              <div id="findings-section">
                <p className="text-gray-600 leading-relaxed pl-4 border-l-2 border-indigo-200 whitespace-pre-line">
                  {analysisData.findings}
                </p>
              </div>
            )}
          </div>

          {/* Keywords */}
          {analysisData.keywords.length > 0 && (
            <div>
              <button
                onClick={() => toggleSection('keywords')}
                className="w-full flex items-center justify-between text-lg font-semibold 
                         text-gray-800 mb-3 hover:text-indigo-600 transition-colors"
                aria-expanded={expandedSections.keywords}
                aria-controls="keywords-section"
              >
                Keywords ({analysisData.keywords.length})
                {expandedSections.keywords ? 
                  <ChevronUp className="h-4 w-4" /> : 
                  <ChevronDown className="h-4 w-4" />
                }
              </button>
              {expandedSections.keywords && (
                <div id="keywords-section" className="flex flex-wrap gap-2">
                  {analysisData.keywords.map((keyword: string, index: number) => (
                    <span
                      key={`keyword-${index}`}
                      className="inline-flex items-center gap-1 rounded-full bg-indigo-100 
                               text-indigo-800 px-3 py-1 text-sm font-medium 
                               hover:bg-indigo-200 transition-colors cursor-default"
                      title={keyword}
                    >
                      <Tag className="h-3 w-3" />
                      {keyword}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Source Snippets - CRITICAL for Absolute Traceability */}
          {analysisData.sources.length > 0 && (
            <div>
              <button
                onClick={() => toggleSection('sources')}
                className="w-full flex items-center justify-between text-lg font-semibold 
                         text-gray-800 mb-3 hover:text-indigo-600 transition-colors"
                aria-expanded={expandedSections.sources}
                aria-controls="sources-section"
              >
                Source References ({analysisData.sources.length})
                {expandedSections.sources ? 
                  <ChevronUp className="h-4 w-4" /> : 
                  <ChevronDown className="h-4 w-4" />
                }
              </button>
              {expandedSections.sources && (
                <div id="sources-section" className="space-y-3 max-h-96 overflow-y-auto">
                  {analysisData.sources.map((source: SourceSnippet, index: number) => (
                    <div
                      key={`source-${index}`}
                      className="p-3 bg-gray-50 rounded-lg border border-gray-200 
                               hover:shadow-md transition-all duration-200 
                               hover:border-indigo-300"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-indigo-600 font-bold text-sm">
                          Page {source.page}
                        </span>
                        {source.confidence !== undefined && (
                          <span 
                            className={`text-xs px-2 py-1 rounded-full ${
                              source.confidence >= 0.8 
                                ? 'bg-green-100 text-green-700' 
                                : source.confidence >= 0.5 
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            Confidence: {(source.confidence * 100).toFixed(0)}%
                          </span>
                        )}
                      </div>
                      <p className="text-gray-700 text-sm leading-relaxed">
                        {source.snippet}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Column - PDF Viewer */}
      {showPdfViewer && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
            <FileText className="h-5 w-5 mr-2 text-gray-600" />
            Document Preview
          </h2>

          {documentProp.pdf_url ? (
            <div className="h-[calc(100%-3rem)] bg-gray-100 rounded-lg">
              {/* PDF Viewer Integration Point */}
              {/* This is where you would integrate your actual PDF viewer component */}
              {/* For production, replace this with your PDF viewer implementation */}
              <div className="h-full flex flex-col items-center justify-center p-8">
                <FileText className="h-24 w-24 text-gray-400 mb-4" />
                <p className="text-gray-600 text-center mb-6">
                  PDF Viewer Integration Point
                </p>
                <button
                  onClick={handleOpenExternal}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-lg 
                           hover:bg-indigo-700 transition-colors duration-200 
                           flex items-center shadow-sm hover:shadow-md"
                >
                  Open PDF in New Tab
                  <ExternalLink className="h-4 w-4 ml-2" />
                </button>
                <div className="mt-4 text-xs text-gray-500 text-center">
                  <p>Document ID: {documentProp.id.substring(0, 8)}</p>
                  {documentProp.page_count && (
                    <p>Pages: {documentProp.page_count}</p>
                  )}
                  {documentProp.file_size && (
                    <p>Size: {(documentProp.file_size / 1024 / 1024).toFixed(2)} MB</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-[calc(100%-3rem)] bg-gray-100 rounded-lg flex items-center justify-center">
              <div className="text-center">
                <FileText className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600">PDF not available</p>
                {documentProp.status === 'processing' && (
                  <p className="text-sm text-gray-500 mt-2">
                    Document is still being processed
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AnalysisResultViewer;