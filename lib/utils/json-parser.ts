//File: /lib/utils/json-parser.ts
//Safe JSON extraction and parsing utilities
//============================================================================

/**
 * Safely extract and parse JSON from AI responses
 * Handles various edge cases like markdown code blocks, extra text, etc.
 */
export function extractJSON<T = any>(text: string): T | null {
  if (!text) return null;

  // Try direct parsing first
  try {
    return JSON.parse(text);
  } catch {
    // Continue to extraction methods
  }

  // Method 1: Extract from markdown code blocks
  const codeBlockMatch = text.match(/```(?:json)?\s*(\{[\s\S]*?\}|\[[\s\S]*?\])\s*```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1]);
    } catch {
      // Continue to next method
    }
  }

  // Method 2: Find JSON object or array in text
  const jsonMatch = text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (jsonMatch) {
    try {
      // Clean up common issues
      const cleaned = jsonMatch[1]
        .replace(/^\s*[`'"]/g, '') // Remove leading quotes/backticks
        .replace(/[`'"]\s*$/g, '') // Remove trailing quotes/backticks
        .replace(/,\s*}/g, '}')    // Remove trailing commas
        .replace(/,\s*]/g, ']');   // Remove trailing commas in arrays
      
      return JSON.parse(cleaned);
    } catch {
      // Continue to next method
    }
  }

  // Method 3: Try to fix common JSON issues
  try {
    const fixedJson = text
      .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2":') // Fix unquoted keys
      .replace(/'/g, '"') // Replace single quotes with double quotes
      .replace(/,\s*([}\]])/g, '$1') // Remove trailing commas
      .replace(/([^\\])\\([^"\\/bfnrtu])/g, '$1\\\\$2'); // Escape unescaped backslashes
    
    return JSON.parse(fixedJson);
  } catch {
    return null;
  }
}

/**
 * Validate and parse JSON with a schema
 */
export function parseJSONWithSchema<T>(
  text: string,
  schema: { parse: (data: any) => T }
): T | { error: string } {
  const extracted = extractJSON(text);
  
  if (!extracted) {
    return { error: 'Failed to extract valid JSON from response' };
  }

  try {
    return schema.parse(extracted);
  } catch (error) {
    return { 
      error: `Schema validation failed: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}