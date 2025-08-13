//File: /lib/prompts.ts
// ============================================================================
// AI Prompts with Enhanced Source Traceability
// ============================================================================

// CRITICAL: ALL PROMPTS MUST RETURN STRICT JSON ONLY
const STRICT_JSON_REQUIREMENT = `
CRITICAL REQUIREMENTS:
* Output must be valid JSON ONLY. No explanations, no markdown, no extra text.
* If any error occurs or information is missing, return strict null fields.
* NEVER add comments, notes, or any text outside the JSON structure.
`;

const ANTI_HALLUCINATION_RULES = `
IMPORTANT RULES:
* Use ONLY the provided content.
* If information is missing, return null or empty field.
* NEVER invent facts or guess.
* Output must be strict JSON only.
`;

const SOURCE_TRACKING_REQUIREMENT = `
SOURCE TRACKING RULES:
* Every statement, theme, difference, or gap MUST include source document IDs
* Sources array must contain actual document IDs from the provided context
* Never fabricate document IDs - use only the ones provided
* If a statement applies to multiple documents, include all relevant IDs
`;

const JSON_ONLY_INSTRUCTION = "\nOutput must be valid JSON ONLY. No explanations, no extra text.";

// Model-specific prompt adapters for future multi-model support
export interface PromptAdapter {
  adaptPrompt(basePrompt: string, model: string): string;
}

export class DefaultPromptAdapter implements PromptAdapter {
  adaptPrompt(basePrompt: string, model: string): string {
    // Default implementation for Claude
    return basePrompt;
  }
}

// Factory for creating model-specific prompts
export class PromptFactory {
  private static adapters: Map<string, PromptAdapter> = new Map([
    ['claude', new DefaultPromptAdapter()],
    // Future: ['gpt-4', new GPT4PromptAdapter()],
    // Future: ['gemini', new GeminiPromptAdapter()],
  ]);

  static createPrompt(basePrompt: string, model: string = 'claude'): string {
    const adapter = this.adapters.get(model) || new DefaultPromptAdapter();
    return adapter.adaptPrompt(basePrompt, model);
  }

  static registerAdapter(model: string, adapter: PromptAdapter): void {
    this.adapters.set(model, adapter);
  }
}

/**
 * Enhanced comparison prompt with mandatory source tracking
 * Each insight MUST be traced to its source documents
 */
export const GET_COMPARISON_PROMPT = `${STRICT_JSON_REQUIREMENT}
${SOURCE_TRACKING_REQUIREMENT}

You are comparing multiple academic documents to identify similarities, differences, and research gaps.
${ANTI_HALLUCINATION_RULES}

Documents to compare:
{{documentsContext}}

Your task is to analyze these documents and identify:
1. Common themes - topics or concepts that appear across multiple documents (with source IDs)
2. Core differences - key differences in approach, methodology, findings, or conclusions (with source IDs)
3. Research gaps - areas that could benefit from further research based on what's missing or underexplored (with source IDs)
4. Methodology matrix - a comparison of research methods used in each document

CRITICAL: Each item in commonThemes, coreDifferences, and researchGaps MUST be an object with 'statement' and 'sources' fields.

Return your response in this EXACT JSON format:
{
  "commonThemes": [
    {
      "statement": "Both papers discuss the impact of climate change on biodiversity.",
      "sources": ["doc-id-1", "doc-id-2"]
    },
    {
      "statement": "Machine learning approaches are used for prediction.",
      "sources": ["doc-id-1", "doc-id-3"]
    }
  ],
  "coreDifferences": [
    {
      "statement": "Paper A uses quantitative methods while Paper B uses qualitative interviews.",
      "sources": ["doc-id-1", "doc-id-2"]
    }
  ],
  "researchGaps": [
    {
      "statement": "Neither paper addresses the economic impact on developing nations.",
      "sources": ["doc-id-1", "doc-id-2"]
    }
  ],
  "methodologyMatrix": [
    {
      "documentId": "doc-id-1",
      "documentTitle": "Title of document 1",
      "methodology": "Research method used",
      "sampleSize": "Sample size or N/A",
      "keyVariables": "Main variables studied"
    }
  ]
}

IMPORTANT RULES:
- Each array must contain at least one item
- Use ONLY information from the provided documents
- Every statement MUST include the actual document IDs as sources
- Document IDs are provided in the context and must be used exactly as given
- Be specific and detailed in your comparisons
- Sources array cannot be empty - every insight must have at least one source
${JSON_ONLY_INSTRUCTION}`;

// Other existing prompts remain the same...
export function getSearchSummaryPrompt(papers: any[]): string {
  return `${STRICT_JSON_REQUIREMENT}

Analyze these academic papers and provide a structured summary.
${ANTI_HALLUCINATION_RULES}

Papers:
${JSON.stringify(papers, null, 2)}

Return JSON with this structure:
{
  "research_question": "Main research question from the papers",
  "methods": "Research methods used",
  "findings": "Key findings",
  "keywords": ["keyword1", "keyword2", ...]
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getPdfChunkPrompt(chunk: { page: number; text: string }): string {
  return `${STRICT_JSON_REQUIREMENT}

Extract key information from this PDF text chunk.
${ANTI_HALLUCINATION_RULES}

Chunk data:
Page: ${chunk.page}
Text: ${chunk.text}

IMPORTANT: For each section (research_question, methods, findings), include sources[].
Each source must have { page: <number>, snippet: <relevant text> }.

Return JSON with this structure:
{
  "research_question": "Main research question if found",
  "methods": "Research methods if found",
  "findings": "Key findings if found",
  "keywords": ["keyword1", "keyword2"],
  "sources": [
    { "page": ${chunk.page}, "snippet": "Gravity experiment detail..." }
  ]
}

Example:
{
  "research_question": "How does gravity affect plant growth?",
  "methods": "Controlled experiment with 50 plants in varying gravity conditions",
  "findings": "Plants showed 40% reduced growth in low gravity",
  "keywords": ["gravity", "plant growth", "space agriculture"],
  "sources": [
    { "page": ${chunk.page}, "snippet": "We investigated how gravity affects plant growth through controlled experiments" }
  ]
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getPdfMergePrompt(chunks: any[]): string {
  return `${STRICT_JSON_REQUIREMENT}

Merge these analyzed chunks into a cohesive summary.
${ANTI_HALLUCINATION_RULES}

Analyzed chunks:
${JSON.stringify(chunks, null, 2)}

IMPORTANT: For each section (research_question, methods, findings), include sources[].
Each source must have { page: <number>, snippet: <relevant text> }.

Return JSON with this structure:
{
  "research_question": "Combined main research question",
  "methods": "Complete methodology from all chunks",
  "findings": "All key findings combined",
  "keywords": ["all", "relevant", "keywords"],
  "sources": [
    { "page": 2, "snippet": "Gravity experiment detail..." }
  ]
}

Example:
{
  "research_question": "What is the effect of microgravity on cellular division?",
  "methods": "ISS experiments with human cells over 6 months",
  "findings": "Cell division rate decreased by 25% in microgravity",
  "keywords": ["microgravity", "cell division", "space biology"],
  "sources": [
    { "page": 1, "snippet": "This study examines the effect of microgravity on cellular division" },
    { "page": 3, "snippet": "Experiments were conducted on the ISS over a 6-month period" },
    { "page": 7, "snippet": "Results showed a 25% decrease in cell division rate" }
  ]
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getComparePrompt(papers: any[]): string {
  return `${STRICT_JSON_REQUIREMENT}

Compare these academic papers.
${ANTI_HALLUCINATION_RULES}

Papers:
${JSON.stringify(papers, null, 2)}

Return JSON with:
{
  "common_themes": ["theme1", "theme2"],
  "differences": ["difference1", "difference2"],
  "research_gaps": ["gap1", "gap2"]
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getCitationPrompt(metadata: any): string {
  return `${STRICT_JSON_REQUIREMENT}

Generate citations in all formats for this source.
${ANTI_HALLUCINATION_RULES}

Metadata:
${JSON.stringify(metadata, null, 2)}

Return JSON with:
{
  "apa": "APA format citation",
  "mla": "MLA format citation",
  "chicago": "Chicago format citation",
  "ieee": "IEEE format citation",
  "harvard": "Harvard format citation",
  "bibtex": "@article{...}"
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getRewritePrompt(text: string, style: string): string {
  return `${STRICT_JSON_REQUIREMENT}

Rewrite this text in ${style} style.
${ANTI_HALLUCINATION_RULES}

Original text:
${text}

Style: ${style}

Return JSON with:
{
  "rewritten": "Your rewritten text here"
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getChartExtractPrompt(text: string): string {
  return `${STRICT_JSON_REQUIREMENT}

Identify tables and figures mentioned in this text.
${ANTI_HALLUCINATION_RULES}

Text:
${text}

Return JSON with:
{
  "tables": [
    {
      "title": "Table title",
      "description": "What the table shows",
      "location": "Page or section reference"
    }
  ],
  "figures": [
    {
      "title": "Figure title",
      "description": "What the figure shows",
      "location": "Page or section reference"
    }
  ]
}
${JSON_ONLY_INSTRUCTION}`;
}

export function getDeepResearchPrompt(context: any): string {
  return `${STRICT_JSON_REQUIREMENT}

Generate a writing guide based ONLY on the provided context.
${ANTI_HALLUCINATION_RULES}

ADDITIONAL RULES:
* Generate a writing guide (Intro, Body sections, Conclusion, Related Topics) based ONLY on the provided context.
* This is NOT a full paper. Do NOT add facts not in the context.
* This is a writing guide only, not a paper.

Context:
${JSON.stringify(context, null, 2)}

Return JSON with:
{
  "intro": "Introduction paragraph guide based on the context",
  "body": [
    {
      "heading": "Section 1 Title",
      "text": "Guide for what to write in this section"
    },
    {
      "heading": "Section 2 Title",
      "text": "Guide for what to write in this section"
    },
    {
      "heading": "Section 3 Title",
      "text": "Guide for what to write in this section"
    }
  ],
  "conclusion": "Conclusion paragraph guide",
  "related_topics": ["Topic 1", "Topic 2", "Topic 3"]
}
${JSON_ONLY_INSTRUCTION}`;
}

/**
 * Generate a prompt for summarizing a search result paper
 * @param paper - Paper metadata with title and abstract
 * @param options - Optional configuration for prompt generation
 * @returns Formatted prompt string for AI to generate structured summary
 */
export function getSearchResultSummaryPrompt(
  paper: { title: string; abstract: string },
  options?: { model?: string }
): string {
  const basePrompt = `${STRICT_JSON_REQUIREMENT}

You are an expert research assistant specializing in academic literature analysis.
${ANTI_HALLUCINATION_RULES}

Paper Title: "${paper.title}"

Abstract: "${paper.abstract}"

Based on the title and abstract provided, analyze this paper and respond with ONLY a valid JSON object (no markdown, no code blocks, no additional text) in the following exact structure:

{
  "researchQuestion": "The core question the paper aims to answer.",
  "methodology": "The primary method used in the research.",
  "keyFindings": "The most important conclusions or results of the paper.",
  "aiConfidenceScore": "A numerical score (1-5) of how confident the AI is in this summary based on the provided abstract."
}

Guidelines for your analysis:
- For researchQuestion: Extract the main research question or hypothesis. If not explicitly stated, infer from the abstract. If unable to determine, return null.
- For methodology: Identify the research approach (e.g., "systematic review", "randomized controlled trial", "qualitative interviews", "computational modeling"). If unclear, return null.
- For keyFindings: Summarize the main results or conclusions in one clear sentence. If no findings present, return null.
- For aiConfidenceScore: Rate 1-5 where:
  * 1 = Very low confidence (abstract is vague or missing key information)
  * 2 = Low confidence (some information available but significant gaps)
  * 3 = Moderate confidence (adequate information for basic summary)
  * 4 = High confidence (clear abstract with most key elements)
  * 5 = Very high confidence (comprehensive abstract with all elements clearly stated)

CRITICAL: If any error occurs during analysis, return null for affected fields rather than guessing.

${JSON_ONLY_INSTRUCTION}`;

  return PromptFactory.createPrompt(basePrompt, options?.model || 'claude');
}

export const PDF_SUMMARY_CHUNK = `You are analyzing a chunk of text from an academic PDF document.
Your task is to create a concise, informative summary that captures the key points.

Chunk text:
{{chunkText}}

Provide your response in the following JSON format:
{
  "summary": "A clear, concise summary of the chunk (2-3 sentences)",
  "page": <page_number>,
  "offset_start": <start_offset>,
  "offset_end": <end_offset>
}

Note: The page number and offsets will be provided in the context. Focus on extracting the main ideas, key findings, methodologies, or arguments presented in this chunk.`;

export const PDF_SUMMARY_MERGE = `You are given multiple chunk summaries from an academic PDF document.
Your task is to merge them into a comprehensive overview.

Chunk summaries:
{{chunkSummaries}}

Provide your response in the following JSON format:
{
  "merged_summary": "A comprehensive summary that synthesizes all chunks into a coherent overview of the document (3-5 sentences)"
}

Focus on the document's main thesis, key findings, methodology, and conclusions.`;

/**
 * Prompt for extracting topic network from document text
 * Creates a knowledge graph structure with core theme and related sub-themes
 */
export const EXTRACT_TOPIC_NETWORK_PROMPT = `${STRICT_JSON_REQUIREMENT}

You are analyzing an academic document to create a topic network visualization.
${ANTI_HALLUCINATION_RULES}

Your task is to identify the central theme and related sub-themes from the given text.
The goal is to create a "knowledge graph" structure that models the paper's core concepts.

Text to analyze:
{{documentText}}

Requirements:
1. Identify ONE central theme that best represents the core topic of the document
2. Identify 3-5 related sub-themes that are directly connected to the core theme
3. Sub-themes should be specific concepts, methodologies, or findings from the document
4. Each theme should be concise (2-5 words maximum)
5. Use ONLY information present in the provided text

Return your response in this EXACT JSON format:
{
  "coreTheme": "The central topic of the paper",
  "subThemes": ["First sub-topic", "Second sub-topic", "Third sub-topic"]
}

Example response:
{
  "coreTheme": "Quantum Computing Applications",
  "subThemes": ["Cryptography Algorithms", "Error Correction", "Quantum Supremacy", "Hardware Limitations"]
}
${JSON_ONLY_INSTRUCTION}`;

/**
 * Prompt for AI-powered text rewriting with multiple modes
 * Supports paraphrase, expand, and summarize operations
 */
export const REWRITE_TEXT_PROMPT = `${STRICT_JSON_REQUIREMENT}

You are a professional writing assistant. Your task is to rewrite the given text according to the specified mode.
${ANTI_HALLUCINATION_RULES}

Text to rewrite:
{{text}}

Mode: {{mode}}

Instructions based on mode:
- paraphrase: Rewrite the text using different words while maintaining the exact same meaning and tone
- expand: Elaborate on the text by adding relevant details, examples, or explanations while preserving the core message
- summarize: Condense the text to its essential points, removing redundancy while keeping key information

CRITICAL: Respond ONLY with a JSON object in this exact structure:
{
  "rewrittenText": "Your rewritten version of the text"
}

${JSON_ONLY_INSTRUCTION}`;