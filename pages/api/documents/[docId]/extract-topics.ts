// File: /pages/api/documents/[docId]/extract-topics.ts
// ============================================================================

import { NextApiRequest, NextApiResponse } from 'next';
import { createServerSupabaseClient } from '@supabase/auth-helpers-nextjs';
import { claudeClient } from '@/lib/claudeClient';
import { EXTRACT_TOPIC_NETWORK_PROMPT } from '@/lib/prompts';
import { z } from 'zod';

// Response validation schema
const TopicNetworkSchema = z.object({
  coreTheme: z.string().min(1).max(100),
  subThemes: z.array(z.string().min(1).max(100)).min(3).max(5)
});

type TopicNetworkResponse = z.infer<typeof TopicNetworkSchema>;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { docId } = req.query;
  
  if (!docId || typeof docId !== 'string') {
    return res.status(400).json({ error: 'Invalid document ID' });
  }

  try {
    // Create authenticated Supabase client
    const supabase = createServerSupabaseClient({ req, res });
    
    // Check authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Retrieve document and verify ownership
    const { data: document, error: docError } = await supabase
      .from('pdf_documents')
      .select('id, user_id, analysis_result')
      .eq('id', docId)
      .single();

    if (docError || !document) {
      console.error('[extract-topics] Document not found:', docError);
      return res.status(404).json({ error: 'Document not found' });
    }

    // Verify user owns this document
    if (document.user_id !== user.id) {
      console.warn('[extract-topics] Unauthorized access attempt:', {
        userId: user.id,
        documentOwnerId: document.user_id,
        documentId: docId
      });
      return res.status(403).json({ error: 'Access denied' });
    }

    // Extract text from analysis_result
    const analysisResult = document.analysis_result as any;
    const documentText = analysisResult?.summary || analysisResult?.abstract || analysisResult?.text;

    if (!documentText) {
      return res.status(400).json({ 
        error: 'No text available for analysis. Please analyze the document first.' 
      });
    }

    // Prepare prompt
    const prompt = EXTRACT_TOPIC_NETWORK_PROMPT.replace('{{documentText}}', documentText);

    // Call AI to extract topics
    const aiResponse = await claudeClient.messages.create({
      model: 'claude-3-sonnet-20240229',
      max_tokens: 500,
      temperature: 0.3, // Lower temperature for more focused extraction
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    // Extract JSON from response
    const responseText = aiResponse.content[0].type === 'text' 
      ? aiResponse.content[0].text 
      : '';

    let topicNetwork: TopicNetworkResponse;
    
    try {
      // Parse and validate response
      const parsed = JSON.parse(responseText);
      topicNetwork = TopicNetworkSchema.parse(parsed);
    } catch (parseError) {
      console.error('[extract-topics] AI response parsing failed:', {
        docId,
        response: responseText,
        error: parseError
      });
      return res.status(500).json({ 
        error: 'Failed to parse AI response. Please try again.' 
      });
    }

    // Log successful extraction
    console.log('[extract-topics] Topics extracted successfully:', {
      docId,
      userId: user.id,
      coreTheme: topicNetwork.coreTheme,
      subThemesCount: topicNetwork.subThemes.length
    });

    // Return the topic network
    return res.status(200).json(topicNetwork);

  } catch (error) {
    console.error('[extract-topics] Unexpected error:', error);
    return res.status(500).json({ 
      error: 'An unexpected error occurred while extracting topics' 
    });
  }
}