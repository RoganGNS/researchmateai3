// File: /pages/register.tsx
import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { CheckCircle, Mail, Loader2 } from 'lucide-react';
import AuthForm from '../components/auth/AuthForm';
import { supabase } from '../lib/supabase/client';

const RegisterPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [email, setEmail] = useState('');

  const handleRegister = async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    setEmail(email);

    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        // Use the raw error message from Supabase
        setError(error.message || 'Failed to create account. Please try again.');
      } else {
        setSuccess(true);
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email) return;
    
    setResendLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      });
      
      if (error) {
        setError(error.message || 'Failed to resend confirmation email.');
      } else {
        setError(null);
        // Show temporary success message
        setTimeout(() => {
          setError('Confirmation email sent! Please check your inbox.');
        }, 100);
      }
    } catch (err) {
      setError('Failed to resend confirmation email. Please try again.');
    } finally {
      setResendLoading(false);
    }
  };

  const clearError = () => setError(null);

  return (
    <>
      <Head>
        <title>Create Account - ResearchMateAI</title>
        <meta name="description" content="Create your ResearchMateAI account" />
      </Head>

      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-gray-900">Create an Account</h1>
            <p className="mt-2 text-sm text-gray-600">
              Join ResearchMateAI to start analyzing your research papers
            </p>
          </div>

          <div className="mt-8 bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
            {success ? (
              <div className="text-center">
                <CheckCircle className="mx-auto h-12 w-12 text-green-500 mb-4" />
                <h2 className="text-lg font-semibold text-gray-900 mb-2">
                  Registration Successful!
                </h2>
                <p className="text-sm text-gray-600 mb-4">
                  Please check your email for a confirmation link to complete your account setup.
                </p>
                <p className="text-xs text-gray-500 mb-6">
                  You must click the confirmation link before you can log in.
                </p>
                
                <div className="space-y-4">
                  <button
                    onClick={handleResendConfirmation}
                    disabled={resendLoading}
                    className="inline-flex items-center px-3 py-2 border border-gray-300 shadow-sm text-sm leading-4 font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    {resendLoading ? (
                      <>
                        <Loader2 className="animate-spin h-4 w-4 mr-2" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Mail className="h-4 w-4 mr-2" />
                        Resend Confirmation
                      </>
                    )}
                  </button>
                  
                  <div className="text-center">
                    <Link
                      href="/login"
                      className="text-indigo-600 hover:text-indigo-500 font-medium text-sm"
                    >
                      Return to Login
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <AuthForm
                  mode="register"
                  onSubmit={handleRegister}
                  loading={loading}
                  error={error}
                  onErrorClear={clearError}
                />

                <div className="mt-6 text-center">
                  <p className="text-sm text-gray-600">
                    Already have an account?{' '}
                    <Link
                      href="/login"
                      className="font-medium text-indigo-600 hover:text-indigo-500 transition-colors"
                    >
                      Log in
                    </Link>
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default RegisterPage;