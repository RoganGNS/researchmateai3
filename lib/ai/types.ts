// File: /lib/ai/types.ts
// ============================================================================
// AI Engine Core Types and Contracts
// ============================================================================

/**
 * Enum defining all possible AI tasks in the system
 */
export enum TaskType {
  // Citation tasks
  GenerateCitation = 'GENERATE_CITATION',
  
  // Text manipulation tasks
  RewriteText = 'REWRITE_TEXT',
  SummarizeText = 'SUMMARIZE_TEXT',
  ExpandText = 'EXPAND_TEXT',
  
  // Search and analysis tasks
  SummarizeSearchResult = 'SUMMARIZE_SEARCH_RESULT',
  AnalyzeSearchTrends = 'ANALYZE_SEARCH_TRENDS',
  
  // Document tasks
  CompareDocuments = 'COMPARE_DOCUMENTS',
  ExtractKeyPoints = 'EXTRACT_KEY_POINTS',
  GenerateOutline = 'GENERATE_OUTLINE',
  
  // Research tasks
  GenerateHypothesis = 'GENERATE_HYPOTHESIS',
  IdentifyResearchGaps = 'IDENTIFY_RESEARCH_GAPS',
  SuggestMethodology = 'SUGGEST_METHODOLOGY',
  
  // Review and feedback tasks
  ReviewWriting = 'REVIEW_WRITING',
  SuggestImprovements = 'SUGGEST_IMPROVEMENTS',
  CheckConsistency = 'CHECK_CONSISTENCY',
  
  // Translation and localization
  TranslateText = 'TRANSLATE_TEXT',
  AdaptTone = 'ADAPT_TONE',
  
  // Data extraction
  ExtractEntities = 'EXTRACT_ENTITIES',
  ExtractQuotes = 'EXTRACT_QUOTES',
  ExtractReferences = 'EXTRACT_REFERENCES',
}

/**
 * Options for AI generation
 */
export interface AIGenerationOptions {
  /** Maximum number of tokens to generate */
  maxTokens: number;
  
  /** Temperature for randomness (0-1) */
  temperature: number;
  
  /** Optional system prompt */
  systemPrompt?: string;
  
  /** Optional stop sequences */
  stopSequences?: string[];
  
  /** Optional top-p parameter */
  topP?: number;
  
  /** Optional response format */
  responseFormat?: 'text' | 'json';
}

/**
 * Generic AI Adapter interface - the contract all adapters must implement
 */
export interface AIAdapter {
  /**
   * Generate a response from the AI model
   * @param prompt - The prompt to send to the AI
   * @param options - Configuration options for generation
   * @returns Promise resolving to the AI's response as a string
   */
  generate(prompt: string, options: AIGenerationOptions): Promise<string>;
  
  /**
   * Optional: Get the name of the model being used
   */
  getModelName?(): string;
  
  /**
   * Optional: Estimate token count for a prompt
   */
  estimateTokens?(text: string): number;
  
  /**
   * Optional: Validate if the adapter is properly configured
   */
  validate?(): Promise<boolean>;
}

/**
 * Context passed to the AI engine for task execution
 */
export interface AITaskContext {
  /** The main input data for the task */
  [key: string]: any;
  
  /** Optional user ID for tracking */
  userId?: string;
  
  /** Optional request ID for tracing */
  requestId?: string;
  
  /** Optional metadata */
  metadata?: Record<string, any>;
}

/**
 * Result returned from AI task execution
 */
export interface AITaskResult {
  /** The AI's response */
  response: string;
  
  /** The model that was used */
  model: string;
  
  /** Time taken in milliseconds */
  executionTime: number;
  
  /** Optional token usage information */
  tokenUsage?: {
    prompt: number;
    completion: number;
    total: number;
  };
  
  /** Optional cost information */
  cost?: {
    amount: number;
    currency: string;
  };
}

/**
 * Configuration for model routing
 */
export interface ModelRoutingConfig {
  /** The model identifier (e.g., 'claude-3-haiku-20240307') */
  model: string;
  
  /** Optional max tokens override for this task */
  maxTokens?: number;
  
  /** Optional temperature override for this task */
  temperature?: number;
  
  /** Optional fallback model if primary fails */
  fallbackModel?: string;
  
  /** Optional cost tier (for monitoring) */
  costTier?: 'low' | 'medium' | 'high';
}

/**
 * Error types for AI operations
 */
export enum AIErrorType {
  ADAPTER_NOT_FOUND = 'ADAPTER_NOT_FOUND',
  MODEL_NOT_SUPPORTED = 'MODEL_NOT_SUPPORTED',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  INVALID_PROMPT = 'INVALID_PROMPT',
  GENERATION_FAILED = 'GENERATION_FAILED',
  PARSING_FAILED = 'PARSING_FAILED',
  TIMEOUT = 'TIMEOUT',
  CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
}

/**
 * Custom error class for AI operations
 */
export class AIError extends Error {
  constructor(
    public type: AIErrorType,
    message: string,
    public details?: any
  ) {
    super(message);
    this.name = 'AIError';
  }
}