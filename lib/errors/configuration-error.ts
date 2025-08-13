// File: /lib/errors/configuration-error.ts
// Shared error class for configuration issues

/**
 * Custom error class for configuration-related errors
 * Used by both browser and server configuration modules
 */
export class ConfigurationError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'ConfigurationError';
    
    // Maintains proper stack trace in V8
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ConfigurationError);
    }
  }
}