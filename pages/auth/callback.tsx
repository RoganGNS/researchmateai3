// File: /pages/auth/callback.tsx
// ============================================================================
// Auth Callback Page for Supabase Authentication
// ============================================================================

import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/providers/SupabaseAuthProvider';

export default function AuthCallback() {
  const router = useRouter();
  const { supabaseClient } = useAuth();

  useEffect(() => {
    const handleAuthCallback = async () => {
      try {
        // Get the code from the URL
        const code = router.query.code as string;
        
        if (!code) {
          console.error('No code in callback URL');
          router.push('/login?error=no_code');
          return;
        }

        // Exchange the code for a session
        const { data, error } = await supabaseClient.auth.exchangeCodeForSession(code);

        if (error) {
          console.error('Auth callback error:', error);
          router.push('/login?error=auth_callback_failed');
          return;
        }

        // Redirect to dashboard on success
        router.push('/dashboard');
      } catch (error) {
        console.error('Unexpected auth callback error:', error);
        router.push('/login?error=unexpected_error');
      }
    };

    // Only run if we're on the client and have router query
    if (router.isReady) {
      handleAuthCallback();
    }
  }, [router.isReady, router.query, router, supabaseClient]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Completing authentication...</p>
      </div>
    </div>
  );
}