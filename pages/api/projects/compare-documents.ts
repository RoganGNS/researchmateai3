//File: /pages/api/projects/compare-documents.ts
// ============================================================================
// Compare Documents API - Enterprise Edition with Source Traceability
// ============================================================================

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { claudeClient } from '@/lib/claudeClient';
import { GET_COMPARISON_PROMPT } from '@/lib/prompts';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { createApiLogger, logApiResponse, PerformanceLogger } from '@/lib/utils/logger-helpers';

// Request validation schema
const CompareDocumentsRequestSchema = z.object({
  documentIds: z.array(z.string()).min(2).max(10)
});

// Enhanced response validation schema with source tracking
const ComparisonResponseSchema = z.object({
  commonThemes: z.array(z.object({
    statement: z.string().min(1),
    sources: z.array(z.string()).min(1)
  })).min(1),
  coreDifferences: z.array(z.object({
    statement: z.string().min(1),
    sources: z.array(z.string()).min(1)
  })).min(1),
  researchGaps: z.array(z.object({
    statement: z.string().min(1),
    sources: z.array(z.string()).min(1)
  })).min(1),
  methodologyMatrix: z.array(z.object({
    documentId: z.string(),
    documentTitle: z.string(),
    methodology: z.string(),
    sampleSize: z.string(),
    keyVariables: z.string()
  })).min(1)
});

type CompareDocumentsRequest = z.infer<typeof CompareDocumentsRequestSchema>;
type ComparisonResponse = z.infer<typeof ComparisonResponseSchema>;

// Document context structure for AI
interface DocumentContext {
  id: string;
  title: string;
  summary: string;
  abstract?: string;
  keywords?: string[];
  methodology?: string;
  findings?: string;
}

// Helper function to validate source IDs
function validateSourceIds(response: ComparisonResponse, validDocumentIds: string[]): boolean {
  const allSources = [
    ...response.commonThemes.flatMap(item => item.sources),
    ...response.coreDifferences.flatMap(item => item.sources),
    ...response.researchGaps.flatMap(item => item.sources),
    ...response.methodologyMatrix.map(item => item.documentId)
  ];
  
  return allSources.every(sourceId => validDocumentIds.includes(sourceId));
}

// Helper function to sanitize and prepare document context
function prepareDocumentContext(documents: any[]): DocumentContext[] {
  return documents.map(doc => {
    const analysisResult = doc.analysis_result as any;
    
    return {
      id: doc.id,
      title: doc.title || 'Untitled Document',
      summary: analysisResult?.summary || analysisResult?.abstract || 'No summary available',
      abstract: analysisResult?.abstract || doc.abstract,
      keywords: analysisResult?.keywords || [],
      methodology: analysisResult?.methodology || analysisResult?.methods,
      findings: analysisResult?.findings || analysisResult?.key_findings?.join('. ')
    };
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const requestLogger = createApiLogger('/api/projects/compare-documents', req.headers['x-request-id'] as string);
  const perfLogger = new PerformanceLogger('compare-documents', requestLogger);

  // Only allow POST requests
  if (req.method !== 'POST') {
    logApiResponse(requestLogger, 405);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Create authenticated Supabase client
    const supabase = createServerSupabaseClient({ req, res });
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !user) {
      requestLogger.warn('Unauthorized access attempt', { 
        ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress 
      });
      logApiResponse(requestLogger, 401);
      return res.status(401).json({ error: 'Unauthorized' });
    }

    requestLogger.info('User authenticated', { userId: user.id });

    // Validate request body
    const validationResult = CompareDocumentsRequestSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      requestLogger.warn('Invalid request body', {
        errors: validationResult.error.issues,
        userId: user.id
      });
      logApiResponse(requestLogger, 400, null, validationResult.error);
      return res.status(400).json({ 
        error: 'Invalid request body',
        details: validationResult.error.issues 
      });
    }

    const { documentIds } = validationResult.data;

    // Fetch documents with comprehensive data
    const dbPerfLogger = new PerformanceLogger('fetch-documents', requestLogger);
    const { data: documents, error: fetchError } = await supabase
      .from('pdf_documents')
      .select('id, user_id, title, abstract, analysis_result, created_at, updated_at')
      .in('id', documentIds);
    dbPerfLogger.end({ documentCount: documents?.length });

    if (fetchError || !documents) {
      requestLogger.error('Failed to fetch documents', {
        error: fetchError,
        userId: user.id,
        documentIds
      });
      logApiResponse(requestLogger, 500, null, fetchError);
      return res.status(500).json({ error: 'Failed to fetch documents' });
    }

    // Verify all documents exist
    if (documents.length !== documentIds.length) {
      const foundIds = documents.map(d => d.id);
      const missingIds = documentIds.filter(id => !foundIds.includes(id));
      
      requestLogger.warn('Some documents not found', {
        userId: user.id,
        requested: documentIds,
        found: foundIds,
        missing: missingIds
      });
      logApiResponse(requestLogger, 404);
      return res.status(404).json({ 
        error: 'One or more documents not found',
        missing: missingIds 
      });
    }

    // Strict ownership validation
    const unauthorizedDocs = documents.filter(doc => doc.user_id !== user.id);
    if (unauthorizedDocs.length > 0) {
      requestLogger.error('Unauthorized access attempt', {
        userId: user.id,
        unauthorizedDocIds: unauthorizedDocs.map(d => d.id)
      });
      logApiResponse(requestLogger, 403);
      return res.status(403).json({ error: 'Access denied to one or more documents' });
    }

    // Prepare enhanced context for AI with all available data
    const documentsContext = prepareDocumentContext(documents);

    // Check if we have enough content to compare
    const validDocs = documentsContext.filter(doc => 
      doc.summary !== 'No summary available' || 
      doc.abstract || 
      doc.methodology || 
      doc.findings
    );
    
    if (validDocs.length < 2) {
      requestLogger.warn('Insufficient document content for comparison', {
        userId: user.id,
        validDocsCount: validDocs.length,
        documentIds
      });
      logApiResponse(requestLogger, 400);
      return res.status(400).json({ 
        error: 'At least 2 documents must have sufficient content for comparison',
        hint: 'Please ensure documents have been analyzed or contain abstracts' 
      });
    }

    // Prepare prompt with document IDs preserved
    const prompt = GET_COMPARISON_PROMPT.replace(
      '{{documentsContext}}', 
      JSON.stringify(documentsContext, null, 2)
    );

    // Call AI to generate comparison with source tracking
    const aiPerfLogger = new PerformanceLogger('ai-comparison', requestLogger);
    
    let retryCount = 0;
    const maxRetries = 2;
    let comparisonData: ComparisonResponse | null = null;
    let lastError: any = null;

    while (retryCount <= maxRetries && !comparisonData) {
      try {
        const aiResponse = await claudeClient.messages.create({
          model: 'claude-3-sonnet-20240229',
          max_tokens: 2000,
          temperature: 0.3,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        });

        // Extract JSON from response
        const responseText = aiResponse.content[0].type === 'text' 
          ? aiResponse.content[0].text 
          : '';

        // Parse and validate response
        const parsed = JSON.parse(responseText);
        
        // Validate the response schema
        const validatedData = ComparisonResponseSchema.parse(parsed);
        
        // Validate that all source IDs are valid
        if (!validateSourceIds(validatedData, documentIds)) {
          throw new Error('Invalid source IDs in AI response');
        }
        
        comparisonData = validatedData;
        aiPerfLogger.end({ retryCount });
        
      } catch (parseError) {
        lastError = parseError;
        retryCount++;
        
        if (retryCount <= maxRetries) {
          requestLogger.warn('AI response parsing failed, retrying', {
            retryCount,
            error: parseError
          });
          await new Promise(resolve => setTimeout(resolve, 1000 * retryCount)); // Exponential backoff
        }
      }
    }

    if (!comparisonData) {
      requestLogger.error('AI response parsing failed after retries', {
        userId: user.id,
        documentIds,
        error: lastError,
        retries: retryCount
      });
      logApiResponse(requestLogger, 500, null, lastError);
      return res.status(500).json({ 
        error: 'Failed to generate comparison. Please try again.',
        hint: 'The AI service may be temporarily unavailable' 
      });
    }

    // Generate unique comparison ID
    const comparisonId = nanoid();

    // Store comparison in database for history
    const { error: saveError } = await supabase
      .from('comparison_history')
      .insert({
        id: comparisonId,
        user_id: user.id,
        document_ids: documentIds,
        comparison_data: comparisonData,
        created_at: new Date().toISOString()
      });

    if (saveError) {
      requestLogger.warn('Failed to save comparison history', {
        error: saveError,
        comparisonId
      });
      // Don't fail the request, just log the warning
    }

    perfLogger.end({
      comparisonId,
      documentCount: documents.length,
      themesCount: comparisonData.commonThemes.length,
      differencesCount: comparisonData.coreDifferences.length,
      gapsCount: comparisonData.researchGaps.length
    });

    requestLogger.info('Comparison generated successfully', {
      comparisonId,
      userId: user.id,
      documentCount: documents.length,
      hasSourceTracking: true
    });

    const response = {
      id: comparisonId,
      ...comparisonData,
      metadata: {
        documentCount: documents.length,
        generatedAt: new Date().toISOString(),
        sourceTrackingEnabled: true
      }
    };

    logApiResponse(requestLogger, 200, response);
    return res.status(200).json(response);

  } catch (error) {
    requestLogger.error('Unexpected error in compare-documents', {
      error: error instanceof Error ? {
        message: error.message,
        stack: error.stack,
        name: error.name
      } : error
    });
    logApiResponse(requestLogger, 500, null, error);
    return res.status(500).json({ 
      error: 'An unexpected error occurred while comparing documents',
      requestId: req.headers['x-request-id'] 
    });
  }
}