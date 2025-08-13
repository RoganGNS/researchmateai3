// File: /lib/config/upload.ts
// ========================================

export const UPLOAD_CONFIG = {
  MAX_FILE_SIZE: 30 * 1024 * 1024, // 30MB
  ALLOWED_EXTENSIONS: ['.pdf'],
  SIGNED_URL_EXPIRY: 3600, // 1 hour
  POLLING_INTERVAL: 1500, // 1.5 seconds
  POLLING_TIMEOUT: 180000, // 3 minutes
  STORAGE_BUCKET: 'pdf-uploads',
} as const;

export const ERROR_MESSAGES = {
  FILE_TOO_LARGE: `File size must be less than ${UPLOAD_CONFIG.MAX_FILE_SIZE / 1024 / 1024}MB`,
  INVALID_FILE_TYPE: 'Only PDF files are allowed',
  UPLOAD_TIMEOUT: 'Upload timeout. Please try again.',
  PROCESSING_TIMEOUT: 'Processing is taking longer than expected. Please check back later.',
} as const;