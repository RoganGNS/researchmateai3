// File: /components/pdf/PdfViewer.tsx
// ============================================================================
// Enhanced PDF Viewer with Citation Generation Support - Enterprise Edition
// ============================================================================

import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  MutableRefObject,
} from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import supabase from '@/lib/supabase/client';
import { PdfContextMenu } from '@/components/pdf/PdfContextMenu';
import { useContextMenu } from '@/hooks/useContextMenu';
import { useCitationStore } from '@/stores/citationStore';
import { showToast } from '@/utils/toastManager';
import { logger } from '@/lib/utils/logger';
import type { PdfSelectionContext } from '@/components/pdf/PdfContextMenu';
import type { ProcessedDocument } from '@/types/api/documents';
import type { Citation } from '@/lib/types';
import { z } from 'zod';

import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

// Configure PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.js`;

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

// Validation schemas for database types
const PdfChunkRowSchema = z.object({
  id: z.string(),
  doc_id: z.string(),
  page: z.number().nullable(),
  text: z.string().nullable(),
  summary: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

const PdfDocumentRowSchema = z.object({
  id: z.string(),
  filename: z.string(),
  user_id: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  // Citation metadata fields
  title: z.string().optional(),
  authors: z.array(z.string()).optional(),
  year: z.number().optional(),
  journal: z.string().optional(),
  doi: z.string().optional(),
  abstract: z.string().optional(),
  url: z.string().url().optional(),
  publisher: z.string().optional(),
});

// Type definitions based on schemas
type PdfChunkRow = z.infer<typeof PdfChunkRowSchema>;
type PdfDocumentRow = z.infer<typeof PdfDocumentRowSchema>;

// Filtered type where page is definitely not null
type PdfChunk = Omit<PdfChunkRow, 'page'> & { page: number };

interface PdfViewerProps {
  docId: string;
  initialChunkId?: string;
  // Optional: Pass document data if already available
  documentData?: ProcessedDocument;
  // Optional: Callback when citation is generated
  onCitationGenerated?: (citation: Citation) => void;
}

/* -------------------------------------------------------------------------- */
/*                              Helper Functions                              */
/* -------------------------------------------------------------------------- */

/** Type for page refs mapping */
type PageRefMap = MutableRefObject<Record<number, HTMLDivElement | undefined>>;

/**
 * Validate and sanitize PdfDocumentRow data
 */
function validatePdfDocument(data: unknown): PdfDocumentRow | null {
  try {
    return PdfDocumentRowSchema.parse(data);
  } catch (error) {
    logger.error('Invalid PDF document data', { error });
    return null;
  }
}

/**
 * Validate and sanitize PdfChunkRow data
 */
function validatePdfChunk(data: unknown): PdfChunkRow | null {
  try {
    return PdfChunkRowSchema.parse(data);
  } catch (error) {
    logger.error('Invalid PDF chunk data', { error });
    return null;
  }
}

/**
 * Sanitize text content to prevent XSS
 */
function sanitizeText(text: string | null | undefined): string {
  if (!text) return '';
  // Remove any potential script tags or dangerous content
  return text
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
}

/* -------------------------------------------------------------------------- */
/*                                Component                                   */
/* -------------------------------------------------------------------------- */

const PdfViewer: React.FC<PdfViewerProps> = ({ 
  docId, 
  initialChunkId,
  documentData: initialDocumentData,
  onCitationGenerated 
}) => {
  /* ------------------------------ Local State ----------------------------- */

  const [chunks, setChunks] = useState<PdfChunk[]>([]);
  const [numPages, setNumPages] = useState<number>(0);
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pageFullText, setPageFullText] = useState<Record<number, string>>({});
  const [highlightChunkId, setHighlightChunkId] = useState<string | null>(
    initialChunkId ?? null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  
  // New states for citation features
  const [documentMetadata, setDocumentMetadata] = useState<ProcessedDocument | null>(
    initialDocumentData || null
  );
  const [selectedText, setSelectedText] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [highlightedTexts, setHighlightedTexts] = useState<Map<string, Set<string>>>(
    new Map()
  );

  /* ------------------------------ Refs ------------------------------------ */

  const pageRefs: PageRefMap = useRef({});
  const documentRef = useRef<HTMLDivElement>(null);

  /* ------------------------------ Hooks ----------------------------------- */
  
  // Citation context menu
  const citationContextMenu = useContextMenu<PdfSelectionContext>();
  const { addCitation } = useCitationStore();

  /* ---------------------------- Supabase Calls ---------------------------- */

  const fetchChunks = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('pdf_chunks')
        .select('*')
        .eq('doc_id', docId)
        .order('page', { ascending: true });

      if (error) {
        logger.error('[PdfViewer] fetchChunks error:', { error });
        setError('Failed to load document chunks');
        return;
      }

      // Validate and sanitize each chunk
      const validatedChunks: PdfChunk[] = [];
      
      if (Array.isArray(data)) {
        for (const chunk of data) {
          const validatedChunk = validatePdfChunk(chunk);
          if (validatedChunk && validatedChunk.page !== null) {
            validatedChunks.push({
              ...validatedChunk,
              page: validatedChunk.page,
              text: sanitizeText(validatedChunk.text),
              summary: sanitizeText(validatedChunk.summary),
            });
          }
        }
      }
      
      setChunks(validatedChunks);
      logger.info('Chunks loaded successfully', { count: validatedChunks.length });
    } catch (err) {
      logger.error('[PdfViewer] fetchChunks error:', { error: err });
      setError('Failed to load document chunks');
    }
  }, [docId]);

  // Fetch document metadata for citations
  const fetchDocumentMetadata = useCallback(async () => {
    if (documentMetadata) return; // Skip if already provided

    try {
      const { data: doc, error } = await supabase
        .from('pdf_documents')
        .select('*')
        .eq('id', docId)
        .single();

      if (error) {
        logger.error('Failed to fetch document metadata', { error, docId });
        return;
      }

      // Validate the document data
      const validatedDocument = validatePdfDocument(doc);
      
      if (!validatedDocument) {
        logger.error('Invalid document data received', { docId });
        setError('Invalid document data');
        return;
      }
      
      // Convert to ProcessedDocument format for citation
      const processedDoc: ProcessedDocument = {
        id: validatedDocument.id,
        title: sanitizeText(validatedDocument.title) || sanitizeText(validatedDocument.filename) || 'Untitled Document',
        authors: validatedDocument.authors?.map(author => sanitizeText(author)) || [],
        year: validatedDocument.year || null,
        abstract: sanitizeText(validatedDocument.abstract) || '',
        keywords: [],
        pdf_url: '', // Will be set when URL is generated
        status: 'processed',
        created_at: validatedDocument.created_at,
        updated_at: validatedDocument.updated_at,
        journal: sanitizeText(validatedDocument.journal),
        doi: sanitizeText(validatedDocument.doi),
        // Add any other metadata fields
      };
      
      setDocumentMetadata(processedDoc);
      logger.info('Document metadata loaded', { docId, title: processedDoc.title });
    } catch (error) {
      logger.error('Failed to fetch document metadata', { error, docId });
      setError('Failed to load document metadata');
    }
  }, [docId, documentMetadata]);

  const fetchPdfUrl = useCallback(async () => {
    try {
      const { data: doc, error } = await supabase
        .from('pdf_documents')
        .select('filename')
        .eq('id', docId)
        .single();

      if (error) {
        logger.error('[PdfViewer] fetchPdfUrl error:', { error });
        setError('Failed to load PDF document');
        return;
      }

      // Validate the document data
      const validatedDocument = validatePdfDocument(doc);

      if (!validatedDocument?.filename) {
        logger.warn('[PdfViewer] Document has no filename', { docId });
        setError('Document not found');
        return;
      }

      // Sanitize filename to prevent path traversal
      const sanitizedFilename = validatedDocument.filename.replace(/[^a-zA-Z0-9._-]/g, '');
      
      // Use the correct storage bucket name from the original implementation
      const { data: signedUrlData, error: urlError } = await supabase.storage
        .from('pdf-uploads')
        .createSignedUrl(`${docId}/${sanitizedFilename}`, 60 * 60); // 1 hour

      if (urlError || !signedUrlData) {
        logger.error('[PdfViewer] fetchPdfUrl signedUrl error:', { error: urlError });
        setError('Failed to generate PDF URL');
        return;
      }

      // Validate URL format
      try {
        new URL(signedUrlData.signedUrl);
        setPdfUrl(signedUrlData.signedUrl);
        
        // Update document metadata with URL if available
        if (documentMetadata) {
          setDocumentMetadata({ ...documentMetadata, pdf_url: signedUrlData.signedUrl });
        }
        
        logger.info('PDF URL generated successfully', { docId });
      } catch (urlValidationError) {
        logger.error('Invalid PDF URL generated', { error: urlValidationError });
        setError('Invalid PDF URL');
      }
    } catch (error) {
      logger.error('[PdfViewer] fetchPdfUrl error:', { error });
      setError('Failed to load PDF document');
    } finally {
      setLoading(false);
    }
  }, [docId, documentMetadata]);

  /* --------------------------- Text Selection ----------------------------- */
  
  const handleTextSelection = useCallback(() => {
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      const text = selection.toString().trim();
      if (text && text.length > 0 && text.length < 10000) { // Limit selection size
        setSelectedText(sanitizeText(text));
        logger.debug('Text selected in PDF', { 
          textLength: text.length,
          docId,
          page: currentPage
        });
      }
    }
  }, [docId, currentPage]);

  const handlePdfContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    
    if (!text || text.length === 0 || text.length > 10000) {
      logger.debug('No valid text selected for context menu');
      return;
    }

    // Find which page the selection is on
    let pageNumber = currentPage;
    const target = event.target as HTMLElement;
    const pageElement = target.closest('[data-page-number]');
    
    if (pageElement) {
      const pageNum = pageElement.getAttribute('data-page-number');
      const parsedPageNum = pageNum ? parseInt(pageNum, 10) : null;
      if (parsedPageNum && !isNaN(parsedPageNum) && parsedPageNum > 0) {
        pageNumber = parsedPageNum;
      }
    } else {
      // Fallback: find page by checking which page container contains the selection
      for (const [page, element] of Object.entries(pageRefs.current)) {
        if (element && element.contains(target)) {
          const parsedPage = parseInt(page, 10);
          if (!isNaN(parsedPage) && parsedPage > 0) {
            pageNumber = parsedPage;
            break;
          }
        }
      }
    }

    // Find if selection is within a specific chunk
    let chunkId: string | undefined;
    const sanitizedText = sanitizeText(text);
    const chunk = chunks.find(c => 
      c.page === pageNumber && 
      c.text && 
      sanitizedText.includes(c.text.substring(0, Math.min(50, c.text.length)))
    );
    if (chunk) {
      chunkId = chunk.id;
    }

    const contextData: PdfSelectionContext = {
      selectedText: sanitizedText,
      pageNumber,
      position: { x: event.clientX, y: event.clientY },
      document: documentMetadata || undefined,
      docId,
      chunkId,
    };

    citationContextMenu.handleContextMenu(event, contextData);
    
    logger.info('PDF context menu opened for citation', { 
      pageNumber, 
      textLength: sanitizedText.length,
      hasMetadata: !!documentMetadata,
      chunkId,
    });
  }, [chunks, documentMetadata, docId, currentPage, citationContextMenu]);

  /* --------------------------- Citation Handlers -------------------------- */
  
  const handleHighlight = useCallback((text: string, pageNumber: number, chunkId?: string) => {
    if (!text || pageNumber < 1) return;
    
    const sanitizedHighlightText = sanitizeText(text);
    const pageKey = `page-${pageNumber}`;
    const highlights = highlightedTexts.get(pageKey) || new Set();
    highlights.add(sanitizedHighlightText);
    
    setHighlightedTexts(new Map(highlightedTexts.set(pageKey, highlights)));
    
    logger.info('Text highlighted for citation', { 
      pageNumber, 
      textLength: sanitizedHighlightText.length,
      chunkId 
    });
    
    // Apply visual highlighting
    applyHighlighting(pageNumber - 1);
  }, [highlightedTexts]);

  const handleAnnotate = useCallback((text: string, pageNumber: number, chunkId?: string) => {
    if (!text || pageNumber < 1) return;
    
    const sanitizedAnnotationText = sanitizeText(text);
    // Open annotation dialog or panel
    showToast.info('Annotation feature coming soon', {
      description: `Page ${pageNumber}: "${sanitizedAnnotationText.substring(0, 50)}..."`,
    });
    
    logger.info('Annotation requested', { 
      pageNumber, 
      textLength: sanitizedAnnotationText.length,
      chunkId 
    });
  }, []);

  const handleCitationGenerated = useCallback((citation: Citation) => {
    logger.info('Citation generated from PDF viewer', { 
      citationId: citation.id,
      docId,
      title: citation.sourceTitle
    });
    
    // Call parent callback if provided
    onCitationGenerated?.(citation);
    
    // Clear text selection
    window.getSelection()?.removeAllRanges();
    setSelectedText('');
    
    // Show success message with action to open citation manager
    showToast.success('Citation generated successfully', {
      description: 'Added to Citation Manager',
      action: {
        label: 'View',
        onClick: () => {
          const event = new CustomEvent('open-citation-manager');
          window.dispatchEvent(event);
        },
      },
    });
  }, [docId, onCitationGenerated]);

  /* --------------------------- Highlight Helpers -------------------------- */

  const getHighlightRange = useCallback(
    (page: number) => {
      const chunk = chunks.find((c) => c.id === highlightChunkId);
      if (!chunk || chunk.page !== page) return null;

      const full = pageFullText[page];
      if (!full) return null;

      const chunkText = chunk.text ?? '';
      const start = full.indexOf(chunkText);
      if (start === -1) return null;

      return { start, end: start + chunkText.length };
    },
    [chunks, highlightChunkId, pageFullText]
  );

  const applyHighlighting = useCallback(
    (pageIndex: number) => {
      const pageNum = pageIndex + 1;
      const hl = getHighlightRange(pageNum);
      if (!hl) return;

      const pageEl = pageRefs.current[pageNum];
      if (!pageEl) return;

      // Clean up old highlights
      pageEl
        .querySelectorAll('.pdf-highlight')
        .forEach((el) => el.classList.remove('pdf-highlight', 'bg-yellow-200'));

      const textLayer = pageEl.querySelector(
        '.react-pdf__Page__textContent'
      ) as HTMLElement | null;
      if (!textLayer) return;

      const fullText = pageFullText[pageNum];
      if (!fullText) return;

      // Iterate spans to add highlight
      let cursor = 0;
      textLayer.querySelectorAll('span').forEach((span) => {
        const txt = span.textContent ?? '';
        const spanStart = cursor;
        const spanEnd = cursor + txt.length;

        if (spanEnd > hl.start && spanStart < hl.end) {
          span.classList.add('pdf-highlight', 'bg-yellow-200');
        }
        cursor = spanEnd;
      });
    },
    [getHighlightRange, pageFullText]
  );

  /* ------------------------------- Effects -------------------------------- */

  useEffect(() => {
    // Validate docId before fetching
    if (!docId || typeof docId !== 'string' || docId.length === 0) {
      setError('Invalid document ID');
      setLoading(false);
      return;
    }
    
    fetchChunks();
    fetchPdfUrl();
    fetchDocumentMetadata();
  }, [fetchChunks, fetchPdfUrl, fetchDocumentMetadata, docId]);

  // Auto-scroll and highlight on initial load
  useEffect(() => {
    if (initialChunkId && chunks.length > 0) {
      const chunk = chunks.find((c) => c.id === initialChunkId);
      if (chunk && chunk.page > 0) {
        scrollToPage(chunk.page);
        setHighlightChunkId(initialChunkId);
      }
    }
  }, [initialChunkId, chunks]);

  // Re-apply highlighting when chunks or text changes
  useEffect(() => {
    if (!highlightChunkId) {
      // Clear all highlights
      document
        .querySelectorAll('.pdf-highlight')
        .forEach((el) =>
          el.classList.remove('pdf-highlight', 'bg-yellow-200')
        );
      return;
    }

    const chunk = chunks.find((c) => c.id === highlightChunkId);
    if (chunk && pageFullText[chunk.page]) {
      applyHighlighting(chunk.page - 1);
    }
  }, [highlightChunkId, chunks, pageFullText, applyHighlighting]);

  /* ----------------------------- Handlers --------------------------------- */

  const scrollToPage = (pageNum: number) => {
    if (pageNum < 1 || pageNum > numPages) return;
    
    pageRefs.current[pageNum]?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    setCurrentPage(pageNum);
  };

  const handleRenderSuccess = (pageIdx: number) => () => {
    const layer = pageRefs.current[pageIdx + 1]?.querySelector(
      '.react-pdf__Page__textContent'
    ) as HTMLElement | null;
    if (!layer) return;

    const full = Array.from(layer.childNodes)
      .map((n) => (n as HTMLElement).textContent ?? '')
      .join('');

    setPageFullText((prev) => ({ ...prev, [pageIdx + 1]: full }));
    // Small delay to ensure spans are rendered
    setTimeout(() => applyHighlighting(pageIdx), 30);
  };

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    if (numPages > 0 && numPages < 10000) { // Reasonable page limit
      setNumPages(numPages);
    } else {
      setError('Invalid document: too many pages');
    }
  };

  const handleChunkClick = (chunk: PdfChunk) => {
    setHighlightChunkId(chunk.id);
    scrollToPage(chunk.page);
  };

  /* -------------------------------- Render -------------------------------- */

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={() => {
              setError(null);
              setLoading(true);
              fetchChunks();
              fetchPdfUrl();
              fetchDocumentMetadata();
            }}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading PDF...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pdf-viewer flex h-screen">
      {/* Main PDF panel with citation support */}
      <div 
        ref={documentRef}
        className="pdf-content flex-1 overflow-auto bg-gray-100"
        onMouseUp={handleTextSelection}
        onContextMenu={handlePdfContextMenu}
      >
        {pdfUrl && (
          <Document
            file={pdfUrl}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={(error) => {
              logger.error('PDF load error:', error);
              setError('Failed to load PDF');
            }}
            loading={
              <div className="flex items-center justify-center h-full">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
              </div>
            }
            className="flex flex-col items-center py-8"
          >
            {Array.from({ length: Math.min(numPages, 1000) }, (_, idx) => { // Limit rendered pages
              const pageNum = idx + 1;
              return (
                <div
                  key={`page_${pageNum}`}
                  ref={(el) => {
                    if (el) pageRefs.current[pageNum] = el;
                  }}
                  className="mb-4 shadow-lg bg-white"
                  data-page-number={pageNum}
                >
                  <Page
                    pageNumber={pageNum}
                    width={800}
                    onRenderSuccess={handleRenderSuccess(idx)}
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                    loading={
                      <div className="flex items-center justify-center p-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-400"></div>
                      </div>
                    }
                  />
                </div>
              );
            })}
          </Document>
        )}
      </div>

      {/* Right-hand summary sidebar with citation info */}
      <div className="chunk-summaries w-96 p-6 bg-gray-50 overflow-auto border-l">
        {/* Document info for citations */}
        <div className="mb-6 p-4 bg-blue-50 rounded-lg">
          <h4 className="text-sm font-semibold text-blue-900 mb-2">Citation Info</h4>
          {documentMetadata ? (
            <div className="text-xs text-blue-800 space-y-1">
              <p><strong>Title:</strong> {documentMetadata.title}</p>
              {documentMetadata.authors.length > 0 && (
                <p><strong>Authors:</strong> {documentMetadata.authors.join(', ')}</p>
              )}
              {documentMetadata.year && (
                <p><strong>Year:</strong> {documentMetadata.year}</p>
              )}
              {documentMetadata.journal && (
                <p><strong>Journal:</strong> {documentMetadata.journal}</p>
              )}
              <div className="mt-2 p-2 bg-blue-100 rounded">
                💡 Right-click on selected text to generate citations
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-600">Loading document metadata...</p>
          )}
        </div>
        
        <h3 className="text-xl font-bold mb-6">Document Summaries</h3>
        {chunks.length === 0 ? (
          <p className="text-gray-500">No summaries available</p>
        ) : (
          chunks.map((chunk) => (
            <button
              key={chunk.id}
              type="button"
              onClick={() => handleChunkClick(chunk)}
              className={`w-full text-left mb-4 p-4 rounded-lg transition-all ${
                highlightChunkId === chunk.id
                  ? 'bg-yellow-100 shadow-md border border-yellow-400'
                  : 'bg-white hover:bg-gray-100 hover:shadow border border-gray-200'
              }`}
            >
              <p className="text-sm text-gray-500 mb-2 font-medium">
                Page {chunk.page}
              </p>
              <p className="text-sm leading-relaxed break-words">
                {chunk.summary ?? 'Processing...'}
              </p>
            </button>
          ))
        )}
      </div>
      
      {/* Citation Context Menu */}
      <PdfContextMenu
        isOpen={citationContextMenu.isOpen}
        anchorPoint={citationContextMenu.anchorPoint}
        contextData={citationContextMenu.data}
        onClose={citationContextMenu.closeContextMenu}
        onCitationGenerated={handleCitationGenerated}
        onHighlight={handleHighlight}
        onAnnotate={handleAnnotate}
      />
    </div>
  );
};

export default PdfViewer;