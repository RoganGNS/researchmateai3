// File: /components/pdf/PdfContextMenu.tsx
// ============================================================================
// PDF Context Menu for Citation Generation - Integrated with Existing System
// ============================================================================

import React, { useCallback, useMemo, useState } from 'react';
import { 
  Quote, 
  Copy, 
  Highlighter, 
  BookOpen, 
  FileText,
  Search,
  Share2,
  MessageSquare,
  Loader2
} from 'lucide-react';
import { ContextMenu } from '@/components/canvas/menus/ContextMenu';
import { useCitationStore } from '@/stores/citationStore';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { showToast } from '@/utils/toastManager';
import { apiClient } from '@/lib/apiClient';
import { logger } from '@/lib/utils/logger';
import type { Citation, CitationRequest } from '@/lib/types';
import type { ProcessedDocument } from '@/types/api/documents';

/**
 * Context data for PDF text selection
 */
export interface PdfSelectionContext {
  /** Selected text from PDF */
  selectedText: string;
  /** Page number where selection occurred */
  pageNumber: number;
  /** Selection position for menu placement */
  position: { x: number; y: number };
  /** Document data from existing system */
  document?: ProcessedDocument;
  /** Document ID from pdf_documents table */
  docId: string;
  /** Chunk ID if selection is from a specific chunk */
  chunkId?: string;
}

/**
 * Props for PDF Context Menu
 */
interface PdfContextMenuProps {
  /** Whether menu is open */
  isOpen: boolean;
  /** Menu anchor position */
  anchorPoint: { x: number; y: number } | null;
  /** Selection context data */
  contextData: PdfSelectionContext | null;
  /** Callback to close menu */
  onClose: () => void;
  /** Optional callback after citation generation */
  onCitationGenerated?: (citation: Citation) => void;
  /** Optional callback for highlighting text in PDF */
  onHighlight?: (text: string, pageNumber: number, chunkId?: string) => void;
  /** Optional callback for adding annotation */
  onAnnotate?: (text: string, pageNumber: number, chunkId?: string) => void;
}

/**
 * PDF Context Menu Component
 * Integrates with existing PdfViewer to provide citation generation
 */
export const PdfContextMenu: React.FC<PdfContextMenuProps> = ({
  isOpen,
  anchorPoint,
  contextData,
  onClose,
  onCitationGenerated,
  onHighlight,
  onAnnotate,
}) => {
  const { addCitation } = useCitationStore();
  const [isGenerating, setIsGenerating] = useState(false);

  /**
   * Generate citation from document metadata
   */
  const handleGenerateCitation = useCallback(async () => {
    if (!contextData?.document && !contextData?.docId) {
      showToast.error('Document information not available', {
        description: 'Unable to generate citation without document data.',
      });
      return;
    }

    setIsGenerating(true);
    
    try {
      // Use existing document data or fetch from API
      let documentData = contextData.document;
      
      if (!documentData && contextData.docId) {
        // Fetch document data using existing API
        const response = await apiClient.get<ProcessedDocument>(
          `/api/documents/${contextData.docId}`
        );
        documentData = response;
      }

      if (!documentData) {
        throw new Error('Unable to retrieve document data');
      }

      // Prepare citation request using ProcessedDocument fields
      const citationRequest: CitationRequest = {
        title: documentData.title || 'Untitled Document',
        authors: documentData.authors || [],
        year: documentData.year || undefined,
        journal: documentData.journal,
        doi: documentData.doi,
        url: documentData.pdf_url,
        publisher: undefined, // Add if available in your document data
        accessDate: new Date().toISOString().split('T')[0],
        // Add page reference if text is selected
        pages: contextData.selectedText ? `p. ${contextData.pageNumber}` : undefined,
      };

      // Call citation generation API
      const response = await apiClient.post<{
        formats: Citation['formats'];
      }>('/api/citations/generate', citationRequest);

      // Create citation object with selected text as note
      const newCitation: Omit<Citation, 'id'> = {
        sourceTitle: citationRequest.title,
        formats: response.formats,
        metadata: {
          authors: documentData.authors,
          year: documentData.year || undefined,
          journal: documentData.journal,
          doi: documentData.doi,
          url: documentData.pdf_url,
          generatedAt: new Date().toISOString(),
        },
        tags: ['pdf-citation', `page-${contextData.pageNumber}`],
        notes: contextData.selectedText ? 
          `Selected from page ${contextData.pageNumber}: "${contextData.selectedText.substring(0, 200)}${contextData.selectedText.length > 200 ? '...' : ''}"` : 
          undefined,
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
        description: 'The citation has been added to your Citation Manager.',
        action: {
          label: 'Open Manager',
          onClick: () => {
            // Dispatch event to open citation manager panel
            const event = new CustomEvent('toggle-citation-manager', { 
              detail: { open: true } 
            });
            window.dispatchEvent(event);
          },
        },
      });

      // Callback
      onCitationGenerated?.(fullCitation);
      
      logger.info('Citation generated from PDF', {
        citationId,
        docId: contextData.docId,
        pageNumber: contextData.pageNumber,
        hasSelectedText: !!contextData.selectedText,
      });

    } catch (error: any) {
      logger.error('Failed to generate citation', { 
        error,
        docId: contextData?.docId,
      });
      
      showToast.error('Failed to generate citation', {
        description: error.message || 'Please try again or check your connection.',
      });
    } finally {
      setIsGenerating(false);
      onClose();
    }
  }, [contextData, addCitation, onCitationGenerated, onClose]);

  /**
   * Generate quick in-text citation
   */
  const handleQuickCite = useCallback(async () => {
    if (!contextData) return;

    try {
      const document = contextData.document;
      
      // Extract author last name
      const firstAuthor = document?.authors?.[0] || 'Unknown';
      const lastName = firstAuthor.split(' ').pop() || firstAuthor;
      const year = document?.year || new Date().getFullYear();
      const pageNum = contextData.pageNumber;
      
      // Generate APA-style in-text citation
      const quickCitation = contextData.selectedText ?
        `"${contextData.selectedText}" (${lastName}, ${year}, p. ${pageNum})` :
        `(${lastName}, ${year}, p. ${pageNum})`;
      
      await copyToClipboard(quickCitation);
      
      showToast.success('Quick citation copied', {
        description: quickCitation.length > 50 ? 
          quickCitation.substring(0, 50) + '...' : 
          quickCitation,
      });

      logger.info('Quick citation generated', {
        citation: quickCitation,
        docId: contextData.docId,
        pageNumber: pageNum,
      });

    } catch (error) {
      logger.error('Failed to generate quick citation', { error });
      showToast.error('Failed to create quick citation');
    }
    
    onClose();
  }, [contextData, onClose]);

  /**
   * Copy selected text
   */
  const handleCopyText = useCallback(async () => {
    if (!contextData?.selectedText) return;

    const result = await copyToClipboard(contextData.selectedText);
    
    if (result.success) {
      showToast.success('Text copied to clipboard');
    } else {
      showToast.error('Failed to copy text', {
        description: result.error,
      });
    }
    
    onClose();
  }, [contextData, onClose]);

  /**
   * Copy text with citation
   */
  const handleCopyWithCitation = useCallback(async () => {
    if (!contextData?.selectedText) return;

    const document = contextData.document;
    const firstAuthor = document?.authors?.[0] || 'Unknown';
    const lastName = firstAuthor.split(' ').pop() || firstAuthor;
    const year = document?.year || new Date().getFullYear();
    const pageNum = contextData.pageNumber;
    
    const textWithCitation = `"${contextData.selectedText}" (${lastName}, ${year}, p. ${pageNum})`;
    
    const result = await copyToClipboard(textWithCitation);
    
    if (result.success) {
      showToast.success('Text with citation copied');
    } else {
      showToast.error('Failed to copy', {
        description: result.error,
      });
    }
    
    onClose();
  }, [contextData, onClose]);

  /**
   * Handle highlight action
   */
  const handleHighlight = useCallback(() => {
    if (contextData && onHighlight) {
      onHighlight(
        contextData.selectedText, 
        contextData.pageNumber,
        contextData.chunkId
      );
      showToast.success('Text highlighted');
    }
    onClose();
  }, [contextData, onHighlight, onClose]);

  /**
   * Handle annotate action
   */
  const handleAnnotate = useCallback(() => {
    if (contextData && onAnnotate) {
      onAnnotate(
        contextData.selectedText, 
        contextData.pageNumber,
        contextData.chunkId
      );
    }
    onClose();
  }, [contextData, onAnnotate, onClose]);

  /**
   * Search selected text in Google Scholar
   */
  const handleScholarSearch = useCallback(() => {
    if (!contextData?.selectedText) return;
    
    const query = encodeURIComponent(contextData.selectedText.substring(0, 200));
    window.open(`https://scholar.google.com/scholar?q=${query}`, '_blank');
    
    onClose();
  }, [contextData, onClose]);

  // Build menu items
  const menuItems = useMemo(() => {
    const items = [];

    // Primary citation actions
    items.push(
      {
        icon: isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Quote className="w-4 h-4" />,
        label: isGenerating ? 'Generating Citation...' : 'Generate Full Citation',
        onClick: handleGenerateCitation,
        disabled: isGenerating || !contextData,
        className: 'font-semibold text-blue-600 dark:text-blue-400',
      },
      {
        icon: <FileText className="w-4 h-4" />,
        label: 'Quick Cite (Author, Year, Page)',
        onClick: handleQuickCite,
        disabled: !contextData,
      }
    );

    items.push({ type: 'separator' });

    // Copy actions
    items.push(
      {
        icon: <Copy className="w-4 h-4" />,
        label: 'Copy Text',
        onClick: handleCopyText,
        shortcut: '⌘C',
        disabled: !contextData?.selectedText,
      },
      {
        icon: <Quote className="w-4 h-4" />,
        label: 'Copy with Citation',
        onClick: handleCopyWithCitation,
        disabled: !contextData?.selectedText,
      }
    );

    // Annotation actions if handlers provided
    if (onHighlight || onAnnotate) {
      items.push({ type: 'separator' });
      
      if (onHighlight) {
        items.push({
          icon: <Highlighter className="w-4 h-4" />,
          label: 'Highlight Text',
          onClick: handleHighlight,
          disabled: !contextData?.selectedText,
        });
      }
      
      if (onAnnotate) {
        items.push({
          icon: <MessageSquare className="w-4 h-4" />,
          label: 'Add Annotation',
          onClick: handleAnnotate,
          disabled: !contextData?.selectedText,
        });
      }
    }

    // External actions
    items.push({ type: 'separator' });
    items.push(
      {
        icon: <Search className="w-4 h-4" />,
        label: 'Search in Google Scholar',
        onClick: handleScholarSearch,
        disabled: !contextData?.selectedText,
      }
    );

    return items;
  }, [
    contextData,
    isGenerating,
    handleGenerateCitation,
    handleQuickCite,
    handleCopyText,
    handleCopyWithCitation,
    handleHighlight,
    handleAnnotate,
    handleScholarSearch,
    onHighlight,
    onAnnotate,
  ]);

  if (!contextData) return null;

  return (
    <ContextMenu
      isOpen={isOpen}
      anchorPoint={anchorPoint}
      onClose={onClose}
      className="w-72"
    >
      {menuItems.map((item, index) => {
        if (item.type === 'separator') {
          return <ContextMenu.Separator key={`sep-${index}`} />;
        }
        
        return (
          <ContextMenu.Item
            key={`item-${index}`}
            icon={item.icon}
            onClick={item.onClick}
            disabled={item.disabled}
            className={item.className}
            shortcut={item.shortcut}
          >
            {item.label}
          </ContextMenu.Item>
        );
      })}
      
      {/* Show context information */}
      {contextData.selectedText && (
        <>
          <ContextMenu.Separator />
          <div className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400">
            <div className="font-semibold mb-1">Selected Text:</div>
            <div className="italic line-clamp-3">
              "{contextData.selectedText}"
            </div>
            <div className="mt-1 flex justify-between">
              <span>Page {contextData.pageNumber}</span>
              {contextData.document && (
                <span className="truncate max-w-[120px]">
                  {contextData.document.title}
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </ContextMenu>
  );
};

export default PdfContextMenu;