// File: /pages/api/projects/create.ts
// ============================================

import type { NextApiRequest, NextApiResponse } from 'next';
import supabaseAdmin from '@/lib/supabase/admin';
import type { Project } from '@/lib/types';

interface CreateProjectRequest {
  name: string;
}

interface ApiResponse {
  project?: Project;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Get the JWT from the Authorization header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization header' });
    }

    const jwt = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify the JWT and get the user
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(jwt);

    if (authError || !user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Validate request body
    const { name } = req.body as CreateProjectRequest;
    
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Project name is required and must be a non-empty string' });
    }

    // Insert new project
    const { data, error: insertError } = await supabaseAdmin
      .from('projects')
      .insert({
        name: name.trim(),
        user_id: user.id
      })
      .select()
      .single();

    if (insertError || !data) {
      console.error('Error creating project:', insertError);
      return res.status(500).json({ error: 'Failed to create project' });
    }

    return res.status(201).json({ project: data as Project });
  } catch (error) {
    console.error('API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}