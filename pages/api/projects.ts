// File: /pages/api/projects.ts
// ============================================================================
// Projects API - Enterprise Secure Implementation
// ============================================================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { withApiHandler, validateRequestBody } from '@/lib/api/helpers';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { logger } from '@/lib/utils/logger';

// ============================================================================
// Types
// ============================================================================

interface Project {
  id: string;
  name: string;
  description?: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  version: number;
  locked?: boolean;
}

// ============================================================================
// Validation Schemas
// ============================================================================

const createProjectSchema = z.object({
  name: z.string()
    .min(1, 'Project name is required')
    .max(100, 'Project name too long')
    .trim(),
  description: z.string()
    .max(500, 'Description too long')
    .optional()
});

// ============================================================================
// Supabase Admin Client
// ============================================================================

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

// ============================================================================
// Handler Implementation
// ============================================================================

const handler = withApiHandler(
  async (req, res, { requestId, user }) => {
    // Handle GET request - List projects
    if (req.method === 'GET') {
      try {
        const { data: projects, error } = await supabaseAdmin
          .from('projects')
          .select('id, name, description, user_id, created_at, updated_at, version, locked')
          .eq('user_id', user.id)
          .order('updated_at', { ascending: false });

        if (error) {
          logger.error('Failed to fetch projects', {
            error,
            userId: user.id,
            requestId
          });
          return res.status(500).json({ 
            error: 'Failed to fetch projects',
            requestId 
          });
        }

        return res.status(200).json({ 
          projects: (projects || []) as Project[],
          count: projects?.length || 0
        });
      } catch (error) {
        logger.error('Unexpected error fetching projects', {
          error,
          userId: user.id,
          requestId
        });
        throw error; // Let the wrapper handle it
      }
    }

    // Handle POST request - Create project
    if (req.method === 'POST') {
      try {
        // Validate request body
        const { data: validatedData, error: validationError } = await validateRequestBody(
          req,
          createProjectSchema
        );
        
        if (validationError) {
          return res.status(400).json({ 
            error: 'Invalid request data',
            details: validationError.issues,
            requestId
          });
        }

        const { name, description } = validatedData;

        // Check for duplicate project names
        const { data: existingProjects } = await supabaseAdmin
          .from('projects')
          .select('id')
          .eq('user_id', user.id)
          .eq('name', name)
          .limit(1);

        if (existingProjects && existingProjects.length > 0) {
          return res.status(400).json({ 
            error: 'A project with this name already exists',
            requestId
          });
        }

        // Create new project
        const newProject = {
          id: nanoid(),
          name,
          description: description || null,
          user_id: user.id,
          version: 0,
          locked: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        const { data: project, error: insertError } = await supabaseAdmin
          .from('projects')
          .insert(newProject)
          .select()
          .single();

        if (insertError || !project) {
          logger.error('Failed to create project', {
            error: insertError,
            userId: user.id,
            requestId
          });
          return res.status(500).json({ 
            error: 'Failed to create project',
            requestId
          });
        }

        // Initialize empty canvas data
        const { error: canvasError } = await supabaseAdmin
          .from('project_canvas_data')
          .insert({
            project_id: project.id,
            user_id: user.id,
            nodes: [],
            edges: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          });

        if (canvasError) {
          logger.warn('Failed to initialize canvas data', {
            error: canvasError,
            projectId: project.id,
            requestId
          });
          // Don't fail the request, canvas can be initialized later
        }

        logger.info('Project created successfully', {
          projectId: project.id,
          userId: user.id,
          requestId
        });

        return res.status(201).json({ 
          project: project as Project,
          message: 'Project created successfully'
        });
      } catch (error) {
        logger.error('Unexpected error creating project', {
          error,
          userId: user.id,
          requestId
        });
        throw error; // Let the wrapper handle it
      }
    }

    // Method not allowed (shouldn't reach here due to wrapper)
    return res.status(405).json({ 
      error: 'Method not allowed',
      requestId 
    });
  },
  {
    requireAuth: true,
    allowedMethods: ['GET', 'POST']
  }
);

export default handler;