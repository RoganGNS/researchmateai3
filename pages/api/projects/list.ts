// File: /pages/api/projects/list.ts
// ============================================

import type { NextApiRequest, NextApiResponse } from 'next';
import supabaseAdmin from '@/lib/supabase/admin';
import type { Project } from '@/lib/types';

interface ApiResponse {
  projects?: Project[];
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Only allow GET requests
  if (req.method !== 'GET') {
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

    // Fetch all projects for the authenticated user
    const { data: projects, error: fetchError } = await supabaseAdmin
      .from('projects')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      console.error('Error fetching projects:', fetchError);
      return res.status(500).json({ error: 'Failed to fetch projects' });
    }

    // Type assertion to ensure projects matches Project[] type
    return res.status(200).json({ projects: (projects || []) as Project[] });
  } catch (error) {
    console.error('API error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}