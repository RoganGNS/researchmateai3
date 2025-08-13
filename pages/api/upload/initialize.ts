// File: /pages/api/upload/initialize.ts
// ========================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { nanoid } from 'nanoid';
import { ApiResponse } from '@/lib/types/api';
import { initializeUploadSchema } from '@/lib/validation/upload';
import { createStoragePath } from '@/lib/utils/path';
import { verifyAndDecodeJWT } from '@/lib/auth/jwt';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { UPLOAD_CONFIG } from '@/lib/config/upload';
import { z } from 'zod';
import path from 'path';

interface InitializeResponse {
  signedUrl: string;
  uploadId: string;
  expiresAt: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse<InitializeResponse>>
) {
  const requestId = req.headers['x-request-id'] as string || nanoid();
  
  if (req.method !== 'POST') {
    return res.status(405).json({ 
      error: 'Method not allowed',
      meta: { request_id: requestId }
    });
  }

  try {
    // Validate request body
    const validatedBody = initializeUploadSchema.parse(req.body);
    const { filename, filesize } = validatedBody;

    // Extract and validate JWT
    let userId = 'anonymous';
    const authHeader = req.headers.authorization;
    
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const jwtResult = verifyAndDecodeJWT(token, {
        audience: process.env.JWT_AUDIENCE,
        issuer: process.env.JWT_ISSUER,
      });
      
      if (!jwtResult.valid) {
        return res.status(401).json({ 
          error: jwtResult.error || 'Invalid authentication token',
          meta: { request_id: requestId }
        });
      }
      
      userId = jwtResult.payload!.sub;
    }

    const supabaseAdmin = getSupabaseAdmin();
    const uploadId = nanoid();
    const timestamp = new Date().toISOString();
    const storagePath = createStoragePath(userId, uploadId, filename);
    
    // Create signed URL with proper expiry
    const { data: signedUrlData, error: signedUrlError } = await supabaseAdmin
      .storage
      .from(UPLOAD_CONFIG.STORAGE_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (signedUrlError || !signedUrlData) {
      return res.status(500).json({ 
        error: 'Failed to create upload URL',
        meta: { request_id: requestId }
      });
    }

    // Store both original and sanitized filenames
    const { error: dbError } = await supabaseAdmin
      .from('upload_jobs')
      .insert({
        id: uploadId,
        user_id: userId,
        filename: filename, // Original name for display
        storage_filename: path.basename(storagePath), // Sanitized name
        filesize,
        storage_path: storagePath,
        status: 'initialized',
        progress_pct: 0,
        request_id: requestId,
        created_at: timestamp,
        updated_at: timestamp
      });

    if (dbError) {
      return res.status(500).json({ 
        error: 'Failed to initialize upload',
        meta: { request_id: requestId }
      });
    }

    const expiresAt = new Date(Date.now() + UPLOAD_CONFIG.SIGNED_URL_EXPIRY * 1000).toISOString();

    return res.status(200).json({
      data: {
        signedUrl: signedUrlData.signedUrl,
        uploadId: uploadId,
        expiresAt
      },
      meta: {
        request_id: requestId
      }
    });

  } catch (error) {
    if (error instanceof z.ZodError) {
      // Fix: Use issues instead of errors
      const errorMessage = error.issues.length > 0 
        ? error.issues[0].message 
        : 'Validation failed';
        
      return res.status(400).json({ 
        error: errorMessage,
        meta: { request_id: requestId }
      });
    }
    return res.status(500).json({ 
      error: error instanceof Error ? error.message : 'Internal server error',
      meta: { request_id: requestId }
    });
  }
}