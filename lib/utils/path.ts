// File: /lib/utils/path.ts
// ========================================

import { nanoid } from 'nanoid';
import path from 'path';

export function sanitizeFilename(filename: string, options?: {
  preserveUnicode?: boolean;
  maxLength?: number;
}): string {
  const { preserveUnicode = false, maxLength = 255 } = options || {};
  
  // Extract extension using Node's path module
  const ext = path.extname(filename);
  const basename = path.basename(filename, ext);
  
  // Sanitize basename
  let sanitized = basename;
  
  if (preserveUnicode) {
    // Keep Unicode but remove dangerous characters
    sanitized = sanitized.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  } else {
    // ASCII only - safer for cross-platform
    sanitized = sanitized.replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  
  // Remove multiple underscores
  sanitized = sanitized.replace(/_+/g, '_').trim();
  
  // Ensure non-empty
  if (!sanitized) {
    sanitized = 'file';
  }
  
  // Add timestamp and unique ID to prevent collisions
  const timestamp = Date.now();
  const uniqueId = nanoid(6);
  const finalName = `${sanitized}_${timestamp}_${uniqueId}`;
  
  // Respect max length (account for extension)
  const maxBasename = maxLength - ext.length - 1;
  const truncated = finalName.substring(0, maxBasename);
  
  return `${truncated}${ext}`;
}

export function createStoragePath(
  userId: string, 
  uploadId: string, 
  filename: string,
  options?: Parameters<typeof sanitizeFilename>[1]
): string {
  const sanitizedFilename = sanitizeFilename(filename, options);
  return `${userId}/${uploadId}/${sanitizedFilename}`;
}

// Validate storage path to prevent traversal
export function isValidStoragePath(path: string): boolean {
  // No path traversal
  if (path.includes('..') || path.includes('//')) {
    return false;
  }
  
  // Must match expected pattern
  const pattern = /^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/;
  return pattern.test(path);
}