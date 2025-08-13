// File: /lib/validation/passwordValidation.ts
// ============================================================================
// Password Validation Utilities
// ============================================================================

/**
 * Password strength scoring configuration
 */
interface PasswordStrength {
  score: number; // 0-4 (weak to very strong)
  feedback: string[];
  isValid: boolean;
}

/**
 * Validates password strength and provides feedback
 * @param password - The password to validate
 * @returns Password strength assessment with score and feedback
 */
export function validatePasswordStrength(password: string): PasswordStrength {
  const feedback: string[] = [];
  let score = 0;

  // Check length
  if (password.length < 6) {
    feedback.push('Password must be at least 6 characters long');
    return { score: 0, feedback, isValid: false };
  }
  
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;

  // Check for character variety
  if (/[a-z]/.test(password)) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  // Normalize score to 0-4 range
  score = Math.min(Math.floor(score * 0.67), 4);

  // Generate feedback based on score
  if (score === 0) {
    feedback.push('Very weak password');
  } else if (score === 1) {
    feedback.push('Weak password - add uppercase, numbers, or symbols');
  } else if (score === 2) {
    feedback.push('Fair password - consider adding more variety');
  } else if (score === 3) {
    feedback.push('Good password');
  } else {
    feedback.push('Strong password');
  }

  return {
    score,
    feedback,
    isValid: password.length >= 6
  };
}