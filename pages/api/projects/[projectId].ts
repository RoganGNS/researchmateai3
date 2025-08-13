// File: /pages/api/projects/[projectId].ts
import { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';

/* ------------------------- inline server‑only types ------------------------ */
interface Project {
  id: string;
  name: string;
  description?: string;
  user_id: string;
  created_at: string;
  updated_at: string;
}

interface ProjectNode {
  id: string;
  project_id: string;
  user_id: string;
  type: string;
  position: { x: number; y: number };
  content: { text: string; [k: string]: any };
  created_at: string;
  updated_at: string;
}

interface ProjectEdge {
  id: string;
  project_id: string;
  user_id: string;
  source_node_id: string;
  target_node_id: string;
  created_at: string;
}
/* -------------------------------------------------------------------------- */

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
);

const ALLOWED_ORIGINS = (
  process.env.ALLOWED_ORIGIN || 'http://localhost:3000'
)
  .split(/[,;\s]+/)
  .filter(Boolean);

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  /** projectId 提前到函数最外层，方便 catch 里引用 */
  const { projectId } = req.query;

  const requestOrigin = req.headers.origin || '';
  const allowedOrigin = ALLOWED_ORIGINS.find((o) => o === requestOrigin);

  const setCorsHeaders = () => {
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
  };

  if (req.method === 'OPTIONS') {
    setCorsHeaders();
    return res.status(200).end();
  }

  if (req.method !== 'GET') {
    setCorsHeaders();
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    /* ------------- validate projectId ------------- */
    if (!projectId || Array.isArray(projectId)) {
      setCorsHeaders();
      return res.status(400).json({ error: 'Invalid project ID' });
    }

    /* ------------- authenticate ------------- */
    const authHeader = req.headers.authorization;
    const token =
      authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7)
        : req.cookies?.['sb-access-token'];

    if (!token) {
      setCorsHeaders();
      return res.status(401).json({ error: 'Authentication required' });
    }

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(token);

    if (authError || !authData?.user) {
      console.error('Auth error', { projectId, error: authError });
      setCorsHeaders();
      return res.status(401).json({ error: 'Invalid authentication' });
    }

    const user = authData.user;

    /* ------------- fetch project ------------- */
    const { data: project, error: projectError } = await supabaseAdmin
      .from('projects')
      .select('id, name, description, created_at, updated_at, user_id')
      .eq('id', projectId)
      .eq('user_id', user.id)
      .single();

    if (projectError || !project) {
      console.error('Project fetch error', {
        projectId,
        userId: user.id,
        error: projectError,
      });
      setCorsHeaders();
      return res.status(404).json({ error: 'Project not found' });
    }

    /* ------------- fetch nodes / edges in parallel ------------- */
    const [nodesResult, edgesResult] = await Promise.all([
      supabaseAdmin
        .from('project_nodes')
        .select(
          'id, project_id, user_id, type, position, content, created_at, updated_at'
        )
        .eq('project_id', projectId)
        .eq('user_id', user.id)
        .order('created_at', { ascending: true }),

      supabaseAdmin
        .from('project_edges')
        .select(
          'id, project_id, user_id, source_node_id, target_node_id, created_at'
        )
        .eq('project_id', projectId)
        .eq('user_id', user.id)
        .order('created_at', { ascending: true }),
    ]);

    if (nodesResult.error) {
      console.error('Nodes fetch error', {
        projectId,
        userId: user.id,
        error: nodesResult.error,
      });
      setCorsHeaders();
      return res.status(500).json({ error: 'Failed to fetch data' });
    }

    if (edgesResult.error) {
      console.error('Edges fetch error', {
        projectId,
        userId: user.id,
        error: edgesResult.error,
      });
      setCorsHeaders();
      return res.status(500).json({ error: 'Failed to fetch data' });
    }

    /* ------------- success response ------------- */
    setCorsHeaders();
    return res.status(200).json({
      project: project as Project,
      nodes: (nodesResult.data || []) as ProjectNode[],
      edges: (edgesResult.data || []) as ProjectEdge[],
    });
  } catch (error) {
    console.error('Unexpected error', { projectId, error });
    setCorsHeaders();
    return res.status(500).json({ error: 'Internal server error' });
  }
}
