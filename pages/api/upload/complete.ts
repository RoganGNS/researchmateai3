// File: /pages/api/upload/complete.ts
// ========================================

import type { NextApiRequest, NextApiResponse } from 'next';
import { nanoid } from 'nanoid';
import { ApiResponse } from '@/lib/types/api';
import { completeUploadSchema } from '@/lib/validation/upload';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { z } from 'zod';

interface CompleteResponse {
  status: 'success';
  message: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse<CompleteResponse>>
) {
  const requestId = req.headers['x-request-id'] as string || nanoid();
  
  if (req.method !== 'POST') {
    return res.status(405).json({ 
      error: 'Method not allowed',
      meta: { request_id: requestId }
    });
  }

  try {
    const { uploadId } = completeUploadSchema.parse(req.body);
    const supabaseAdmin = getSupabaseAdmin();

    // Get upload record
    const { data: uploadJob, error: fetchError } = await supabaseAdmin
      .from('upload_jobs')
      .select('*')
      .eq('id', uploadId)
      .single();

    if (fetchError || !uploadJob) {
      return res.status(404).json({ 
        error: 'Upload job not found',
        meta: { request_id: requestId }
      });
    }

    if (uploadJob.status !== 'initialized') {
      return res.status(400).json({ 
        error: `Invalid upload status: ${uploadJob.status}`,
        meta: { request_id: requestId }
      });
    }

    // Verify file exists using signed URL
    try {
      const { data: urlData, error: urlError } = await supabaseAdmin
        .storage
        .from('pdf-uploads')
        .createSignedUrl(uploadJob.storage_path, 60);
      
      if (urlError || !urlData) {
        throw new Error('File verification failed');
      }
      
      // Optional: HEAD request to verify file exists
      const headResponse = await fetch(urlData.signedUrl, { method: 'HEAD' });
      if (!headResponse.ok) {
        throw new Error('File not accessible');
      }
    } catch (error) {
      return res.status(400).json({ 
        error: 'File not found in storage',
        meta: { request_id: requestId }
      });
    }

    // Update status to queued
    const { error: updateError } = await supabaseAdmin
      .from('upload_jobs')
      .update({
        status: 'queued',
        progress_pct: 10,
        updated_at: new Date().toISOString()
      })
      .eq('id', uploadId);

    if (updateError) {
      return res.status(500).json({ 
        error: 'Failed to update upload status',
        meta: { request_id: requestId }
      });
    }

    // Trigger processing via Supabase Edge Function in production
    if (process.env.NODE_ENV === 'production' && process.env.SUPABASE_FUNCTIONS_URL) {
      try {
        await supabaseAdmin.functions.invoke('process-pdf', {
          body: { uploadId }
        });
      } catch (error) {
        // Log but don't fail the request
        console.error('Failed to invoke edge function:', error);
      }
    } else {
      // Development: direct API call
      const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || `http://${req.headers.host}`;
      fetch(`${baseUrl}/api/process-pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-secret': process.env.INTERNAL_API_SECRET || 'development-secret',
          'x-request-id': requestId
        },
        body: JSON.stringify({ uploadId })
      }).catch(async (error) => {
        // Log error to upload job
        await supabaseAdmin
          .from('upload_jobs')
          .update({
            status: 'error',
            error_message: `Failed to trigger processing: ${error.message}`,
            progress_pct: 100,
            updated_at: new Date().toISOString()
          })
          .eq('id', uploadId);
      });
    }

    return res.status(200).json({
      data: {
        status: 'success',
        message: 'Upload completed successfully'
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