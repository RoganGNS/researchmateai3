// File: /components/auth/AuthForm.tsx
import React, { useState } from 'react';
import { Loader2, Mail, Lock, Eye, EyeOff } from 'lucide-react';

interface AuthFormProps {
  mode: 'login' | 'register';
  onSubmit: (email: string, password: string) => void;
  loading: boolean;
  error: string | null;
  onErrorClear?: () => void;
}

// Simple password strength checker
interface PasswordStrength {
  score: number;
  feedback: string[];
  isValid: boolean;
}

const checkPasswordStrength = (password: string): PasswordStrength | null => {
  if (!password) return null;
  
  const feedback: string[] = [];
  let score = 0;
  
  // Length check
  if (password.length >= 6) score++;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  
  // Complexity checks
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score++;
    feedback.push('Contains mixed case');
  }
  if (/\d/.test(password)) {
    score++;
    feedback.push('Contains numbers');
  }
  if (/[^a-zA-Z0-9]/.test(password)) {
    score++;
    feedback.push('Contains special characters');
  }
  
  // Generate feedback
  if (password.length < 6) {
    feedback.push('Password must be at least 6 characters');
  } else if (password.length < 8) {
    feedback.push('Consider using a longer password');
  } else {
    feedback.push('Good password length');
  }
  
  // Normalize score to 0-4 range
  score = Math.min(Math.floor(score * 0.67), 4);
  
  return {
    score,
    feedback,
    isValid: password.length >= 6
  };
};

const AuthForm: React.FC<AuthFormProps> = ({ 
  mode, 
  onSubmit, 
  loading, 
  error, 
  onErrorClear 
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    if (error && onErrorClear) {
      onErrorClear();
    }
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    if (error && onErrorClear) {
      onErrorClear();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();
    
    if (!Boolean(trimmedEmail) || !Boolean(trimmedPassword)) return;
    onSubmit(trimmedEmail, trimmedPassword);
  };

  const isValid = Boolean(email.trim()) && Boolean(password.trim());
  const isLogin = mode === 'login';
  const buttonText = isLogin ? 'Sign In' : 'Create Account';
  const loadingText = isLogin ? 'Signing in...' : 'Creating account...';
  
  const passwordStrength = mode === 'register' ? checkPasswordStrength(password) : null;

  return (
    <div className="w-full max-w-md mx-auto">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
            Email Address
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Mail className="h-5 w-5 text-gray-400" />
            </div>
            <input
              id="email"
              type="email"
              value={email}
              onChange={handleEmailChange}
              required
              disabled={loading}
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg
                       focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500
                       disabled:bg-gray-50 disabled:text-gray-500
                       transition-colors duration-200"
              placeholder="Enter your email"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
            Password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Lock className="h-5 w-5 text-gray-400" />
            </div>
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={handlePasswordChange}
              required
              disabled={loading}
              className="block w-full pl-10 pr-10 py-2 border border-gray-300 rounded-lg
                       focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500
                       disabled:bg-gray-50 disabled:text-gray-500
                       transition-colors duration-200"
              placeholder="Enter your password"
              {...(mode === 'register' ? { minLength: 6 } : {})}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5 text-gray-400" />
              ) : (
                <Eye className="h-5 w-5 text-gray-400" />
              )}
            </button>
          </div>
          
          {mode === 'register' && password && passwordStrength !== null && (
            <div className="mt-2 space-y-2">
              <div className="flex space-x-1">
                {[...Array(4)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-1 flex-1 rounded ${
                      i < passwordStrength.score
                        ? passwordStrength.score < 2
                          ? 'bg-red-500'
                          : passwordStrength.score < 3
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                        : 'bg-gray-200'
                    }`}
                  />
                ))}
              </div>
              <p className="text-xs text-gray-600">
                {passwordStrength.feedback[passwordStrength.feedback.length - 1]}
              </p>
            </div>
          )}
          
          {mode === 'register' && !password && (
            <p className="mt-1 text-xs text-gray-500">
              Password must be at least 6 characters long
            </p>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !isValid || (mode === 'register' && passwordStrength !== null && !passwordStrength.isValid)}
          className="w-full flex justify-center items-center px-4 py-2 border border-transparent
                   rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600
                   hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 
                   focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed
                   transition-colors duration-200"
        >
          {loading ? (
            <>
              <Loader2 className="animate-spin h-4 w-4 mr-2" />
              {loadingText}
            </>
          ) : (
            buttonText
          )}
        </button>
      </form>
    </div>
  );
};

export default AuthForm;