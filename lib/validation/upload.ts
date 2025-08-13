// File: /lib/validation/upload.ts
// ========================================

import { z } from 'zod';
import { UPLOAD_CONFIG, ERROR_MESSAGES } from '@/lib/config/upload';

// Shared schemas for frontend/backend consistency
export const initializeUploadSchema = z.object({
  filename: z.string()
    .min(1, 'Filename is required')
    .max(255, 'Filename too long')
    .refine(
      (val) => {
        const lastDotIndex = val.lastIndexOf('.');
        // Ensure there's a valid extension (not just ending with dot)
        if (lastDotIndex === -1 || lastDotIndex === val.length - 1) {
          return false;
        }
        const ext = val.substring(lastDotIndex).toLowerCase();
        // Fix: Use some method to avoid readonly array type issues
        return UPLOAD_CONFIG.ALLOWED_EXTENSIONS.some(allowed => allowed === ext);
      },
      ERROR_MESSAGES.INVALID_FILE_TYPE
    ),
  filesize: z.number()
    .positive('File size must be positive')
    .max(UPLOAD_CONFIG.MAX_FILE_SIZE, ERROR_MESSAGES.FILE_TOO_LARGE)
});

export const completeUploadSchema = z.object({
  uploadId: z.string()
    .min(1, 'Upload ID is required')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid upload ID format')
});

export const pollStatusSchema = z.object({
  id: z.string()
    .min(1, 'Upload ID is required')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid upload ID format')
});

export const processPdfSchema = z.object({
  uploadId: z.string()
    .min(1, 'Upload ID is required')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid upload ID format')
});

// Export types
export type InitializeUploadInput = z.infer<typeof initializeUploadSchema>;
export type CompleteUploadInput = z.infer<typeof completeUploadSchema>;
export type PollStatusInput = z.infer<typeof pollStatusSchema>;
export type ProcessPdfInput = z.infer<typeof processPdfSchema>;

// Validation helpers
export function validateFileClient(file: File): { 
  valid: boolean; 
  error?: string;
} {
  try {
    initializeUploadSchema.parse({
      filename: file.name,
      filesize: file.size
    });
    return { valid: true };
  } catch (error) {
    if (error instanceof z.ZodError) {
      // Fix: Use Zod's formatted error
      const formattedErrors = error.format();
      const errorMessage = error.issues.length > 0 
        ? error.issues[0].message 
        : 'Validation failed';
      
      return { 
        valid: false, 
        error: errorMessage 
      };
    }
    return { 
      valid: false, 
      error: 'Invalid file' 
    };
  }
}