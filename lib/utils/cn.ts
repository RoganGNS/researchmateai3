// File: /lib/utils/cn.ts
// ============================================================================
// Centralized Utility for Class Name Management
// ============================================================================

import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

/**
 * Combines class names using clsx and merges Tailwind CSS classes intelligently
 * @param inputs - Class values to combine
 * @returns Merged class string with proper Tailwind precedence
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}