// File: /lib/auth/jwt.ts

import jwt from 'jsonwebtoken';

// Constants for algorithm consistency
const ALGORITHM = 'HS256' as const; // Use only one algorithm to prevent confusion attacks
const DEFAULT_EXPIRES_IN = '1h';
const REFRESH_WINDOW = '7d'; // Max time to refresh an expired token

// Custom error classes for better error handling
export class JWTConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JWTConfigError';
  }
}

export class JWTVerificationError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'JWTVerificationError';
  }
}

// Type definitions
export interface JWTPayload {
  sub: string;
  aud?: string | string[];
  iss?: string;
  exp?: number;
  iat?: number;
  nbf?: number;
  jti?: string;
  [key: string]: any;
}

// Result types with discriminated union for type safety
export type VerifySuccess = { valid: true; payload: JWTPayload };
export type VerifyFailure = { valid: false; error: string; code: string };
export type VerifyResult = VerifySuccess | VerifyFailure;

// Environment variable validation (should be called at app startup)
export function validateJWTConfig(): void {
  const secret = process.env.JWT_SECRET;
  const issuer = process.env.JWT_ISSUER;
  const audience = process.env.JWT_AUDIENCE;
  
  if (!secret) {
    throw new JWTConfigError('JWT_SECRET environment variable is required');
  }
  
  if (secret.length < 32) {
    throw new JWTConfigError('JWT_SECRET must be at least 32 characters long');
  }
  
  if (!issuer) {
    throw new JWTConfigError('JWT_ISSUER environment variable is required');
  }
  
  if (!audience) {
    throw new JWTConfigError('JWT_AUDIENCE environment variable is required');
  }
}

// Get JWT secret with validation
function getJWTSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new JWTConfigError('JWT_SECRET not configured');
  }
  return secret;
}

/**
 * Verify and decode a JWT token
 * @param token - The JWT token to verify
 * @param options - Additional verification options
 * @returns Discriminated union of success or failure
 */
export function verifyAndDecodeJWT(
  token: string,
  options?: {
    audience?: string | string[];
    issuer?: string;
    ignoreExpiration?: boolean; // Only for refresh scenarios
  }
): VerifyResult {
  try {
    const secret = getJWTSecret();
    
    // Build verify options with strict algorithm enforcement
    const verifyOptions: any = {
      algorithms: [ALGORITHM],
      complete: false,
    };
    
    // Add optional parameters only if defined
    const audience = options?.audience || process.env.JWT_AUDIENCE;
    const issuer = options?.issuer || process.env.JWT_ISSUER;
    
    if (audience !== undefined) {
      verifyOptions.audience = audience;
    }
    
    if (issuer !== undefined) {
      verifyOptions.issuer = issuer;
    }
    
    if (options?.ignoreExpiration === true) {
      verifyOptions.ignoreExpiration = true;
    }
    
    // Verify the token
    const decoded = jwt.verify(token, secret, verifyOptions as jwt.VerifyOptions);
    
    // Ensure decoded is an object
    if (!decoded || typeof decoded === 'string') {
      return { valid: false, error: 'Invalid token format', code: 'INVALID_FORMAT' };
    }
    
    return { valid: true, payload: decoded as JWTPayload };
  } catch (error: any) {
    if (error?.name === 'TokenExpiredError') {
      return { valid: false, error: 'Token expired', code: 'TOKEN_EXPIRED' };
    } else if (error?.name === 'JsonWebTokenError') {
      return { valid: false, error: 'Invalid token', code: 'INVALID_TOKEN' };
    } else if (error?.name === 'NotBeforeError') {
      return { valid: false, error: 'Token not active yet', code: 'TOKEN_NOT_ACTIVE' };
    }
    
    return { 
      valid: false, 
      error: 'Token verification failed', 
      code: 'VERIFICATION_FAILED' 
    };
  }
}

/**
 * Create a signed JWT token
 * @param payload - Token payload (without exp, iat)
 * @param expiresIn - Token expiration time
 * @returns The signed JWT token
 * @throws {JWTConfigError} If JWT secret is not configured
 */
export function createJWT(
  payload: Omit<JWTPayload, 'iat' | 'exp'>,
  expiresIn: string | number = DEFAULT_EXPIRES_IN
): string {
  const secret = getJWTSecret();
  
  // Extract iss and aud to use in options
  const { iss, aud, ...cleanPayload } = payload;
  
  // Build sign options
  const signOptions: any = {
    algorithm: ALGORITHM,
    expiresIn: expiresIn,
  };
  
  // Add issuer if provided or use default
  const issuer = iss || process.env.JWT_ISSUER;
  if (issuer !== undefined) {
    signOptions.issuer = issuer;
  }
  
  // Add audience if provided or use default
  const audience = aud || process.env.JWT_AUDIENCE;
  if (audience !== undefined) {
    signOptions.audience = audience;
  }
  
  return jwt.sign(cleanPayload, secret, signOptions as jwt.SignOptions);
}

/**
 * Decode JWT without verification - UNSAFE for authentication
 * @warning This function does NOT verify the token signature.
 * Only use for display purposes, NEVER for authorization decisions.
 * @param token - The JWT token to decode
 * @returns The decoded payload or null if invalid
 */
export function unsafeDecodeJWT(token: string): JWTPayload | null {
  try {
    const decoded = jwt.decode(token, { complete: false });
    if (!decoded || typeof decoded === 'string') {
      return null;
    }
    return decoded as JWTPayload;
  } catch {
    return null;
  }
}

/**
 * Check if a token is expired without full verification
 * @warning This uses unsafeDecodeJWT internally. Do not use for security decisions.
 * @param token - The JWT token to check
 * @returns Object indicating if token is expired, invalid, or valid
 */
export function checkTokenExpiration(token: string): {
  status: 'expired' | 'invalid' | 'valid';
  expiresAt?: Date;
} {
  const decoded = unsafeDecodeJWT(token);
  
  if (!decoded) {
    return { status: 'invalid' };
  }
  
  if (!decoded.exp) {
    return { status: 'valid' }; // No expiration set
  }
  
  const expiresAt = new Date(decoded.exp * 1000);
  const isExpired = decoded.exp < Math.floor(Date.now() / 1000);
  
  return {
    status: isExpired ? 'expired' : 'valid',
    expiresAt,
  };
}

/**
 * Refresh a JWT token
 * @param token - The token to refresh (can be expired within refresh window)
 * @param newExpiresIn - New expiration time
 * @returns New token or null if refresh failed
 */
export function refreshJWT(
  token: string,
  newExpiresIn: string | number = DEFAULT_EXPIRES_IN
): string | null {
  try {
    // First try to verify normally
    let result = verifyAndDecodeJWT(token);
    
    // If expired, check if within refresh window
    if (!result.valid && result.code === 'TOKEN_EXPIRED') {
      result = verifyAndDecodeJWT(token, { ignoreExpiration: true });
      
      if (result.valid && result.payload.exp) {
        const expiredAt = new Date(result.payload.exp * 1000);
        const refreshWindowEnd = new Date(expiredAt.getTime() + parseDuration(REFRESH_WINDOW));
        
        if (new Date() > refreshWindowEnd) {
          return null; // Outside refresh window
        }
      }
    }
    
    if (!result.valid) {
      return null;
    }
    
    // Create new token preserving all claims except controlled ones
    const { exp, iat, ...preservedClaims } = result.payload;
    
    return createJWT(preservedClaims, newExpiresIn);
  } catch (error) {
    console.error('Token refresh failed:', error);
    return null;
  }
}

/**
 * Extract user ID from a verified token
 * @param token - The JWT token
 * @returns User ID or null if verification fails
 */
export function getUserIdFromToken(token: string): string | null {
  const result = verifyAndDecodeJWT(token);
  return result.valid ? result.payload.sub : null;
}

// Helper function to parse duration strings
function parseDuration(duration: string): number {
  const units: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }
  
  const [, value, unit] = match;
  return parseInt(value, 10) * units[unit];
}

// Type guard for success result
export function isVerifySuccess(result: VerifyResult): result is VerifySuccess {
  return result.valid === true;
}

// Type guard for failure result
export function isVerifyFailure(result: VerifyResult): result is VerifyFailure {
  return result.valid === false;
}