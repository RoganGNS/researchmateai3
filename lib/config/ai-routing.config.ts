// File: /lib/config/ai-routing.config.ts
// ============================================================================
// AI Model Routing Configuration - Maps Tasks to Models
// ============================================================================

import { TaskType, ModelRoutingConfig } from '@/lib/ai/types';

/**
 * Main routing configuration that maps each task type to a specific AI model.
 * This allows us to optimize costs by using cheaper models for simple tasks
 * and more powerful models for complex operations.
 */
export const AI_ROUTING_CONFIG: Record<TaskType, ModelRoutingConfig> = {
  // ============================================================================
  // Text Manipulation Tasks - Use fast, cheap model
  // ============================================================================
  [TaskType.RewriteText]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 4000,
    temperature: 0.7,
    costTier: 'low',
    fallbackModel: 'claude-3-sonnet-20240229',
  },
  
  [TaskType.SummarizeText]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 1000,
    temperature: 0.3,
    costTier: 'low',
  },
  
  [TaskType.ExpandText]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 4000,
    temperature: 0.8,
    costTier: 'low',
  },
  
  [TaskType.AdaptTone]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 2000,
    temperature: 0.6,
    costTier: 'low',
  },
  
  // ============================================================================
  // Citation and Reference Tasks - Need accuracy, use medium model
  // ============================================================================
  [TaskType.GenerateCitation]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 1500,
    temperature: 0.2, // Low temperature for consistent formatting
    costTier: 'medium',
  },
  
  [TaskType.ExtractReferences]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 2000,
    temperature: 0.1,
    costTier: 'medium',
  },
  
  // ============================================================================
  // Complex Analysis Tasks - Use powerful model
  // ============================================================================
  [TaskType.CompareDocuments]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 4000,
    temperature: 0.4,
    costTier: 'high',
    fallbackModel: 'claude-3-opus-20240229',
  },
  
  [TaskType.IdentifyResearchGaps]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 3000,
    temperature: 0.5,
    costTier: 'high',
  },
  
  [TaskType.GenerateHypothesis]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 2000,
    temperature: 0.7,
    costTier: 'high',
  },
  
  [TaskType.SuggestMethodology]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 3000,
    temperature: 0.4,
    costTier: 'high',
  },
  
  // ============================================================================
  // Search and Extraction Tasks - Balance speed and accuracy
  // ============================================================================
  [TaskType.SummarizeSearchResult]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 1500,
    temperature: 0.3,
    costTier: 'low',
  },
  
  [TaskType.AnalyzeSearchTrends]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 2000,
    temperature: 0.4,
    costTier: 'medium',
  },
  
  [TaskType.ExtractKeyPoints]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 1500,
    temperature: 0.2,
    costTier: 'low',
  },
  
  [TaskType.ExtractEntities]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 1000,
    temperature: 0.1,
    costTier: 'low',
  },
  
  [TaskType.ExtractQuotes]: {
    model: 'claude-3-haiku-20240307',
    maxTokens: 2000,
    temperature: 0.1,
    costTier: 'low',
  },
  
  // ============================================================================
  // Document Generation Tasks - Need quality
  // ============================================================================
  [TaskType.GenerateOutline]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 2000,
    temperature: 0.5,
    costTier: 'medium',
  },
  
  // ============================================================================
  // Review and Feedback Tasks - Need intelligence
  // ============================================================================
  [TaskType.ReviewWriting]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 3000,
    temperature: 0.4,
    costTier: 'medium',
  },
  
  [TaskType.SuggestImprovements]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 2500,
    temperature: 0.5,
    costTier: 'medium',
  },
  
  [TaskType.CheckConsistency]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 2000,
    temperature: 0.2,
    costTier: 'medium',
  },
  
  // ============================================================================
  // Translation Tasks - Need accuracy
  // ============================================================================
  [TaskType.TranslateText]: {
    model: 'claude-3-sonnet-20240229',
    maxTokens: 4000,
    temperature: 0.3,
    costTier: 'medium',
  },
};

/**
 * Get the routing configuration for a specific task
 */
export function getRoutingConfig(taskType: TaskType): ModelRoutingConfig {
  const config = AI_ROUTING_CONFIG[taskType];
  if (!config) {
    throw new Error(`No routing configuration found for task type: ${taskType}`);
  }
  return config;
}

/**
 * Get all tasks that use a specific model
 */
export function getTasksByModel(modelName: string): TaskType[] {
  return Object.entries(AI_ROUTING_CONFIG)
    .filter(([_, config]) => config.model === modelName)
    .map(([taskType]) => taskType as TaskType);
}

/**
 * Cost tier pricing (example values - adjust based on actual pricing)
 */
export const COST_PER_1K_TOKENS = {
  'claude-3-haiku-20240307': { input: 0.00025, output: 0.00125 },
  'claude-3-sonnet-20240229': { input: 0.003, output: 0.015 },
  'claude-3-opus-20240229': { input: 0.015, output: 0.075 },
};

/**
 * Estimate cost for a task
 */
export function estimateTaskCost(
  taskType: TaskType,
  estimatedInputTokens: number,
  estimatedOutputTokens: number
): number {
  const config = getRoutingConfig(taskType);
  const pricing = COST_PER_1K_TOKENS[config.model as keyof typeof COST_PER_1K_TOKENS];
  
  if (!pricing) {
    return 0;
  }
  
  const inputCost = (estimatedInputTokens / 1000) * pricing.input;
  const outputCost = (estimatedOutputTokens / 1000) * pricing.output;
  
  return inputCost + outputCost;
}