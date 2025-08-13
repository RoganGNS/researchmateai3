// File: /lib/claudeClient.ts
// ============================================================================

interface ClaudeResponse {
  status: 'success' | 'error';
  data?: any;
  usage?: {
    tokens: number;
    cost_usd: number;
  };
  error?: string;
}

// 可用的 Claude 模型
export const CLAUDE_MODELS = {
  HAIKU: 'claude-3-haiku-20240307',      // 最快最便宜
  SONNET: 'claude-3-5-sonnet-20241022',  // 平衡性能和成本
  OPUS: 'claude-3-opus-20240229'         // 最强大但最贵
} as const;

// 价格表（每1000个tokens）
const PRICING: Record<string, { input: number; output: number }> = {
  'claude-3-haiku-20240307': { input: 0.00025, output: 0.00125 },
  'claude-3-5-sonnet-20241022': { input: 0.003, output: 0.015 },
  'claude-3-opus-20240229': { input: 0.015, output: 0.075 }
};

export async function callClaude(
  prompt: string,
  model: string = CLAUDE_MODELS.HAIKU,  // 默认使用最便宜的 Haiku
  max_tokens: number = 1000,
  timeout: number = 60000  // 60秒超时
): Promise<ClaudeResponse> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  
  if (!apiKey) {
    return {
      status: 'error',
      error: 'ANTHROPIC_API_KEY not configured',
    };
  }

  // 设置超时
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        errorData.error?.message || `API error: ${response.status}`
      );
    }

    const result = await response.json();
    
    // 处理响应内容
    const content = result.content[0].text;
    let data;
    try {
      // 尝试解析为 JSON
      data = JSON.parse(content);
    } catch (e) {
      // 如果不是 JSON，记录警告并包装成对象
      console.warn('Non-JSON Claude output:', content.substring(0, 100) + '...');
      data = { result: content };
    }

    // 计算成本
    const inputTokens = result.usage.input_tokens;
    const outputTokens = result.usage.output_tokens;
    const totalTokens = inputTokens + outputTokens;
    
    // 动态获取价格，如果模型不在价格表中，使用 Haiku 的价格
    const pricing = PRICING[model] || PRICING[CLAUDE_MODELS.HAIKU];
    const cost_usd = (inputTokens * pricing.input + outputTokens * pricing.output) / 1000;

    return {
      status: 'success',
      data,
      usage: {
        tokens: totalTokens,
        cost_usd: parseFloat(cost_usd.toFixed(6)),
      },
    };
  } catch (error) {
    clearTimeout(timeoutId);
    
    if (error instanceof Error && error.name === 'AbortError') {
      return {
        status: 'error',
        error: 'Request timeout',
      };
    }
    
    return {
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// 便捷函数：直接调用不同模型
export const claudeHaiku = (prompt: string, max_tokens?: number) => 
  callClaude(prompt, CLAUDE_MODELS.HAIKU, max_tokens);

export const claudeSonnet = (prompt: string, max_tokens?: number) => 
  callClaude(prompt, CLAUDE_MODELS.SONNET, max_tokens);

export const claudeOpus = (prompt: string, max_tokens?: number) => 
  callClaude(prompt, CLAUDE_MODELS.OPUS, max_tokens);

// Anthropic SDK 兼容接口
interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AnthropicCreateParams {
  model: string;
  max_tokens: number;
  temperature?: number;
  messages: AnthropicMessage[];
}

interface AnthropicContent {
  type: 'text';
  text: string;
}

interface AnthropicResponse {
  content: AnthropicContent[];
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

// 创建一个兼容 Anthropic SDK 的客户端对象
export const claudeClient = {
  messages: {
    create: async (params: AnthropicCreateParams): Promise<AnthropicResponse> => {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      
      if (!apiKey) {
        throw new Error('ANTHROPIC_API_KEY not configured');
      }

      try {
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: params.model,
            max_tokens: params.max_tokens,
            temperature: params.temperature,
            messages: params.messages,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(
            errorData.error?.message || `API error: ${response.status}`
          );
        }

        const result = await response.json();
        
        // 返回兼容 Anthropic SDK 的响应格式
        return {
          content: result.content,
          usage: result.usage,
        };
      } catch (error) {
        throw error;
      }
    },
  },
  
  // 添加 generateJSON 方法
  generateJSON: async (params: {
    prompt: string;
    maxTokens?: number;
    temperature?: number;
    model?: string;
  }): Promise<any> => {
    const response = await callClaude(
      params.prompt,
      params.model || CLAUDE_MODELS.HAIKU,
      params.maxTokens || 1000
    );
    
    if (response.status === 'error') {
      throw new Error(response.error || 'Unknown error');
    }
    
    return response.data;
  }
};