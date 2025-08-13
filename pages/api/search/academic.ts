// ============================================================================
// API Endpoint: Academic Search with AI-Powered Summaries
// ============================================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
// TODO: Implement or import claudeClient based on your setup
// import { claudeClient } from '@/lib/claude';
import { getSearchResultSummaryPrompt } from '@/lib/prompts';
import { createApiLogger, logApiResponse } from '@/lib/utils/logger-helpers';
import { RateLimiter, RateLimitInfo } from '@/lib/utils/rate-limiter';

// Initialize logger
const logger = createApiLogger('/api/search/academic');

// Placeholder for claudeClient - implement based on your Claude setup
const claudeClient = {
  complete: async (prompt: string, options: { maxTokens: number; temperature: number }) => {
    // TODO: Implement actual Claude API call
    throw new Error('Claude client not implemented');
  }
};

// User tier configuration for future quota management
interface UserTierConfig {
  maxRequestsPerHour: number;
  maxResultsPerSearch: number;
  aiEnrichmentEnabled: boolean;
  concurrentEnrichments: number;
}

const USER_TIERS: Record<string, UserTierConfig> = {
  free: {
    maxRequestsPerHour: 20,
    maxResultsPerSearch: 5,
    aiEnrichmentEnabled: true,
    concurrentEnrichments: 3,
  },
  standard: {
    maxRequestsPerHour: 100,
    maxResultsPerSearch: 8,
    aiEnrichmentEnabled: true,
    concurrentEnrichments: 5,
  },
  premium: {
    maxRequestsPerHour: 500,
    maxResultsPerSearch: 20,
    aiEnrichmentEnabled: true,
    concurrentEnrichments: 10,
  },
};

// Get user tier (placeholder - implement based on your user model)
async function getUserTier(userId: string): Promise<string> {
  // TODO: Implement actual tier lookup from database
  return 'standard';
}

// Initialize rate limiter with enterprise configuration
const createUserRateLimiter = (tier: string) => {
  const config = USER_TIERS[tier] || USER_TIERS.free;
  return new RateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour sliding window
    maxRequests: config.maxRequestsPerHour,
    keyPrefix: `academic-search-${tier}`,
    slidingWindow: true,
    onLimitReached: async (key: string, info: RateLimitInfo) => {
      logger.warn('Rate limit reached', {
        key,
        tier,
        totalRequests: info.totalRequests,
        resetTime: new Date(info.resetTime).toISOString(),
      });
    },
    message: (retryAfter: number) => 
      `Rate limit exceeded. You have reached the maximum number of searches for your tier (${tier}). Please try again in ${retryAfter} seconds.`,
  });
};

// Cache rate limiters by tier
const rateLimiters = new Map<string, RateLimiter>();

function getRateLimiterForTier(tier: string): RateLimiter {
  if (!rateLimiters.has(tier)) {
    rateLimiters.set(tier, createUserRateLimiter(tier));
  }
  return rateLimiters.get(tier)!;
}

// Request validation schema with optional response fields
const searchRequestSchema = z.object({
  query: z.string()
    .min(3, 'Search query must be at least 3 characters')
    .max(200, 'Search query must not exceed 200 characters')
    .trim(),
  // Optional fields for response customization
  fields: z.array(z.enum(['title', 'abstract', 'authors', 'year', 'citationCount', 'doi', 'aiSummary']))
    .optional()
    .default(['title', 'abstract', 'authors', 'year', 'citationCount', 'doi', 'aiSummary']),
  limit: z.number()
    .min(1)
    .max(20)
    .optional(),
});

// Error reporting interface for future monitoring integration
import { errorReporter, ErrorSeverity } from '@/lib/utils/error-reporter';

// Response types
interface SemanticScholarPaper {
  paperId: string;
  title: string;
  abstract: string | null;
  year: number | null;
  authors: Array<{ name: string }>;
  citationCount: number;
  doi: string | null;
}

interface AISummary {
  researchQuestion: string | null;
  methodology: string | null;
  keyFindings: string | null;
  aiConfidenceScore: number | null;
  aiError?: string;
}

interface EnrichedSearchResult extends SemanticScholarPaper {
  aiSummary: AISummary;
}

// Helper function to chunk array for batch processing
function chunkArray<T>(array: T[], chunkSize: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }
  return chunks;
}

// Helper function to fetch from Semantic Scholar with retry logic
async function fetchSemanticScholar(query: string, retries = 3): Promise<SemanticScholarPaper[]> {
  const encodedQuery = encodeURIComponent(query);
  const fields = 'paperId,title,abstract,year,authors,citationCount,doi';
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodedQuery}&fields=${fields}&limit=10`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
        },
      });

      if (response.status === 429) {
        // Rate limited - wait and retry
        const retryAfter = response.headers.get('Retry-After') || '60';
        const waitTime = parseInt(retryAfter) * 1000;
        logger.warn('Semantic Scholar rate limit hit', { attempt, waitTime });
        
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, waitTime));
          continue;
        }
        throw new Error('Semantic Scholar API rate limit exceeded');
      }

      if (response.status === 503) {
        // Service unavailable - wait and retry
        logger.warn('Semantic Scholar service unavailable', { attempt });
        
        if (attempt < retries) {
          await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
          continue;
        }
        throw new Error('Semantic Scholar API is temporarily unavailable');
      }

      if (!response.ok) {
        throw new Error(`Semantic Scholar API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      return data.data || [];
      
    } catch (error) {
      if (attempt === retries) {
        throw error;
      }
      logger.warn('Semantic Scholar request failed, retrying', { attempt, error });
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return [];
}

// Helper function to generate AI summary with error handling
async function generateAISummary(paper: SemanticScholarPaper): Promise<AISummary> {
  // If no abstract, return null values
  if (!paper.abstract) {
    return {
      researchQuestion: null,
      methodology: null,
      keyFindings: null,
      aiConfidenceScore: null,
      aiError: 'No abstract available for analysis',
    };
  }

  try {
    const prompt = getSearchResultSummaryPrompt({
      title: paper.title,
      abstract: paper.abstract,
    });

    const response = await claudeClient.complete(prompt, {
      maxTokens: 300,
      temperature: 0.3, // Lower temperature for more consistent JSON
    });

    // Parse the AI response as JSON
    try {
      const summary = JSON.parse(response);
      
      // Validate the response structure
      if (
        typeof summary.researchQuestion === 'string' &&
        typeof summary.methodology === 'string' &&
        typeof summary.keyFindings === 'string' &&
        typeof summary.aiConfidenceScore === 'number'
      ) {
        return {
          researchQuestion: summary.researchQuestion,
          methodology: summary.methodology,
          keyFindings: summary.keyFindings,
          aiConfidenceScore: Math.min(5, Math.max(1, summary.aiConfidenceScore)),
        };
      } else {
        throw new Error('Invalid AI response structure');
      }
    } catch (parseError) {
      logger.error('Failed to parse AI response', { parseError, response });
      return {
        researchQuestion: null,
        methodology: null,
        keyFindings: null,
        aiConfidenceScore: null,
        aiError: 'Failed to parse AI response',
      };
    }
  } catch (error) {
    logger.error('AI summary generation failed', { error, paperId: paper.paperId });
    await errorReporter.reportError(error as Error, { paperId: paper.paperId }, ErrorSeverity.ERROR);
    return {
      researchQuestion: null,
      methodology: null,
      keyFindings: null,
      aiConfidenceScore: null,
      aiError: error instanceof Error ? error.message : 'AI summary generation failed',
    };
  }
}

// Process AI enrichments in controlled batches
async function processEnrichmentsInBatches(
  papers: SemanticScholarPaper[],
  batchSize: number
): Promise<EnrichedSearchResult[]> {
  const chunks = chunkArray(papers, batchSize);
  const results: EnrichedSearchResult[] = [];

  for (const chunk of chunks) {
    const enrichmentPromises = chunk.map(paper => 
      generateAISummary(paper).then(aiSummary => ({
        ...paper,
        aiSummary,
      }))
    );

    const batchResults = await Promise.allSettled(enrichmentPromises);
    
    for (let i = 0; i < batchResults.length; i++) {
      const result = batchResults[i];
      if (result.status === 'fulfilled') {
        results.push(result.value);
      } else {
        logger.error('Paper enrichment failed in batch', { 
          paperId: chunk[i].paperId,
          error: result.reason,
        });
        
        results.push({
          ...chunk[i],
          aiSummary: {
            researchQuestion: null,
            methodology: null,
            keyFindings: null,
            aiConfidenceScore: null,
            aiError: 'Failed to generate AI summary',
          },
        });
      }
    }
    
    // Small delay between batches to avoid overwhelming the AI service
    if (chunks.length > 1) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  return results;
}

// Filter response based on requested fields
function filterResponseFields(
  result: EnrichedSearchResult,
  requestedFields: string[]
): Partial<EnrichedSearchResult> {
  const filtered: any = {};
  
  for (const field of requestedFields) {
    if (field in result) {
      filtered[field] = result[field as keyof EnrichedSearchResult];
    }
  }
  
  return filtered;
}

// Main API handler
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const startTime = Date.now();
  const requestId = `search-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const apiLogger = logger.child({ requestId });

  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Create authenticated Supabase client
    const supabase = createServerSupabaseClient({ req, res });
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      logApiResponse(apiLogger, 401, null, 'Unauthorized');
      return res.status(401).json({ error: 'Authentication required' });
    }

    apiLogger.info('Search request initiated', { userId: user.id });

    // Get user tier for rate limiting and quotas
    const userTier = await getUserTier(user.id);
    const tierConfig = USER_TIERS[userTier] || USER_TIERS.free;

    // Check rate limit based on user tier
    const rateLimiter = getRateLimiterForTier(userTier);
    const rateLimitKey = `user:${user.id}`;
    const rateLimitInfo = await rateLimiter.checkLimit(rateLimitKey, { 
      req,
      weight: 1 
    });
    
    if (!rateLimitInfo.allowed) {
      logApiResponse(apiLogger, 429, null, 'Rate limit exceeded');
      
      // Set rate limit headers
      const headers = rateLimiter.getRateLimitHeaders(rateLimitInfo);
      Object.entries(headers).forEach(([key, value]) => {
        res.setHeader(key, String(value));
      });
      
      await errorReporter.reportError(
        new Error('Rate limit exceeded'),
        { userId: user.id, tier: userTier, requestId },
        ErrorSeverity.WARNING
      );
      
      return res.status(429).json({ 
        error: typeof rateLimiter['options'].message === 'function' 
          ? rateLimiter['options'].message(rateLimitInfo.retryAfter)
          : 'Rate limit exceeded',
        retryAfter: rateLimitInfo.retryAfter,
        resetTime: new Date(rateLimitInfo.resetTime).toISOString(),
        tier: userTier,
      });
    }

    // Set rate limit headers for successful requests too
    const headers = rateLimiter.getRateLimitHeaders(rateLimitInfo);
    Object.entries(headers).forEach(([key, value]) => {
      res.setHeader(key, String(value));
    });

    // Validate request body
    const validationResult = searchRequestSchema.safeParse(req.body);
    if (!validationResult.success) {
      logApiResponse(apiLogger, 400, null, validationResult.error);
      return res.status(400).json({ 
        error: 'Invalid request',
        details: validationResult.error.flatten(),
      });
    }

    const { query, fields, limit } = validationResult.data;
    const maxResults = limit || tierConfig.maxResultsPerSearch;
    
    apiLogger.info('Search query validated', { query, fields, maxResults, tier: userTier });

    // Fetch papers from Semantic Scholar
    let papers: SemanticScholarPaper[];
    try {
      papers = await fetchSemanticScholar(query);
      apiLogger.info('Semantic Scholar results fetched', { count: papers.length });
    } catch (error) {
      apiLogger.error('Semantic Scholar API error', { error });
      await errorReporter.reportError(error as Error, { query, requestId }, ErrorSeverity.ERROR);
      
      // Return user-friendly error for external API issues
      if (error instanceof Error && error.message.includes('rate limit')) {
        return res.status(503).json({ 
          error: 'Academic search service is currently busy. Please try again in a few minutes.',
        });
      }
      
      return res.status(503).json({ 
        error: 'Academic search service is temporarily unavailable.',
      });
    }

    // If no results found
    if (papers.length === 0) {
      logApiResponse(apiLogger, 200, { results: [] });
      return res.status(200).json({ 
        results: [],
        message: 'No papers found for your search query.',
      });
    }

    // Limit results based on user tier
    const papersToProcess = papers.slice(0, maxResults);

    let enrichedResults: EnrichedSearchResult[];

    // Check if AI enrichment is requested and allowed
    if (fields.includes('aiSummary') && tierConfig.aiEnrichmentEnabled) {
      // Process AI enrichments in controlled batches
      enrichedResults = await processEnrichmentsInBatches(
        papersToProcess,
        tierConfig.concurrentEnrichments
      );
    } else {
      // Return results without AI enrichment
      enrichedResults = papersToProcess.map(paper => ({
        ...paper,
        aiSummary: {
          researchQuestion: null,
          methodology: null,
          keyFindings: null,
          aiConfidenceScore: null,
          aiError: 'AI enrichment not requested or not available for your tier',
        },
      }));
    }

    // Filter response fields if requested
    const filteredResults = enrichedResults.map(result => 
      fields.length < 7 ? filterResponseFields(result, fields) : result
    );

    // Log metrics
    const successfulEnrichments = enrichedResults.filter(
      r => r.aiSummary.aiConfidenceScore !== null
    ).length;
    
    const duration = Date.now() - startTime;
    apiLogger.info('Search completed', {
      query,
      totalResults: papers.length,
      processedResults: enrichedResults.length,
      successfulEnrichments,
      duration,
      tier: userTier,
      fieldsRequested: fields,
    });

    // Return enriched results
    logApiResponse(apiLogger, 200, { 
      resultsCount: filteredResults.length,
      successfulEnrichments,
    });
    
    return res.status(200).json({
      results: filteredResults,
      metadata: {
        query,
        totalFound: papers.length,
        returned: filteredResults.length,
        successfulEnrichments,
        rateLimitRemaining: rateLimitInfo.remainingRequests,
        tier: userTier,
        processingTime: `${duration}ms`,
      },
    });

  } catch (error) {
    apiLogger.error('Unexpected error in academic search', { error });
    await errorReporter.reportError(error as Error, { requestId }, ErrorSeverity.CRITICAL);
    logApiResponse(apiLogger, 500, null, error);
    
    return res.status(500).json({ 
      error: 'An unexpected error occurred. Please try again later.',
    });
  }
}

// Disable body parsing to handle JSON manually
export const config = {
  api: {
    bodyParser: {
      sizeLimit: '1mb',
    },
  },
};

// Cleanup rate limiters on process termination
if (typeof window === 'undefined') {
  const cleanup = () => {
    rateLimiters.forEach(limiter => limiter.destroy());
    rateLimiters.clear();
  };
  
  process.on('exit', cleanup);
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}