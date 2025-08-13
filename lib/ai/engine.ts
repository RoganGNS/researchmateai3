// File: /lib/ai/engine.ts
// ============================================================================
// Central AI Engine - The Traffic Controller for All AI Operations
// ============================================================================

import { 
  TaskType, 
  AITaskContext, 
  AITaskResult, 
  AIAdapter,
  AIGenerationOptions,
  AIError,
  AIErrorType 
} from '@/lib/ai/types';
import { AI_ROUTING_CONFIG, getRoutingConfig } from '@/lib/config/ai-routing.config';
import { ClaudeAdapter } from '@/lib/ai/adapters/claude';
import { logger } from '@/lib/logger';

/**
 * Cache for adapter instances to avoid recreating them
 */
const adapterCache = new Map<string, AIAdapter>();

/**
 * Main function to execute any AI task
 * This is the single entry point for all AI operations in the application
 * 
 * @param taskType - The type of task to execute
 * @param context - The context/data for the task
 * @returns The AI's response
 */
export async function executeAITask(
  taskType: TaskType,
  context: AITaskContext
): Promise<string> {
  const startTime = Date.now();
  
  try {
    // Step 1: Get routing configuration for this task
    const routingConfig = getRoutingConfig(taskType);
    const modelName = routingConfig.model;
    
    logger.info('Executing AI task', {
      taskType,
      model: modelName,
      costTier: routingConfig.costTier,
      userId: context.userId,
      requestId: context.requestId,
    });

    // Step 2: Get or create the appropriate adapter
    const adapter = getOrCreateAdapter(modelName);

    // Step 3: Generate the prompt using the prompt factory
    const prompt = promptFactory(taskType, context);
    
    if (!prompt) {
      throw new AIError(
        AIErrorType.INVALID_PROMPT,
        `Failed to generate prompt for task type: ${taskType}`
      );
    }

    // Step 4: Prepare generation options
    const options: AIGenerationOptions = {
      maxTokens: routingConfig.maxTokens || 2000,
      temperature: routingConfig.temperature || 0.5,
      responseFormat: needsJsonResponse(taskType) ? 'json' : 'text',
    };

    // Step 5: Call the adapter to generate response
    let response: string;
    
    try {
      response = await adapter.generate(prompt, options);
    } catch (error: any) {
      // If primary model fails and we have a fallback, try it
      if (routingConfig.fallbackModel && error.type === AIErrorType.RATE_LIMIT_EXCEEDED) {
        logger.warn('Primary model failed, trying fallback', {
          primaryModel: modelName,
          fallbackModel: routingConfig.fallbackModel,
          error: error.message,
        });
        
        const fallbackAdapter = getOrCreateAdapter(routingConfig.fallbackModel);
        response = await fallbackAdapter.generate(prompt, options);
      } else {
        throw error;
      }
    }

    // Step 6: Log success and return
    const executionTime = Date.now() - startTime;
    
    logger.info('AI task completed successfully', {
      taskType,
      model: modelName,
      executionTime,
      responseLength: response.length,
    });

    return response;

  } catch (error: any) {
    const executionTime = Date.now() - startTime;
    
    logger.error('AI task execution failed', {
      taskType,
      executionTime,
      error: error.message || error,
      stack: error.stack,
      context: {
        userId: context.userId,
        requestId: context.requestId,
      },
    });

    // Re-throw AI errors as-is
    if (error instanceof AIError) {
      throw error;
    }

    // Wrap other errors
    throw new AIError(
      AIErrorType.GENERATION_FAILED,
      `AI task execution failed: ${error.message || 'Unknown error'}`,
      { taskType, originalError: error }
    );
  }
}

/**
 * Get or create an adapter instance for a given model
 */
function getOrCreateAdapter(modelName: string): AIAdapter {
  // Check cache first
  if (adapterCache.has(modelName)) {
    return adapterCache.get(modelName)!;
  }

  // Create new adapter based on model name
  let adapter: AIAdapter;

  if (modelName.startsWith('claude-')) {
    adapter = new ClaudeAdapter(modelName);
  } else if (modelName.startsWith('gpt-')) {
    // Future: OpenAI adapter
    throw new AIError(
      AIErrorType.MODEL_NOT_SUPPORTED,
      `OpenAI models not yet supported: ${modelName}`
    );
  } else if (modelName.startsWith('gemini-')) {
    // Future: Gemini adapter
    throw new AIError(
      AIErrorType.MODEL_NOT_SUPPORTED,
      `Gemini models not yet supported: ${modelName}`
    );
  } else {
    throw new AIError(
      AIErrorType.ADAPTER_NOT_FOUND,
      `No adapter found for model: ${modelName}`
    );
  }

  // Cache the adapter
  adapterCache.set(modelName, adapter);
  return adapter;
}

/**
 * Prompt factory - generates the appropriate prompt for each task type
 * This is a simple implementation that can be expanded later
 */
function promptFactory(taskType: TaskType, context: AITaskContext): string {
  switch (taskType) {
    case TaskType.RewriteText:
      return `Please rewrite the following text in ${context.mode} mode.

Original text:
${context.text}

Instructions:
- If mode is "paraphrase": Rewrite the text using different words while maintaining the same meaning and length.
- If mode is "expand": Elaborate on the text, adding more detail and context to make it approximately 50% longer.
- If mode is "summarize": Condense the text to capture only the essential points, making it approximately 50% shorter.

Return your response as a JSON object with this exact structure:
{
  "rewrittenText": "your rewritten text here"
}

Only return the JSON object, no additional text or explanation.`;

    case TaskType.GenerateCitation:
      return `Generate academic citations for the following source in multiple formats.

Source Information:
Title: ${context.title}
Authors: ${context.authors?.join(', ') || 'Unknown'}
Year: ${context.year || 'n.d.'}
${context.journal ? `Journal: ${context.journal}` : ''}
${context.volume ? `Volume: ${context.volume}` : ''}
${context.issue ? `Issue: ${context.issue}` : ''}
${context.pages ? `Pages: ${context.pages}` : ''}
${context.doi ? `DOI: ${context.doi}` : ''}
${context.url ? `URL: ${context.url}` : ''}
${context.publisher ? `Publisher: ${context.publisher}` : ''}
${context.accessDate ? `Access Date: ${context.accessDate}` : ''}

Generate citations in the following formats:
1. APA (7th edition)
2. MLA (9th edition)
3. Chicago (17th edition, Notes-Bibliography)
4. IEEE
5. Harvard
6. BibTeX

Return your response as a JSON object with this exact structure:
{
  "apa": "complete APA citation",
  "mla": "complete MLA citation",
  "chicago": "complete Chicago citation",
  "ieee": "complete IEEE citation",
  "harvard": "complete Harvard citation",
  "bibtex": "complete BibTeX entry"
}

Ensure all citations are properly formatted according to their respective style guides.
Only return the JSON object, no additional text or explanation.`;

    case TaskType.SummarizeText:
      return `Summarize the following text concisely while preserving the key points.

Text to summarize:
${context.text}

Provide a clear, concise summary that captures the essential information.`;

    case TaskType.CompareDocuments:
      return `Compare and analyze the following documents to identify similarities, differences, and key insights.

Document 1:
${context.document1}

Document 2:
${context.document2}

Provide a comprehensive comparison covering:
1. Common themes and similarities
2. Key differences
3. Unique insights from each document
4. Overall synthesis

Return a detailed analysis in JSON format.`;

    case TaskType.SummarizeSearchResult:
      return `Summarize the following search results into a concise, informative overview.

Search Results:
${context.searchResults}

Create a summary that:
1. Identifies the main themes across all results
2. Highlights the most important findings
3. Notes any contradictions or debates
4. Provides a balanced overview

Keep the summary concise but comprehensive.`;

    case TaskType.ExtractKeyPoints:
      return `Extract the key points from the following text.

Text:
${context.text}

Identify and list the main points, arguments, or findings.
Present them in a clear, organized manner.`;

    case TaskType.TranslateText:
      return `Translate the following text from ${context.sourceLanguage || 'auto-detect'} to ${context.targetLanguage}.

Text to translate:
${context.text}

Provide an accurate, natural-sounding translation that preserves the meaning and tone of the original.`;

    case TaskType.ReviewWriting:
      return `Review the following text and provide constructive feedback.

Text to review:
${context.text}

Analyze the text for:
1. Clarity and coherence
2. Grammar and style
3. Argument strength (if applicable)
4. Structure and organization
5. Suggestions for improvement

Provide specific, actionable feedback.`;

    case TaskType.GenerateOutline:
      return `Generate a detailed outline for the following topic or text.

${context.topic ? `Topic: ${context.topic}` : `Text: ${context.text}`}

Create a well-structured outline with:
1. Main sections
2. Subsections
3. Key points to cover in each section

The outline should be logical, comprehensive, and ready to guide writing.`;

    case TaskType.ExtractEntities:
      return `Extract all named entities from the following text.

Text:
${context.text}

Identify and categorize:
1. People
2. Organizations
3. Locations
4. Dates
5. Other relevant entities

Return the results in a structured format.`;

    default:
      // For any unimplemented task types, throw an error
      throw new AIError(
        AIErrorType.CONFIGURATION_ERROR,
        `No prompt template defined for task type: ${taskType}`
      );
  }
}

/**
 * Determine if a task type needs JSON response format
 */
function needsJsonResponse(taskType: TaskType): boolean {
  const jsonTasks = [
    TaskType.RewriteText,
    TaskType.GenerateCitation,
    TaskType.CompareDocuments,
    TaskType.ExtractEntities,
  ];
  
  return jsonTasks.includes(taskType);
}

/**
 * Clear the adapter cache (useful for testing or memory management)
 */
export function clearAdapterCache(): void {
  adapterCache.clear();
  logger.info('Adapter cache cleared');
}

/**
 * Get statistics about adapter usage (for monitoring)
 */
export function getAdapterStats(): Map<string, number> {
  const stats = new Map<string, number>();
  adapterCache.forEach((adapter, modelName) => {
    stats.set(modelName, 1); // Can be extended to track actual usage
  });
  return stats;
}