// File: /pages/api/documents/list.ts
// ============================================================================

/**
 * GET /api/documents/list
 * Lists all processed PDF documents for the authenticated user
 * 
 * Headers:
 * - Authorization: Bearer <JWT token>
 * 
 * Response:
 * - 200: { documents: DocumentListItem[] }
 * - 204: No Content (OPTIONS preflight)
 * - 304: Not Modified (if ETag matches)
 * - 401: Unauthorized
 * - 405: Method not allowed
 * - 500: Server error
 * 
 * Storage Contract:
 * - analysis_result is a JSONB field containing document metadata
 * - analysis_result.authors can be JSON array or JSON string array
 * - analysis_result.title must be text
 * - analysis_result.year must be numeric string or number
 */

import type { NextApiResponse } from 'next';
import crypto from 'crypto';
import { withRequestContext } from '@/lib/middleware/withRequestContext';
import { withCors } from '@/lib/middleware/withCors';
import { withMethodValidation } from '@/lib/middleware/withMethodValidation';
import { withAuth } from '@/lib/middleware/withAuth';
import { withRateLimit } from '@/lib/middleware/withRateLimit';
import supabaseAdmin from '@/lib/supabase/admin';
import { logger, type Logger } from '@/lib/utils/logger';
import { CACHE_PRESETS, applyCacheHeaders } from '@/lib/constants/cache';
import { sendError } from '@/lib/utils/apiResponse';
import type { 
  ApiRequest,
  AuthenticatedRequest,
  AuthenticatedApiHandler,
  ExtendedApiHandler,
  DocumentListItem,
  DocumentListResponse,
  ApiErrorResponse 
} from '@/types/api';
import { ApiErrorCode } from '@/types/api';

/**
 * Generate content-based ETag for caching
 */
function generateETag(data: DocumentListItem[]): string {
  const content = JSON.stringify(data);
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  return `W/"${hash.substring(0, 16)}"`;
}

/**
 * Normalize header value that might be string or string[]
 */
function normalizeHeader(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Parse authors field which can be either JSON string or array
 */
function parseAuthors(
  authors: unknown, 
  logger: Logger, 
  context: { docId: string; userId: string }
): string[] | null {
  if (!authors) return null;
  
  // If already an array, return it
  if (Array.isArray(authors)) {
    return authors.filter(author => typeof author === 'string');
  }
  
  // If string, try to parse as JSON
  if (typeof authors === 'string') {
    try {
      const parsed = JSON.parse(authors);
      return Array.isArray(parsed) ? parsed : null;
    } catch (e) {
      logger.warn('Failed to parse authors JSON string', { 
        ...context,
        authors,
        error: e instanceof Error ? e.message : String(e)
      });
      return null;
    }
  }
  
  // Unknown type
  logger.warn('Authors field has unexpected type', {
    ...context,
    authorsType: typeof authors,
    authors
  });
  return null;
}

/**
 * OPTIONS handler for CORS preflight
 */
const optionsHandler: ExtendedApiHandler = async (
  req: AuthenticatedRequest, 
  res: NextApiResponse
): Promise<void> => {
  // Set tracking header if available
  if (req.requestId) {
    res.setHeader('X-Request-ID', req.requestId);
  }
  
  // CORS headers are set by withCors middleware
  res.status(204).end();
};

/**
 * Core handler logic - assumes authentication is already done by middleware
 * All middleware in the chain must pass through the signal parameter
 */
const listDocumentsHandler: AuthenticatedApiHandler<DocumentListResponse | ApiErrorResponse> = async (
  req: AuthenticatedRequest,
  res: NextApiResponse<DocumentListResponse | ApiErrorResponse>,
  signal?: AbortSignal
): Promise<void> => {
  const requestLogger = logger.child({ 
    requestId: req.requestId,
    userId: req.user.id,
    endpoint: '/api/documents/list'
  });

  // Set request ID header for all responses
  res.setHeader('X-Request-ID', req.requestId);

  try {
    // Check if request was aborted early
    if (signal?.aborted) {
      requestLogger.info('Request aborted by client', { 
        signalAborted: true 
      });
      return;
    }

    // Query documents - fetch complete records and extract JSONB fields in code
    // This approach provides better type safety with TypeScript
    const { data: documents, error: dbError } = await supabaseAdmin
      .from('upload_jobs')
      .select('id, filename, created_at, analysis_result')
      .eq('user_id', req.user.id)
      .eq('status', 'done')
      .order('created_at', { ascending: false });

    if (dbError) {
      requestLogger.error('Database query failed', {
        userId: req.user.id,
        error: dbError.message,
        code: dbError.code,
        hint: dbError.hint
      });
      
      sendError(res, {
        code: ApiErrorCode.DATABASE_ERROR,
        status: 500,
        message: 'Failed to fetch documents',
        requestId: req.requestId
      });
      return;
    }

    // Validate documents data
    if (!documents || !Array.isArray(documents)) {
      requestLogger.error('Invalid documents data structure', {
        userId: req.user.id,
        documentsType: typeof documents,
        isArray: Array.isArray(documents)
      });
      
      sendError(res, {
        code: ApiErrorCode.INTERNAL_ERROR,
        status: 500,
        message: 'Invalid data structure',
        requestId: req.requestId
      });
      return;
    }

    // Transform data with proper type handling
    const processedDocuments: DocumentListItem[] = documents.map((doc): DocumentListItem => {
      // Safely extract fields from analysis_result JSONB
      const analysisResult = doc.analysis_result as Record<string, unknown> | null;
      
      // Extract title
      const title = analysisResult?.title ? String(analysisResult.title) : null;
      
      // Parse authors - handle both array and string formats
      const authorsArray = parseAuthors(analysisResult?.authors, requestLogger, {
        docId: doc.id,
        userId: req.user.id
      });

      // Parse year to number - flexible parsing with validation
      let yearNumber: number | null = null;
      if (analysisResult?.year) {
        const parsed = Number(String(analysisResult.year).trim());
        yearNumber = Number.isInteger(parsed) && parsed > 1900 && parsed < 2100 
          ? parsed 
          : null;
      }

      return {
        id: doc.id,
        filename: doc.filename,
        created_at: doc.created_at,
        title,
        authors: authorsArray,
        year: yearNumber
      };
    });

    // Log empty results as warning for monitoring
    if (processedDocuments.length === 0) {
      requestLogger.warn('No documents found for user', { 
        userId: req.user.id 
      });
    } else {
      requestLogger.info('Documents fetched successfully', { 
        userId: req.user.id,
        count: processedDocuments.length 
      });
    }

    // Apply cache headers
    applyCacheHeaders(res, CACHE_PRESETS.DOCUMENTS_LIST);
    
    // Generate and set proper content-based ETag
    const etag = generateETag(processedDocuments);
    res.setHeader('ETag', etag);
    
    // Check if client has cached version
    const clientEtag = normalizeHeader(req.headers['if-none-match']);
    
    if (clientEtag === etag) {
      requestLogger.info('Returning 304 Not Modified', { 
        userId: req.user.id,
        etag 
      });
      // Important: Set cache headers for 304 responses too
      res.status(304).end();
      return;
    }
    
    // Return success response
    res.status(200).json({ 
      documents: processedDocuments
    });

  } catch (error) {
    requestLogger.error('Unexpected error in documents list', {
      userId: req.user.id,
      error: error instanceof Error ? {
        message: error.message,
        stack: error.stack,
        name: error.name
      } : error,
      signalAborted: signal?.aborted
    });
    
    sendError(res, {
      code: ApiErrorCode.INTERNAL_ERROR,
      status: 500,
      message: 'Internal server error',
      requestId: req.requestId
    });
  }
};

/**
 * Combined handler that routes based on method
 * This uses ExtendedApiHandler type which is compatible with all middleware
 */
const combinedHandler: ExtendedApiHandler = async (
  req: AuthenticatedRequest,
  res: NextApiResponse,
  signal?: AbortSignal
): Promise<void> => {
  // Handle OPTIONS separately (no auth required)
  if (req.method === 'OPTIONS') {
    return optionsHandler(req, res, signal);
  }
  
  // Check if user is authenticated (should be guaranteed by withAuth middleware)
  if (!req.user) {
    sendError(res, {
      code: ApiErrorCode.UNAUTHORIZED,
      status: 401,
      message: 'Authentication required',
      requestId: req.requestId
    });
    return;
  }
  
  // All other methods go through authenticated handler
  await listDocumentsHandler(req, res, signal);
};

// Compose middleware chain using standard function composition
// The middleware order is important:
// 1. withRequestContext - adds requestId and signal
// 2. withCors - handles CORS headers
// 3. withMethodValidation - validates HTTP methods
// 4. withAuth - authenticates the user
// 5. withRateLimit - applies rate limiting
export default withRequestContext(
  withCors(
    withMethodValidation(['GET', 'OPTIONS'])(
      withAuth(
        withRateLimit(
          combinedHandler
        )
      )
    )
  )
);