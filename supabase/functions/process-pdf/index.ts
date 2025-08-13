// File: /supabase/functions/process-pdf/index.ts
// ========================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Type definitions
interface RequestBody {
  uploadId: string
}

interface ResponseBody {
  success?: boolean
  error?: string
  timestamp?: string
  requestId?: string
}

// Constants
const REQUIRED_ENV_VARS = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'APP_URL',
  'INTERNAL_API_SECRET'
] as const

// Helper functions
function validateEnvironmentVariables(): Record<string, string> {
  const env: Record<string, string> = {}
  const missing: string[] = []

  for (const varName of REQUIRED_ENV_VARS) {
    const value = Deno.env.get(varName)
    if (!value) {
      missing.push(varName)
    } else {
      env[varName] = value
    }
  }

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
  }

  return env
}

function generateRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
}

function isValidUploadId(uploadId: unknown): uploadId is string {
  return typeof uploadId === 'string' && 
         uploadId.length > 0 && 
         uploadId.length < 256 &&
         /^[a-zA-Z0-9_-]+$/.test(uploadId)
}

function createErrorResponse(error: unknown, requestId: string, status: number = 500): Response {
  let errorMessage = 'An unexpected error occurred'
  
  if (error instanceof Error) {
    errorMessage = error.message
  } else if (typeof error === 'string') {
    errorMessage = error
  }

  // Log error for monitoring (in production, use proper logging service)
  console.error(`[${requestId}] Error:`, error)

  const responseBody: ResponseBody = {
    success: false,
    error: errorMessage,
    timestamp: new Date().toISOString(),
    requestId
  }

  return new Response(
    JSON.stringify(responseBody),
    { 
      status,
      headers: { 
        'Content-Type': 'application/json',
        'X-Request-ID': requestId
      }
    }
  )
}

function createSuccessResponse(data: ResponseBody, requestId: string): Response {
  return new Response(
    JSON.stringify({
      ...data,
      timestamp: new Date().toISOString(),
      requestId
    }),
    { 
      headers: { 
        'Content-Type': 'application/json',
        'X-Request-ID': requestId
      }
    }
  )
}

// Main handler
serve(async (req: Request): Promise<Response> => {
  const requestId = generateRequestId()
  
  try {
    // Validate HTTP method
    if (req.method !== 'POST') {
      return createErrorResponse(
        `Method ${req.method} not allowed`,
        requestId,
        405
      )
    }

    // Validate environment variables
    const env = validateEnvironmentVariables()

    // Parse and validate request body
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return createErrorResponse(
        'Invalid JSON in request body',
        requestId,
        400
      )
    }

    // Type guard and validation
    if (!body || typeof body !== 'object' || !('uploadId' in body)) {
      return createErrorResponse(
        'Missing required field: uploadId',
        requestId,
        400
      )
    }

    const { uploadId } = body as RequestBody

    if (!isValidUploadId(uploadId)) {
      return createErrorResponse(
        'Invalid uploadId format',
        requestId,
        400
      )
    }

    // Initialize Supabase client with validated environment variables
    const supabase = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY
    )

    // Call processing endpoint with timeout
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000) // 30 second timeout

    try {
      const response = await fetch(`${env.APP_URL}/api/process-pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-secret': env.INTERNAL_API_SECRET,
          'X-Request-ID': requestId,
          'X-Upload-ID': uploadId
        },
        body: JSON.stringify({ uploadId }),
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      // Check response status
      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error')
        return createErrorResponse(
          `Processing failed: ${response.status} - ${errorText}`,
          requestId,
          response.status
        )
      }

      // Return success response
      return createSuccessResponse(
        { success: true },
        requestId
      )

    } catch (fetchError) {
      clearTimeout(timeoutId)
      
      if (fetchError instanceof Error && fetchError.name === 'AbortError') {
        return createErrorResponse(
          'Request timeout - processing took too long',
          requestId,
          504
        )
      }
      
      throw fetchError
    }

  } catch (error) {
    return createErrorResponse(error, requestId)
  }
})