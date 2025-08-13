//File: /lib/config/ai.config.ts
//AI Configuration - Centralized AI settings
//============================================================================

export const AI_CONFIG = {
  // Model configurations - can be overridden by environment variables
  models: {
    citation: {
      primary: process.env.CLAUDE_MODEL_PRIMARY || 'claude-3-sonnet-20240229',
      fallback: process.env.CLAUDE_MODEL_FALLBACK || 'claude-3-haiku-20240307',
      temperature: 0.2,
      maxTokens: 1500,
    },
  },
  
  // Retry settings
  retry: {
    maxAttempts: 2,
    backoffMultiplier: 1000, // milliseconds
  },
  
  // Rate limiting
  rateLimit: {
    citationsPerHour: parseInt(process.env.CITATIONS_PER_HOUR || '100'),
  },
} as const;