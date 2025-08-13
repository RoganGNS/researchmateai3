// File: /pages/api/cron/process-queue.ts
// Enterprise-grade PDF processing queue handler

import { NextApiRequest, NextApiResponse } from 'next';
import supabaseAdmin from '@/lib/supabase/admin';
import type { Database } from '@/types/supabase';

// Type definitions
type PdfDocument = Database['public']['Tables']['pdf_documents']['Row'];

// API Response types
interface SuccessResponse {
  status: 'idle' | 'completed';
  message: string;
  docId?: string;
}

interface ErrorResponse {
  error: string;
  details?: string;
  docId?: string;
}

type ApiResponse = SuccessResponse | ErrorResponse;

// Custom error classes for better error handling
class ProcessingError extends Error {
  constructor(
    message: string, 
    public docId?: string,
    public originalError?: unknown
  ) {
    super(message);
    this.name = 'ProcessingError';
  }
}

// Environment configuration
const CRON_SECRET = process.env.CRON_SECRET;
const ENABLE_CRON_AUTH = process.env.NODE_ENV === 'production' && Boolean(CRON_SECRET);

/**
 * Safely extract error message from various error types
 */
function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }
  return 'Unknown error occurred';
}

/**
 * PDF Processing Queue Handler
 * Processes queued PDF documents one at a time
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Method validation
  if (req.method !== 'POST') {
    return res.status(405).json({ 
      error: 'Method not allowed',
      details: `Expected POST, received ${req.method}`
    });
  }

  // Authentication for production environments
  if (ENABLE_CRON_AUTH) {
    const authHeader = req.headers.authorization;
    if (authHeader !== `Bearer ${CRON_SECRET}`) {
      return res.status(401).json({ 
        error: 'Unauthorized',
        details: 'Invalid or missing authorization token'
      });
    }
  }

  try {
    // Claim next PDF job using RPC function
    const { data: document, error: claimError } = await supabaseAdmin
      .rpc('claim_next_pdf_job', {});

    if (claimError) {
      console.error('[ProcessQueue] Failed to claim job:', claimError);
      return res.status(500).json({
        error: 'Failed to claim job',
        details: claimError.message
      });
    }

    // No jobs available
    if (!document) {
      return res.status(200).json({ 
        status: 'idle', 
        message: 'No jobs available in queue' 
      });
    }

    // Type assertion since RPC returns the correct type
    const pdfDocument = document as PdfDocument;
    console.log(`[ProcessQueue] Processing document: ${pdfDocument.filename} (ID: ${pdfDocument.id})`);

    // Update status to processing
    const { error: updateError } = await supabaseAdmin
      .rpc('update_pdf_status', {
        doc_id: pdfDocument.id,
        new_status: 'processing'
      });

    if (updateError) {
      console.error('[ProcessQueue] Failed to update status:', updateError);
      return res.status(500).json({
        error: 'Failed to update document status',
        details: updateError.message,
        docId: pdfDocument.id
      });
    }

    // Process the PDF document
    try {
      await processPdfDocument(pdfDocument);

      // Mark as completed
      const { error: completeError } = await supabaseAdmin
        .rpc('update_pdf_status', {
          doc_id: pdfDocument.id,
          new_status: 'done'
        });

      if (completeError) {
        console.error('[ProcessQueue] Failed to mark as done:', completeError);
        // Continue anyway - processing was successful
      }

      console.log(`[ProcessQueue] Successfully processed: ${pdfDocument.filename}`);
      return res.status(200).json({
        status: 'completed',
        message: `Successfully processed ${pdfDocument.filename}`,
        docId: pdfDocument.id
      });

    } catch (processingError) {
      // Handle processing failure
      const errorMessage = extractErrorMessage(processingError);
      
      console.error('[ProcessQueue] Processing failed:', {
        error: errorMessage,
        docId: pdfDocument.id,
        filename: pdfDocument.filename
      });

      // Update status to error - handle potential failure gracefully
      try {
        const { error: errorUpdateError } = await supabaseAdmin
          .rpc('update_pdf_status', {
            doc_id: pdfDocument.id,
            new_status: 'error',
            error_message: errorMessage
          });
          
        if (errorUpdateError) {
          console.error('[ProcessQueue] Failed to update error status:', errorUpdateError);
        }
      } catch (updateError) {
        console.error('[ProcessQueue] Critical: Failed to update error status:', updateError);
      }

      return res.status(500).json({
        error: 'Document processing failed',
        details: errorMessage,
        docId: pdfDocument.id
      });
    }

  } catch (error) {
    // Unexpected errors
    console.error('[ProcessQueue] Unexpected error:', error);
    
    const errorMessage = extractErrorMessage(error);
    return res.status(500).json({
      error: 'Internal server error',
      details: process.env.NODE_ENV === 'development' ? errorMessage : undefined
    });
  }
}

/**
 * Process a PDF document
 * In production, this would handle actual PDF processing logic
 */
async function processPdfDocument(document: PdfDocument): Promise<void> {
  // Validate document
  if (!document.id || !document.filename) {
    throw new ProcessingError(
      'Invalid document data: missing required fields',
      document.id
    );
  }

  // Log processing start
  console.log(`[ProcessPDF] Starting processing for document ${document.id}`);

  // Simulate processing stages
  const stages = [
    'Downloading PDF from storage',
    'Extracting text content',
    'Splitting into chunks',
    'Generating embeddings',
    'Storing in vector database'
  ];

  // Use traditional for loop instead of entries() for ES5 compatibility
  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i];
    console.log(`[ProcessPDF] Stage ${i + 1}/${stages.length}: ${stage}`);
    
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Simulate occasional failures (10% failure rate)
    if (Math.random() < 0.1) {
      throw new ProcessingError(
        `Processing failed at stage: ${stage}`,
        document.id,
        new Error(`Simulated failure at ${stage}`)
      );
    }
  }

  console.log(`[ProcessPDF] Completed processing for document ${document.id}`);

  // In production, implement actual processing:
  /*
  // 1. Initialize services
  const storage = getStorageClient();
  const vectorDb = getVectorDbClient();
  const textExtractor = getTextExtractor();
  
  try {
    // 2. Download PDF from storage
    console.log(`[ProcessPDF] Downloading ${document.filename}`);
    const pdfBuffer = await storage.download(`pdfs/${document.id}`);
    
    // 3. Extract text with error handling
    console.log(`[ProcessPDF] Extracting text from ${document.filename}`);
    const extractionResult = await textExtractor.extract(pdfBuffer);
    
    if (!extractionResult.success) {
      throw new ProcessingError(
        `Text extraction failed: ${extractionResult.error}`,
        document.id
      );
    }
    
    const { text, pageCount, metadata } = extractionResult.data;
    
    // 4. Generate chunks with validation
    console.log(`[ProcessPDF] Generating chunks for ${document.filename}`);
    const chunks = await splitIntoChunks(text, {
      maxTokens: 1000,
      overlap: 100,
      minChunkSize: 50
    });
    
    if (chunks.length === 0) {
      throw new ProcessingError(
        'No valid chunks generated from document',
        document.id
      );
    }
    
    // 5. Generate embeddings and store
    console.log(`[ProcessPDF] Storing ${chunks.length} chunks for ${document.filename}`);
    const embedResults = await vectorDb.upsertChunks(document.id, chunks);
    
    if (embedResults.failed > 0) {
      console.warn(
        `[ProcessPDF] Warning: ${embedResults.failed} chunks failed to embed`
      );
    }
    
    // 6. Generate summary
    console.log(`[ProcessPDF] Generating summary for ${document.filename}`);
    const summary = await generateSummary(text, { maxLength: 500 });
    
    // 7. Update document metadata
    const { error: updateError } = await supabaseAdmin
      .from('pdf_documents')
      .update({ 
        summary,
        page_count: pageCount,
        total_chunks: chunks.length,
        pdf_chunks: {
          total: chunks.length,
          embedded: embedResults.success,
          failed: embedResults.failed
        }
      })
      .eq('id', document.id);
      
    if (updateError) {
      throw new ProcessingError(
        'Failed to update document metadata',
        document.id,
        updateError
      );
    }
    
    console.log(`[ProcessPDF] Successfully completed processing for ${document.filename}`);
    
  } catch (error) {
    // Log detailed error for debugging
    console.error(`[ProcessPDF] Processing failed for ${document.filename}:`, {
      documentId: document.id,
      filename: document.filename,
      error: error instanceof Error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : error
    });
    
    throw error;
  }
  */
}

// API configuration
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
    externalResolver: true,
  },
};