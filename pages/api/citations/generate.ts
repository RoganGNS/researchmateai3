// File: /pages/api/citations/generate.ts
// ============================================================================
// Citation Generation API Route - Enterprise Production Ready
// ============================================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { z } from 'zod';
import crypto from 'crypto';
import { logger } from '@/lib/utils/logger';
import type { CitationFormats } from '@/lib/types';

// ============================================================================
// Rate Limiting Store (Use Redis in production)
// ============================================================================

const rateLimitStore = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_MAX_REQUESTS = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute

/**
 * Check rate limit for IP address
 */
function checkRateLimit(ip: string): { allowed: boolean; remaining: number; resetTime: number } {
  const now = Date.now();
  const userLimit = rateLimitStore.get(ip);
  
  if (!userLimit || userLimit.resetTime < now) {
    const resetTime = now + RATE_LIMIT_WINDOW_MS;
    rateLimitStore.set(ip, { count: 1, resetTime });
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1, resetTime };
  }
  
  if (userLimit.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0, resetTime: userLimit.resetTime };
  }
  
  userLimit.count++;
  return { 
    allowed: true, 
    remaining: RATE_LIMIT_MAX_REQUESTS - userLimit.count,
    resetTime: userLimit.resetTime 
  };
}

/**
 * Sanitize string to prevent XSS and injection attacks
 */
function sanitizeString(input: string): string {
  return input
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/javascript:/gi, '') // Remove javascript protocol
    .replace(/on\w+\s*=/gi, '') // Remove event handlers
    .trim()
    .substring(0, 1000); // Limit length
}

// ============================================================================
// Request Validation Schema with Security Constraints
// ============================================================================

const CitationRequestSchema = z.object({
  title: z.string()
    .min(1, 'Title is required')
    .max(500, 'Title too long')
    .transform(sanitizeString),
  authors: z.array(
    z.string()
      .max(100, 'Author name too long')
      .transform(sanitizeString)
  )
    .max(50, 'Too many authors')
    .default([]),
  year: z.number()
    .int()
    .min(1000)
    .max(new Date().getFullYear() + 1)
    .optional(),
  journal: z.string()
    .max(200)
    .transform(sanitizeString)
    .optional(),
  volume: z.string()
    .max(50)
    .transform(sanitizeString)
    .optional(),
  issue: z.string()
    .max(50)
    .transform(sanitizeString)
    .optional(),
  pages: z.string()
    .max(50)
    .regex(/^[\d\-,\s]+$/, 'Invalid page format')
    .optional(),
  doi: z.string()
    .regex(/^10\.\d{4,}\/[-._;()\/:a-zA-Z0-9]+$/, 'Invalid DOI')
    .max(100)
    .optional(),
  url: z.string()
    .url('Invalid URL')
    .max(500)
    .refine(url => {
      try {
        const parsed = new URL(url);
        return ['http:', 'https:'].includes(parsed.protocol);
      } catch {
        return false;
      }
    }, 'URL must use HTTP or HTTPS')
    .optional(),
  publisher: z.string()
    .max(200)
    .transform(sanitizeString)
    .optional(),
  accessDate: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format')
    .refine(date => {
      const d = new Date(date);
      return d instanceof Date && !isNaN(d.getTime()) && d <= new Date();
    }, 'Invalid or future date')
    .optional(),
});

type CitationRequest = z.infer<typeof CitationRequestSchema>;

// ============================================================================
// Citation Format Generators
// ============================================================================

/**
 * Generate APA 7th Edition citation
 */
function generateAPA(data: CitationRequest): string {
  const authors = formatAuthorsAPA(data.authors);
  const year = data.year ? `(${data.year})` : '(n.d.)';
  const title = data.journal ? data.title : `*${data.title}*`;
  
  let citation = `${authors} ${year}. ${title}.`;
  
  if (data.journal) {
    citation += ` *${data.journal}*`;
    if (data.volume) {
      citation += `, *${data.volume}*`;
      if (data.issue) {
        citation += `(${data.issue})`;
      }
    }
    if (data.pages) {
      citation += `, ${data.pages}`;
    }
    citation += '.';
  } else if (data.publisher) {
    citation += ` ${data.publisher}.`;
  }
  
  if (data.doi) {
    citation += ` https://doi.org/${data.doi}`;
  } else if (data.url) {
    citation += ` ${data.url}`;
  }
  
  return citation;
}

/**
 * Generate MLA 9th Edition citation
 */
function generateMLA(data: CitationRequest): string {
  const authors = formatAuthorsMLA(data.authors);
  let citation = authors ? `${authors}. ` : '';
  
  citation += `"${data.title}." `;
  
  if (data.journal) {
    citation += `*${data.journal}*`;
    if (data.volume) {
      citation += `, vol. ${data.volume}`;
      if (data.issue) {
        citation += `, no. ${data.issue}`;
      }
    }
    if (data.year) {
      citation += `, ${data.year}`;
    }
    if (data.pages) {
      citation += `, pp. ${data.pages}`;
    }
    citation += '.';
  } else {
    if (data.publisher) {
      citation += `${data.publisher}, `;
    }
    if (data.year) {
      citation += `${data.year}.`;
    }
  }
  
  if (data.doi) {
    citation += ` doi:${data.doi}.`;
  } else if (data.url) {
    citation += ` Web. ${data.accessDate || new Date().toLocaleDateString('en-US', { 
      day: 'numeric', 
      month: 'short', 
      year: 'numeric' 
    })}.`;
  }
  
  return citation;
}

/**
 * Generate Chicago 17th Edition citation (Notes-Bibliography)
 */
function generateChicago(data: CitationRequest): string {
  const authors = formatAuthorsChicago(data.authors);
  let citation = authors ? `${authors}. ` : '';
  
  citation += `"${data.title}." `;
  
  if (data.journal) {
    citation += `*${data.journal}*`;
    if (data.volume) {
      citation += ` ${data.volume}`;
      if (data.issue) {
        citation += `, no. ${data.issue}`;
      }
    }
    if (data.year) {
      citation += ` (${data.year})`;
    }
    if (data.pages) {
      citation += `: ${data.pages}`;
    }
    citation += '.';
  } else {
    if (data.publisher) {
      citation += `${data.publisher}`;
      if (data.year) {
        citation += `, ${data.year}`;
      }
      citation += '.';
    }
  }
  
  if (data.doi) {
    citation += ` https://doi.org/${data.doi}.`;
  } else if (data.url) {
    const accessDate = data.accessDate || new Date().toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
    citation += ` Accessed ${accessDate}. ${data.url}.`;
  }
  
  return citation;
}

/**
 * Generate IEEE citation
 */
function generateIEEE(data: CitationRequest): string {
  const authors = formatAuthorsIEEE(data.authors);
  let citation = authors ? `${authors}, ` : '';
  
  citation += `"${data.title}," `;
  
  if (data.journal) {
    citation += `*${data.journal}*`;
    if (data.volume) {
      citation += `, vol. ${data.volume}`;
      if (data.issue) {
        citation += `, no. ${data.issue}`;
      }
    }
    if (data.pages) {
      citation += `, pp. ${data.pages}`;
    }
    if (data.year) {
      citation += `, ${data.year}`;
    }
    citation += '.';
  } else {
    if (data.publisher) {
      citation += `${data.publisher}`;
      if (data.year) {
        citation += `, ${data.year}`;
      }
      citation += '.';
    }
  }
  
  if (data.doi) {
    citation += ` doi: ${data.doi}.`;
  }
  
  return citation;
}

/**
 * Generate Harvard citation
 */
function generateHarvard(data: CitationRequest): string {
  const authors = formatAuthorsHarvard(data.authors);
  const year = data.year || 'n.d.';
  
  let citation = `${authors} ${year}, `;
  citation += `'${data.title}'`;
  
  if (data.journal) {
    citation += `, *${data.journal}*`;
    if (data.volume) {
      citation += `, vol. ${data.volume}`;
      if (data.issue) {
        citation += `, no. ${data.issue}`;
      }
    }
    if (data.pages) {
      citation += `, pp. ${data.pages}`;
    }
    citation += '.';
  } else {
    if (data.publisher) {
      citation += `, ${data.publisher}`;
    }
    citation += '.';
  }
  
  if (data.doi) {
    citation += ` Available at: https://doi.org/${data.doi}`;
    if (data.accessDate) {
      citation += ` [Accessed ${data.accessDate}]`;
    }
    citation += '.';
  } else if (data.url) {
    citation += ` Available at: ${data.url}`;
    if (data.accessDate) {
      citation += ` [Accessed ${data.accessDate}]`;
    }
    citation += '.';
  }
  
  return citation;
}

/**
 * Generate BibTeX citation
 */
function generateBibTeX(data: CitationRequest): string {
  const entryType = data.journal ? '@article' : '@book';
  const citeKey = generateCiteKey(data.authors[0], data.year);
  
  let bibtex = `${entryType}{${citeKey},\n`;
  bibtex += `  title = {${data.title}},\n`;
  
  if (data.authors.length > 0) {
    bibtex += `  author = {${data.authors.join(' and ')}},\n`;
  }
  
  if (data.year) {
    bibtex += `  year = {${data.year}},\n`;
  }
  
  if (data.journal) {
    bibtex += `  journal = {${data.journal}},\n`;
    if (data.volume) {
      bibtex += `  volume = {${data.volume}},\n`;
    }
    if (data.issue) {
      bibtex += `  number = {${data.issue}},\n`;
    }
    if (data.pages) {
      bibtex += `  pages = {${data.pages}},\n`;
    }
  }
  
  if (data.publisher) {
    bibtex += `  publisher = {${data.publisher}},\n`;
  }
  
  if (data.doi) {
    bibtex += `  doi = {${data.doi}},\n`;
  }
  
  if (data.url) {
    bibtex += `  url = {${data.url}},\n`;
  }
  
  // Remove trailing comma and newline
  bibtex = bibtex.slice(0, -2) + '\n}';
  
  return bibtex;
}

// ============================================================================
// Helper Functions
// ============================================================================

function formatAuthorsAPA(authors: string[]): string {
  if (authors.length === 0) return 'Unknown';
  if (authors.length === 1) return formatAuthorAPA(authors[0]);
  if (authors.length === 2) {
    return `${formatAuthorAPA(authors[0])}, & ${formatAuthorAPA(authors[1])}`;
  }
  if (authors.length <= 20) {
    const formatted = authors.slice(0, -1).map(formatAuthorAPA).join(', ');
    return `${formatted}, & ${formatAuthorAPA(authors[authors.length - 1])}`;
  }
  // More than 20 authors
  const first19 = authors.slice(0, 19).map(formatAuthorAPA).join(', ');
  return `${first19}, . . . ${formatAuthorAPA(authors[authors.length - 1])}`;
}

function formatAuthorAPA(author: string): string {
  const parts = author.split(' ');
  if (parts.length === 1) return parts[0];
  const lastName = parts[parts.length - 1];
  const initials = parts.slice(0, -1).map(p => p[0].toUpperCase() + '.').join(' ');
  return `${lastName}, ${initials}`;
}

function formatAuthorsMLA(authors: string[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) {
    return `${authors[0]}, and ${authors[1]}`;
  }
  return `${authors[0]}, et al.`;
}

function formatAuthorsChicago(authors: string[]): string {
  if (authors.length === 0) return '';
  if (authors.length === 1) return authors[0];
  if (authors.length === 2) {
    return `${authors[0]} and ${authors[1]}`;
  }
  if (authors.length === 3) {
    return `${authors[0]}, ${authors[1]}, and ${authors[2]}`;
  }
  return `${authors[0]} et al.`;
}

function formatAuthorsIEEE(authors: string[]): string {
  if (authors.length === 0) return '';
  
  const formatted = authors.map(author => {
    const parts = author.split(' ');
    if (parts.length === 1) return parts[0];
    const lastName = parts[parts.length - 1];
    const initials = parts.slice(0, -1).map(p => p[0].toUpperCase() + '.').join(' ');
    return `${initials} ${lastName}`;
  });
  
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) {
    return `${formatted[0]} and ${formatted[1]}`;
  }
  
  const allButLast = formatted.slice(0, -1).join(', ');
  return `${allButLast}, and ${formatted[formatted.length - 1]}`;
}

function formatAuthorsHarvard(authors: string[]): string {
  if (authors.length === 0) return 'Unknown';
  
  const formatted = authors.map(author => {
    const parts = author.split(' ');
    if (parts.length === 1) return parts[0];
    const lastName = parts[parts.length - 1];
    const initials = parts.slice(0, -1).map(p => p[0].toUpperCase()).join('');
    return `${lastName}, ${initials}`;
  });
  
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) {
    return `${formatted[0]} & ${formatted[1]}`;
  }
  
  return `${formatted[0]} et al.`;
}

function generateCiteKey(firstAuthor: string | undefined, year: number | undefined): string {
  const authorPart = firstAuthor ? 
    firstAuthor.split(' ').pop()?.toLowerCase().replace(/[^a-z]/g, '') || 'unknown' : 
    'unknown';
  const yearPart = year || new Date().getFullYear();
  return `${authorPart}${yearPart}`;
}

/**
 * Generate unique request ID for tracking
 */
function generateRequestId(): string {
  return crypto.randomBytes(8).toString('hex');
}

/**
 * Get client IP address with proper handling of proxies
 */
function getClientIp(req: NextApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const real = req.headers['x-real-ip'];
  
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  
  if (typeof real === 'string') {
    return real;
  }
  
  return req.socket.remoteAddress || 'unknown';
}

// ============================================================================
// API Route Handler - Enterprise Production Ready
// ============================================================================

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const requestId = generateRequestId();
  const clientIp = getClientIp(req);
  
  // Set security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Content-Security-Policy', "default-src 'self'");
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ 
      error: 'Method not allowed',
      message: 'Only POST requests are accepted',
      requestId,
    });
  }

  // Check rate limit
  const rateLimit = checkRateLimit(clientIp);
  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX_REQUESTS);
  res.setHeader('X-RateLimit-Remaining', rateLimit.remaining);
  res.setHeader('X-RateLimit-Reset', new Date(rateLimit.resetTime).toISOString());
  
  if (!rateLimit.allowed) {
    logger.warn('Rate limit exceeded', { 
      ip: clientIp,
      requestId,
    });
    
    return res.status(429).json({
      error: 'Too many requests',
      message: 'Rate limit exceeded. Please try again later.',
      retryAfter: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
      requestId,
    });
  }

  try {
    // Validate Content-Type
    const contentType = req.headers['content-type'];
    if (!contentType?.includes('application/json')) {
      return res.status(400).json({
        error: 'Bad request',
        message: 'Content-Type must be application/json',
        requestId,
      });
    }

    // Check request body size
    const bodySize = JSON.stringify(req.body || {}).length;
    if (bodySize > 10240) { // 10KB limit
      logger.warn('Request body too large', { 
        ip: clientIp,
        size: bodySize,
        requestId,
      });
      
      return res.status(413).json({
        error: 'Payload too large',
        message: 'Request body exceeds maximum size',
        requestId,
      });
    }

    // Validate request body
    const validationResult = CitationRequestSchema.safeParse(req.body);
    
    if (!validationResult.success) {
      // Log full validation errors internally (NEVER expose to client)
      logger.warn('Invalid citation request', { 
        validationErrors: validationResult.error.issues,  // 使用 issues 而不是 errors
        ip: clientIp,
        requestId,
        userAgent: req.headers['user-agent'],
      });
      
      // Return sanitized error response (NO internal details)
      const invalidFields = [...new Set(
        validationResult.error.issues.map(issue => issue.path[0]?.toString() || 'unknown')  // 使用 issues 而不是 errors
      )];
      
      return res.status(400).json({
        error: 'Validation failed',
        message: 'Invalid citation data provided',
        invalidFields: process.env.NODE_ENV === 'development' ? invalidFields : undefined,
        requestId,
      });
    }

    const data = validationResult.data;

    // Generate all citation formats
    const formats: CitationFormats = {
      apa: generateAPA(data),
      mla: generateMLA(data),
      chicago: generateChicago(data),
      ieee: generateIEEE(data),
      harvard: generateHarvard(data),
      bibtex: generateBibTeX(data),
    };

    // Validate output size
    const totalSize = Object.values(formats).join('').length;
    if (totalSize > 20000) { // 20KB total limit
      logger.error('Generated citations too large', { 
        size: totalSize,
        requestId,
      });
      
      return res.status(500).json({
        error: 'Generation error',
        message: 'Unable to generate citations. Please try with less content.',
        requestId,
      });
    }

    // Success logging
    logger.info('Citation generated successfully', {
      titleLength: data.title.length,
      authorCount: data.authors.length,
      formats: Object.keys(formats),
      ip: clientIp,
      requestId,
    });

    // Return success response with caching
    res.setHeader('Cache-Control', 'private, max-age=3600, stale-while-revalidate=86400');
    res.setHeader('ETag', crypto.createHash('md5').update(JSON.stringify(formats)).digest('hex'));
    
    return res.status(200).json({
      success: true,
      formats,
      metadata: {
        title: data.title,
        authors: data.authors,
        year: data.year,
        generatedAt: new Date().toISOString(),
      },
      requestId,
    });

  } catch (error) {
    // Log error securely - NEVER expose internal errors to client
    logger.error('Citation generation failed', { 
      error: error instanceof Error ? {
        message: error.message,
        name: error.name,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      } : 'Unknown error',
      ip: clientIp,
      requestId,
    });
    
    // Return generic error response
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An error occurred while generating citations. Please try again.',
      requestId,
    });
  }
}

// ============================================================================
// Next.js API Configuration
// ============================================================================

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10kb',
    },
    externalResolver: false,
    responseLimit: '100kb',
  },
};