// File: /components/canvas/menus/PdfNodeMenu.tsx
// ============================================================================
// PDF Node Menu with Citation Generation Support
// ============================================================================

import React, { useCallback } from 'react';
import { 
  FileText, 
  Sparkles, 
  Key, 
  Tags, 
  TrendingUp, 
  Brain, 
  Network,
  Quote,
  Copy,
  Download,
  ExternalLink,
  BookOpen
} from 'lucide-react';
import { ContextMenu } from '@/components/canvas/menus/ContextMenu';
import { useCitationStore } from '@/stores/citationStore';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { showToast } from '@/utils/toastManager';
import { logger } from '@/lib/utils/logger';
import { apiClient } from '@/lib/apiClient';
import type { PdfNodeData } from '@/types/canvas/menus';
import type { Citation } from '@/lib/types';

interface PdfNodeMenuProps {
  /** Callback to close the menu */
  onClose: () => void;
  /** PDF node data */
  data: PdfNodeData;
  /** Callback when extract summary is clicked */
  onExtractSummary: (data: PdfNodeData) => void;
  /** Callback when generate topic network is clicked */
  onExtractTopicNetwork?: (data: PdfNodeData) => void;
  /** NEW: Callback when citation is generated */
  onCitationGenerated?: (citation: Citation) => void;
  /** Future: Additional callbacks for other AI features */
  // onExtractKeywords?: (data: PdfNodeData) => void;
  // onExtractKeyInsights?: (data: PdfNodeData) => void;
  // onAnalyzeSentiment?: (data: PdfNodeData) => void;
}

/**
 * Enhanced Context menu for PDF nodes with Citation Generation
 * 
 * @example
 * ```tsx
 * <PdfNodeMenu
 *   data={pdfNodeData}
 *   onClose={contextMenu.closeContextMenu}
 *   onExtractSummary={handleExtractSummary}
 *   onExtractTopicNetwork={handleExtractTopicNetwork}
 *   onCitationGenerated={handleCitationGenerated}
 * />
 * ```
 * 
 * @extensibility To add new menu items:
 * 1. Add the callback prop to PdfNodeMenuProps
 * 2. Add the menu item with appropriate icon and shortcut
 * 3. Check for required data in analysis_result
 * 4. Implement the handler in parent component
 */
export const PdfNodeMenu: React.FC<PdfNodeMenuProps> = ({
  onClose,
  data,
  onExtractSummary,
  onExtractTopicNetwork,
  onCitationGenerated,
  // Future props
  // onExtractKeywords,
  // onExtractKeyInsights,
  // onAnalyzeSentiment,
}) => {
  // Citation store
  const { addCitation } = useCitationStore();
  
  // Check available features
  const hasSummary = Boolean(data.analysis_result?.summary);
  const hasKeywords = Boolean(data.analysis_result?.keywords?.length);
  const hasKeyInsights = Boolean(data.analysis_result?.key_insights?.length);
  const hasSentiment = Boolean(data.analysis_result?.sentiment);
  
  // Check if document has enough metadata for citation
  const canGenerateCitation = Boolean(data.title || data.pdf_url);

  /**
   * Generate citation for this PDF document
   */
  const handleGenerateCitation = useCallback(async () => {
    try {
      if (!data.title && !data.pdf_url) {
        showToast.warning('Insufficient document information', {
          description: 'Document needs at least a title or URL to generate citation.',
        });
        return;
      }

      // Show loading toast
      const loadingToastId = showToast.loading('Generating citation...');

      // Prepare citation request
      const citationRequest = {
        title: data.title || 'Untitled Document',
        authors: data.authors || [],
        year: data.year,
        journal: data.journal,
        doi: data.doi,
        url: data.pdf_url,
        publisher: undefined,
        accessDate: new Date().toISOString().split('T')[0],
      };

      // Call API to generate citation formats
      const response = await apiClient.post<{
        formats: Citation['formats'];
        metadata: any;
      }>('/api/citations/generate', citationRequest);

      // Create citation object
      const newCitation: Omit<Citation, 'id'> = {
        sourceTitle: citationRequest.title,
        formats: response.formats,
        metadata: {
          authors: data.authors,
          year: data.year || undefined,
          journal: data.journal,
          doi: data.doi,
          url: data.pdf_url,
          generatedAt: new Date().toISOString(),
        },
        tags: ['pdf-node', `node-${data.id}`],
        notes: data.abstract ? `Abstract: ${data.abstract.substring(0, 200)}...` : undefined,
      };

      // Add to citation store
      const citationId = addCitation(newCitation);
      
      // Create full citation with ID
      const fullCitation: Citation = {
        ...newCitation,
        id: citationId,
        createdAt: new Date().toISOString(),
      };

      // Dismiss loading toast
      showToast.dismiss(loadingToastId);

      // Show success with action
      showToast.success('Citation generated successfully', {
        description: 'Citation has been added to your manager',
        action: {
          label: 'Open Manager',
          onClick: () => {
            const event = new CustomEvent('open-citation-manager');
            window.dispatchEvent(event);
          },
        },
      });

      // Log success
      logger.info('Citation generated from PDF node', {
        citationId,
        nodeId: data.id,
        title: data.title,
      });

      // Call callback if provided
      onCitationGenerated?.(fullCitation);
      
    } catch (error: any) {
      logger.error('Failed to generate citation from PDF node', { 
        error,
        nodeId: data.id,
      });
      
      showToast.error('Failed to generate citation', {
        description: error.message || 'Please try again or check your connection.',
      });
    } finally {
      onClose();
    }
  }, [data, addCitation, onCitationGenerated, onClose]);

  /**
   * Copy document title
   */
  const handleCopyTitle = useCallback(async () => {
    const title = data.title || 'Untitled Document';
    const result = await copyToClipboard(title);
    
    if (result.success) {
      showToast.success('Title copied to clipboard');
    } else {
      showToast.error('Failed to copy title');
    }
    onClose();
  }, [data, onClose]);

  /**
   * Copy quick citation (Author, Year)
   */
  const handleQuickCite = useCallback(async () => {
    const firstAuthor = data.authors?.[0] || 'Unknown';
    const lastName = firstAuthor.split(' ').pop() || firstAuthor;
    const year = data.year || new Date().getFullYear();
    
    const quickCitation = `(${lastName}, ${year})`;
    
    const result = await copyToClipboard(quickCitation);
    
    if (result.success) {
      showToast.success('Quick citation copied', {
        description: quickCitation,
      });
    } else {
      showToast.error('Failed to copy citation');
    }
    onClose();
  }, [data, onClose]);

  /**
   * Download PDF
   */
  const handleDownloadPdf = useCallback(async () => {
    if (!data.pdf_url) {
      showToast.error('PDF URL not available');
      return;
    }

    try {
      const response = await fetch(data.pdf_url);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.title || 'document.pdf';
      a.click();
      URL.revokeObjectURL(url);
      
      showToast.success('PDF download started');
    } catch (error) {
      logger.error('Failed to download PDF', { error, nodeId: data.id });
      showToast.error('Failed to download PDF');
    }
    onClose();
  }, [data, onClose]);

  /**
   * Open PDF in new tab
   */
  const handleOpenExternal = useCallback(() => {
    if (data.pdf_url) {
      window.open(data.pdf_url, '_blank', 'noopener,noreferrer');
      showToast.success('PDF opened in new tab');
    } else {
      showToast.error('PDF URL not available');
    }
    onClose();
  }, [data, onClose]);

  /**
   * Extract summary handler
   */
  const handleExtractSummary = () => {
    if (!hasSummary) {
      // When notification system is ready:
      // showNotification({ 
      //   type: 'warning', 
      //   message: 'No summary available for this document. Please analyze it first.' 
      // });
      console.warn('No summary available for document:', data.id);
      alert('No summary available for this document. Please analyze it first.');
      return;
    }
    
    onExtractSummary(data);
    onClose();
  };

  /**
   * Extract topic network handler
   */
  const handleExtractTopicNetwork = () => {
    if (!hasSummary) {
      console.warn('No summary available for topic extraction:', data.id);
      alert('No summary available for this document. Please analyze it first.');
      return;
    }
    
    if (onExtractTopicNetwork) {
      onExtractTopicNetwork(data);
      onClose();
    }
  };

  return (
    <>
      {/* Citation Features - NEW SECTION */}
      <ContextMenu.Item
        icon={<Quote className="w-4 h-4 text-purple-600" />}
        onClick={handleGenerateCitation}
        disabled={!canGenerateCitation}
        shortcut="⌘G"
      >
        Generate Full Citation
      </ContextMenu.Item>
      
      <ContextMenu.Item
        icon={<Copy className="w-4 h-4" />}
        onClick={handleQuickCite}
        disabled={!data.authors?.length && !data.year}
      >
        Copy Quick Cite (Author, Year)
      </ContextMenu.Item>
      
      <ContextMenu.Item
        icon={<FileText className="w-4 h-4" />}
        onClick={handleCopyTitle}
      >
        Copy Title
      </ContextMenu.Item>
      
      <ContextMenu.Separator />
      
      {/* AI Features */}
      <ContextMenu.Item
        icon={<Sparkles className="w-4 h-4" />}
        onClick={handleExtractSummary}
        disabled={!hasSummary}
        shortcut="⌘S"
      >
        Extract Summary
      </ContextMenu.Item>
      
      {onExtractTopicNetwork && (
        <ContextMenu.Item
          icon={<Network className="w-4 h-4" />}
          onClick={handleExtractTopicNetwork}
          disabled={!hasSummary}
        >
          Generate Topic Network
        </ContextMenu.Item>
      )}
      
      {/* Separator if there are more items */}
      {(onExtractTopicNetwork || data.pdf_url) && <ContextMenu.Separator />}
      
      {/* File Operations */}
      {data.pdf_url && (
        <>
          <ContextMenu.Item
            icon={<Download className="w-4 h-4" />}
            onClick={handleDownloadPdf}
          >
            Download PDF
          </ContextMenu.Item>
          
          <ContextMenu.Item
            icon={<ExternalLink className="w-4 h-4" />}
            onClick={handleOpenExternal}
          >
            Open in New Tab
          </ContextMenu.Item>
          
          <ContextMenu.Item
            icon={<BookOpen className="w-4 h-4" />}
            onClick={() => {
              // Open in PDF viewer with citation support
              if (data.pdf_url) {
                const event = new CustomEvent('open-pdf-viewer', {
                  detail: { documentId: data.id, url: data.pdf_url }
                });
                window.dispatchEvent(event);
              }
              onClose();
            }}
          >
            Open in Viewer
          </ContextMenu.Item>
        </>
      )}
      
      {/* Future AI Features - Uncomment as implemented */}
      {/* <ContextMenu.Separator />
      
      <ContextMenu.Item
        icon={<Tags className="w-4 h-4" />}
        onClick={() => {
          if (onExtractKeywords) {
            onExtractKeywords(data);
            onClose();
          }
        }}
        disabled={!hasKeywords || !onExtractKeywords}
        shortcut="⌘K"
      >
        Extract Keywords
      </ContextMenu.Item>
      
      <ContextMenu.Item
        icon={<Key className="w-4 h-4" />}
        onClick={() => {
          if (onExtractKeyInsights) {
            onExtractKeyInsights(data);
            onClose();
          }
        }}
        disabled={!hasKeyInsights || !onExtractKeyInsights}
      >
        Extract Key Insights
      </ContextMenu.Item>
      
      <ContextMenu.Separator />
      
      <ContextMenu.Item
        icon={<TrendingUp className="w-4 h-4" />}
        onClick={() => {
          if (onAnalyzeSentiment) {
            onAnalyzeSentiment(data);
            onClose();
          }
        }}
        disabled={!hasSentiment || !onAnalyzeSentiment}
      >
        Show Sentiment Analysis
      </ContextMenu.Item>
      
      <ContextMenu.Item
        icon={<Brain className="w-4 h-4" />}
        onClick={() => {
          // Trigger full AI analysis
        }}
      >
        Analyze with AI
      </ContextMenu.Item> */}
    </>
  );
};

export default PdfNodeMenu;