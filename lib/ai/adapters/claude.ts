// File: /lib/ai/adapters/claude.ts
// ============================================================================
// Claude AI Adapter - Concrete Implementation of AIAdapter Interface
// ============================================================================

import { AIAdapter, AIGenerationOptions, AIError, AIErrorType } from '@/lib/ai/types';
import { claudeClient } from '@/lib/claudeClient';
import { logger } from '@/lib/logger';

/**
 * Claude-specific adapter that implements the AIAdapter interface.
 * This adapter handles all communication with the Claude API.
 */
export class ClaudeAdapter implements AIAdapter {
  private modelName: string;
  private maxRetries: number = 2;
  private retryDelay: number = 1000; // Start with 1 second delay

  /**
   * Create a new Claude adapter
   * @param modelName - The Claude model to use (e.g., 'claude-3-haiku-20240307')
   */
  constructor(modelName: string) {
    this.modelName = modelName;
  }

  /**
   * Generate a response from Claude
   * @param prompt - The prompt to send to Claude
   * @param options - Generation options
   * @returns The generated response as a string
   */
  async generate(prompt: string, options: AIGenerationOptions): Promise<string> {
    const startTime = Date.now();
    let lastError: Error | null = null;
    
    // Validate inputs
    if (!prompt || prompt.trim().length === 0) {
      throw new AIError(
        AIErrorType.INVALID_PROMPT,
        'Prompt cannot be empty'
      );
    }

    if (options.maxTokens <= 0 || options.maxTokens > 100000) {
      throw new AIError(
        AIErrorType.CONFIGURATION_ERROR,
        'Invalid maxTokens value. Must be between 1 and 100000'
      );
    }

    if (options.temperature < 0 || options.temperature > 1) {
      throw new AIError(
        AIErrorType.CONFIGURATION_ERROR,
        'Invalid temperature value. Must be between 0 and 1'
      );
    }

    // Retry logic for resilience
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        logger.debug('Calling Claude API', {
          model: this.modelName,
          attempt: attempt + 1,
          promptLength: prompt.length,
          maxTokens: options.maxTokens,
          temperature: options.temperature,
        });

        // Build messages array
        const messages: any[] = [];
        
        // Add system prompt if provided
        if (options.systemPrompt) {
          messages.push({
            role: 'system',
            content: options.systemPrompt
          });
        }
        
        // Add user prompt
        messages.push({
          role: 'user',
          content: prompt
        });

        // Build the API request parameters
        const apiParams: any = {
          model: this.modelName,
          max_tokens: options.maxTokens,
          temperature: options.temperature,
          messages: messages,
        };

        // Add optional parameters only if they exist
        if (options.stopSequences && options.stopSequences.length > 0) {
          apiParams.stop_sequences = options.stopSequences;
        }
        
        if (options.topP !== undefined) {
          apiParams.top_p = options.topP;
        }

        // Call Claude API
        const response = await claudeClient.messages.create(apiParams);

        // Extract text from response
        let responseText = '';
        
        if (response.content && response.content.length > 0) {
          for (const content of response.content) {
            if (content.type === 'text') {
              responseText += content.text;
            }
          }
        }

        if (!responseText) {
          throw new AIError(
            AIErrorType.GENERATION_FAILED,
            'Claude returned an empty response'
          );
        }

        // Log success metrics
        const executionTime = Date.now() - startTime;
        logger.info('Claude API call successful', {
          model: this.modelName,
          executionTime,
          responseLength: responseText.length,
          tokenUsage: response.usage,
        });

        return responseText;

      } catch (error: any) {
        lastError = error;
        
        // Check if it's a rate limit error
        if (error.status === 429 || error.message?.includes('rate limit')) {
          logger.warn('Claude API rate limit hit', {
            model: this.modelName,
            attempt: attempt + 1,
            error: error.message,
          });
          
          if (attempt < this.maxRetries) {
            // Exponential backoff
            const delay = this.retryDelay * Math.pow(2, attempt);
            await this.sleep(delay);
            continue;
          }
          
          throw new AIError(
            AIErrorType.RATE_LIMIT_EXCEEDED,
            'Claude API rate limit exceeded',
            { originalError: error.message }
          );
        }

        // Check if it's a timeout error
        if (error.message?.includes('timeout')) {
          throw new AIError(
            AIErrorType.TIMEOUT,
            'Claude API request timed out',
            { originalError: error.message }
          );
        }

        // Log other errors
        logger.error('Claude API call failed', {
          model: this.modelName,
          attempt: attempt + 1,
          error: error.message || error,
          stack: error.stack,
        });

        // Retry for transient errors
        if (attempt < this.maxRetries && this.isRetryableError(error)) {
          const delay = this.retryDelay * Math.pow(2, attempt);
          await this.sleep(delay);
          continue;
        }

        // Don't retry for non-retryable errors
        break;
      }
    }

    // If we get here, all retries failed
    throw new AIError(
      AIErrorType.GENERATION_FAILED,
      `Failed to generate response from Claude after ${this.maxRetries + 1} attempts`,
      { 
        originalError: lastError?.message || lastError,
        model: this.modelName 
      }
    );
  }

  /**
   * Get the model name being used
   */
  getModelName(): string {
    return this.modelName;
  }

  /**
   * Estimate token count for a text (rough approximation)
   * Claude uses a similar tokenization to GPT models
   * Rough estimate: 1 token ≈ 4 characters or 0.75 words
   */
  estimateTokens(text: string): number {
    // More accurate estimation based on character and word count
    const charCount = text.length;
    const wordCount = text.split(/\s+/).length;
    
    // Use a weighted average
    const charEstimate = charCount / 4;
    const wordEstimate = wordCount / 0.75;
    
    // Return the average, slightly favoring character estimate
    return Math.ceil((charEstimate * 0.6 + wordEstimate * 0.4));
  }

  /**
   * Validate that the adapter is properly configured
   */
  async validate(): Promise<boolean> {
    try {
      // Try a minimal API call to validate configuration
      const response = await claudeClient.messages.create({
        model: this.modelName,
        max_tokens: 10,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: 'Test'
          }
        ],
      });
      
      return response.content.length > 0;
    } catch (error) {
      logger.error('Claude adapter validation failed', {
        model: this.modelName,
        error,
      });
      return false;
    }
  }

  /**
   * Helper method to determine if an error is retryable
   */
  private isRetryableError(error: any): boolean {
    // Retry on network errors, timeouts, and 5xx errors
    const retryableStatusCodes = [500, 502, 503, 504];
    const retryableMessages = ['network', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED'];
    
    if (error.status && retryableStatusCodes.includes(error.status)) {
      return true;
    }
    
    if (error.message) {
      return retryableMessages.some(msg => 
        error.message.toLowerCase().includes(msg.toLowerCase())
      );
    }
    
    return false;
  }

  /**
   * Helper method for delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}