// File: /pages/login.tsx
import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Loader2, Mail } from 'lucide-react';
import AuthForm from '../components/auth/AuthForm';
import { supabase } from '../lib/supabase/client';

const LoginPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const router = useRouter();

  const handleLogin = async (email: string, password: string) => {
    setLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        // Use the raw error message from Supabase
        setError(error.message || 'Failed to sign in. Please try again.');
      } else if (!data.session) {
        setError('Please confirm your email before logging in.');
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;

    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        setError(error.message || 'Failed to send reset email.');
      } else {
        setResetSent(true);
        setError(null);
      }
    } catch (err) {
      setError('Failed to send reset email. Please try again.');
    } finally {
      setResetLoading(false);
    }
  };

  const clearError = () => setError(null);

  if (showResetForm) {
    return (
      <>
        <Head>
          <title>Reset Password - ResearchMateAI</title>
        </Head>

        <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
          <div className="sm:mx-auto sm:w-full sm:max-w-md">
            <div className="text-center">
              <h1 className="text-3xl font-bold text-gray-900">Reset Password</h1>
              <p className="mt-2 text-sm text-gray-600">
                Enter your email to receive a password reset link
              </p>
            </div>

            <div className="mt-8 bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
              {resetSent ? (
                <div className="text-center">
                  <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 mb-4">
                    <Mail className="h-6 w-6 text-green-600" />
                  </div>
                  <h2 className="text-lg font-semibold text-gray-900 mb-2">
                    Reset Link Sent!
                  </h2>
                  <p className="text-sm text-gray-600 mb-6">
                    Check your email for a password reset link.
                  </p>
                  <button
                    onClick={() => setShowResetForm(false)}
                    className="text-indigo-600 hover:text-indigo-500 font-medium text-sm"
                  >
                    Back to Login
                  </button>
                </div>
              ) : (
                <>
                  <form onSubmit={handlePasswordReset} className="space-y-6">
                    <div>
                      <label htmlFor="reset-email" className="block text-sm font-medium text-gray-700 mb-2">
                        Email Address
                      </label>
                      <input
                        id="reset-email"
                        type="email"
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        required
                        disabled={resetLoading}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-lg
                                 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500
                                 disabled:bg-gray-50 disabled:text-gray-500"
                        placeholder="Enter your email"
                      />
                    </div>

                    {error && (
                      <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                        <p className="text-sm text-red-600">{error}</p>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={resetLoading || !resetEmail.trim()}
                      className="w-full flex justify-center items-center px-4 py-2 border border-transparent
                               rounded-lg shadow-sm text-sm font-medium text-white bg-indigo-600
                               hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 
                               focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {resetLoading ? (
                        <>
                          <Loader2 className="animate-spin h-4 w-4 mr-2" />
                          Sending...
                        </>
                      ) : (
                        'Send Reset Link'
                      )}
                    </button>
                  </form>

                  <div className="mt-6 text-center">
                    <button
                      onClick={() => setShowResetForm(false)}
                      className="text-indigo-600 hover:text-indigo-500 font-medium text-sm"
                    >
                      Back to Login
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Head>
        <title>Login - ResearchMateAI</title>
        <meta name="description" content="Sign in to your ResearchMateAI account" />
      </Head>

      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-gray-900">Welcome Back</h1>
            <p className="mt-2 text-sm text-gray-600">
              Sign in to your ResearchMateAI account
            </p>
          </div>

          <div className="mt-8 bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
            <AuthForm
              mode="login"
              onSubmit={handleLogin}
              loading={loading}
              error={error}
              onErrorClear={clearError}
            />

            <div className="mt-6 text-center space-y-4">
              <button
                onClick={() => setShowResetForm(true)}
                className="text-sm text-indigo-600 hover:text-indigo-500 font-medium"
              >
                Forgot your password?
              </button>
              
              <p className="text-sm text-gray-600">
                Don&apos;t have an account?{' '}
                <Link
                  href="/register"
                  className="font-medium text-indigo-600 hover:text-indigo-500 transition-colors"
                >
                  Sign up
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default LoginPage;