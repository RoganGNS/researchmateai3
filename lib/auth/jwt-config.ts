// File: /lib/auth/jwt-config.ts

import { validateJWTConfig } from './jwt';

/**
 * Validates all JWT-related environment variables at startup
 * This should be called once when the application starts
 */
export function validateAuthConfiguration(): void {
  console.log('[Auth] Validating JWT configuration...');
  
  try {
    // Validate JWT configuration
    validateJWTConfig();
    
    // Additional auth-related validations can go here
    // For example: OAuth configs, API keys, etc.
    
    console.log('[Auth] JWT configuration validated successfully');
  } catch (error) {
    console.error('[Auth] Configuration validation failed:', error);
    
    // In production, we should fail fast
    if (process.env.NODE_ENV === 'production') {
      process.exit(1);
    }
    
    // In development, throw to make it obvious
    throw error;
  }
}

// Example usage in app initialization (e.g., in _app.tsx or server startup)
/*
// File: /pages/_app.tsx or /lib/init.ts

import { validateAuthConfiguration } from '@/lib/auth/jwt-config';

// Run validation once on app start
if (typeof window === 'undefined') { // Server-side only
  validateAuthConfiguration();
}
*/