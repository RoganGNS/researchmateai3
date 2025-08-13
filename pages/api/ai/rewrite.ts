// File: /pages/api/ai/rewrite.ts
// ============================================================================
// Text Rewrite API - Refactored to use the AI Engine
// ============================================================================

import { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { executeAITask } from '@/lib/ai/engine';
import { TaskType } from '@/lib/ai/types';
import { createRateLimiter } from '@/lib/utils/rate-limiter';
import { logger } from '@/lib/logger';

// Request validation schema
const rewriteRequestSchema = z.object({
  text: z.string().min(1).max(5000),
  mode: z.enum(['paraphrase', 'expand', 'summarize'])
});

// Response validation schema
const aiResponseSchema = z.object({
  rewrittenText: z.string()
});

// Error response type
interface ErrorResponse {
  error: string;
  details?: string;
}

// Success response type
interface SuccessResponse {
  rewrittenText: string;
  warning?: string;
}

// Create rate limiter instance
const rateLimiter = createRateLimiter('standard');

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SuccessResponse | ErrorResponse>
) {
  // Only allow POST method
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Authenticate user using Supabase
    const supabase = createServerSupabaseClient({ req, res });
    const { data: { session }, error: authError } = await supabase.auth.getSession();
    
    if (authError || !session?.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Apply rate limiting
    const rateLimitResult = await rateLimiter.checkLimit(session.user.id);
    if (!rateLimitResult.allowed) {
      res.setHeader('Retry-After', String(rateLimitResult.retryAfter));
      return res.status(429).json({ 
        error: 'Too many requests',
        details: 'Please wait before trying again' 
      });
    }

    // Validate request body
    const validation = rewriteRequestSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({ 
        error: 'Invalid request', 
        details: validation.error.issues.map(issue => issue.message).join(', ')
      });
    }

    const { text, mode } = validation.data;

    // Check for very long texts that might be truncated
    const maxExpectedLength = mode === 'expand' ? text.length * 3 : text.length * 2;
    const needsWarning = maxExpectedLength > 4000;

    // Call the AI Engine with timeout
    const aiResponseJson = await Promise.race([
      executeAITask(TaskType.RewriteText, { 
        text: validation.data.text, 
        mode: validation.data.mode,
        userId: session.user.id,
        requestId: req.headers['x-request-id'] as string
      }),
      new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('AI request timeout')), 30000)
      )
    ]);

    // Parse the JSON response from the AI Engine
    let parsedResponse;
    try {
      const jsonResponse = JSON.parse(aiResponseJson);
      parsedResponse = aiResponseSchema.safeParse(jsonResponse);
    } catch (parseError) {
      logger.error('Failed to parse AI response as JSON', {
        userId: session.user.id,
        mode,
        error: parseError,
        response: aiResponseJson
      });
      return res.status(500).json({ 
        error: 'AI response parsing failed',
        details: 'The AI returned an invalid format'
      });
    }

    // Validate parsed response
    if (!parsedResponse.success) {
      logger.error('Invalid AI response format', {
        userId: session.user.id,
        mode,
        error: parsedResponse.error
      });
      return res.status(500).json({ 
        error: 'AI response validation failed',
        details: 'The AI returned an unexpected format'
      });
    }

    // Log successful operation
    logger.info('Text rewrite completed', {
      userId: session.user.id,
      mode,
      originalLength: text.length,
      rewrittenLength: parsedResponse.data.rewrittenText.length
    });

    // Return rewritten text with optional warning
    const response: SuccessResponse = {
      rewrittenText: parsedResponse.data.rewrittenText
    };
    
    if (needsWarning && parsedResponse.data.rewrittenText.length >= 3900) {
      response.warning = 'The rewritten text may have been truncated due to length limits.';
    }

    return res.status(200).json(response);

  } catch (error: any) {
    logger.error('Text rewrite error', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });

    // Handle specific error types
    if (error instanceof Error) {
      if (error.message.includes('timeout')) {
        return res.status(504).json({ 
          error: 'Request timeout',
          details: 'The AI service took too long to respond. Please try again with shorter text.' 
        });
      }
      if (error.message.includes('rate limit') || error.message.includes('RATE_LIMIT')) {
        return res.status(429).json({ 
          error: 'Too many requests',
          details: 'Please wait before trying again' 
        });
      }
      if (error.message.includes('API key') || error.message.includes('CONFIGURATION')) {
        return res.status(500).json({ 
          error: 'Service configuration error',
          details: 'AI service is not properly configured' 
        });
      }
    }

    return res.status(500).json({ 
      error: 'Internal server error',
      details: 'An unexpected error occurred while processing your request'
    });
  }
}

export default handler;