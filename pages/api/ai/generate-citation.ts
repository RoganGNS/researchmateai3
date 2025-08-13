// File: /pages/api/ai/generate-citation.ts
// ============================================================================
// Citation Generation API - Enterprise Edition with Full Validation
// ============================================================================

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { claudeClient } from '@/lib/claudeClient';
import { getCitationPrompt } from '@/lib/prompts';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { createApiLogger, logApiResponse } from '@/lib/utils/logger-helpers';

// ============================================================================
// Request & Response Schemas
// ============================================================================

// Request validation schema
const GenerateCitationRequestSchema = z.object({
  title: z.string().min(1, 'Title is required').max(500, 'Title too long'),
  authors: z.array(z.string().min(1)).min(1, 'At least one author is required').max(50, 'Too many authors'),
  year: z.number().min(1000).max(new Date().getFullYear() + 1).optional(),
  // Optional additional metadata for better citations
  journal: z.string().optional(),
  volume: z.string().optional(),
  issue: z.string().optional(),
  pages: z.string().optional(),
  doi: z.string().optional(),
  url: z.string().url().optional(),
  publisher: z.string().optional(),
  accessDate: z.string().optional(),
});

// AI response validation schema
const CitationFormatsSchema = z.object({
  apa: z.string().min(1, 'APA citation is required'),
  mla: z.string().min(1, 'MLA citation is required'),
  chicago: z.string().min(1, 'Chicago citation is required'),
  ieee: z.string().min(1, 'IEEE citation is required'),
  harvard: z.string().min(1, 'Harvard citation is required'),
  bibtex: z.string().min(1, 'BibTeX citation is required'),
});

// Complete response schema
const CitationResponseSchema = z.object({
  id: z.string(),
  formats: CitationFormatsSchema,
  metadata: z.object({
    title: z.string(),
    authors: z.array(z.string()),
    year: z.number().optional(),
    generatedAt: z.string(),
  }),
});

// Type exports
type GenerateCitationRequest = z.infer<typeof GenerateCitationRequestSchema>;
type CitationFormats = z.infer<typeof CitationFormatsSchema>;
type CitationResponse = z.infer<typeof CitationResponseSchema>;

// ============================================================================
// Main API Handler
// ============================================================================

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const requestLogger = createApiLogger('/api/ai/generate-citation', req.headers['x-request-id'] as string);

  // Only allow POST requests
  if (req.method !== 'POST') {
    logApiResponse(requestLogger, 405);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // ============================================================================
    // Step 1: Authentication
    // ============================================================================
    const supabase = createServerSupabaseClient({ req, res });
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      requestLogger.warn('Unauthorized access attempt', {
        ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress
      });
      logApiResponse(requestLogger, 401);
      return res.status(401).json({ error: 'Unauthorized' });
    }

    requestLogger.info('User authenticated', { userId: user.id });

    // ============================================================================
    // Step 2: Validate Request Body
    // ============================================================================
    const validationResult = GenerateCitationRequestSchema.safeParse(req.body);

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

    const citationMetadata = validationResult.data;

    // ============================================================================
    // Step 3: Rate Limiting Check
    // ============================================================================
    const rateLimitKey = `citation:${user.id}`;
    const { data: rateLimitData } = await supabase
      .from('rate_limits')
      .select('count, reset_at')
      .eq('key', rateLimitKey)
      .single();

    if (rateLimitData) {
      const now = new Date();
      const resetAt = new Date(rateLimitData.reset_at);
      
      if (now < resetAt && rateLimitData.count >= 100) { // 100 citations per hour
        requestLogger.warn('Rate limit exceeded', { userId: user.id });
        logApiResponse(requestLogger, 429);
        return res.status(429).json({
          error: 'Rate limit exceeded',
          retryAfter: Math.ceil((resetAt.getTime() - now.getTime()) / 1000)
        });
      }
    }

    // ============================================================================
    // Step 4: Call AI to Generate Citations
    // ============================================================================
    requestLogger.info('Generating citations with AI', {
      userId: user.id,
      title: citationMetadata.title.substring(0, 50)
    });

    const prompt = getCitationPrompt(citationMetadata);
    
    let retryCount = 0;
    const maxRetries = 2;
    let citationFormats: CitationFormats | null = null;

    while (retryCount <= maxRetries && !citationFormats) {
      try {
        const aiResponse = await claudeClient.messages.create({
          model: 'claude-3-sonnet-20240229',
          max_tokens: 1500,
          temperature: 0.2, // Low temperature for consistent formatting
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

        // Parse and validate AI response
        const parsed = JSON.parse(responseText);
        citationFormats = CitationFormatsSchema.parse(parsed);

      } catch (parseError) {
        retryCount++;
        
        if (retryCount <= maxRetries) {
          requestLogger.warn('AI response parsing failed, retrying', {
            retryCount,
            error: parseError
          });
          await new Promise(resolve => setTimeout(resolve, 1000 * retryCount)); // Exponential backoff
        } else {
          throw parseError;
        }
      }
    }

    if (!citationFormats) {
      requestLogger.error('Failed to generate citations after retries', {
        userId: user.id,
        retries: retryCount
      });
      logApiResponse(requestLogger, 500);
      return res.status(500).json({
        error: 'Failed to generate citations',
        message: 'The AI service was unable to generate citations. Please try again.'
      });
    }

    // ============================================================================
    // Step 5: Prepare and Return Response
    // ============================================================================
    const citationId = nanoid();
    
    const response: CitationResponse = {
      id: citationId,
      formats: citationFormats,
      metadata: {
        title: citationMetadata.title,
        authors: citationMetadata.authors,
        year: citationMetadata.year,
        generatedAt: new Date().toISOString()
      }
    };

    // ============================================================================
    // Step 6: Log Citation Generation (Optional - for analytics)
    // ============================================================================
    try {
      await supabase.from('citation_history').insert({
        id: citationId,
        user_id: user.id,
        title: citationMetadata.title,
        authors: citationMetadata.authors,
        year: citationMetadata.year,
        formats: citationFormats,
        created_at: new Date().toISOString()
      });
    } catch (logError) {
      // Don't fail the request if logging fails
      requestLogger.warn('Failed to log citation to history', { error: logError });
    }

    // ============================================================================
    // Step 7: Update Rate Limit
    // ============================================================================
    const now = new Date();
    const resetAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour from now

    await supabase.from('rate_limits').upsert({
      key: rateLimitKey,
      count: (rateLimitData?.count || 0) + 1,
      reset_at: rateLimitData?.reset_at || resetAt.toISOString()
    });

    requestLogger.info('Citation generated successfully', {
      citationId,
      userId: user.id
    });

    logApiResponse(requestLogger, 200, response);
    return res.status(200).json(response);

  } catch (error) {
    requestLogger.error('Unexpected error in generate-citation', {
      error: error instanceof Error ? {
        message: error.message,
        stack: error.stack,
        name: error.name
      } : error
    });
    
    logApiResponse(requestLogger, 500, null, error);
    return res.status(500).json({
      error: 'An unexpected error occurred',
      message: 'Failed to generate citations. Please try again.',
      requestId: req.headers['x-request-id']
    });
  }
}