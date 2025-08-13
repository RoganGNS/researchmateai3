// File: /providers/SupabaseAuthProvider.tsx
// ============================================================================
// Enterprise-Grade Supabase Authentication Provider
// ============================================================================

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { createPagesBrowserClient } from '@/lib/auth/browser';
import type { SupabaseClient, Session, User } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { logger } from '@/lib/utils/logger';

/**
 * Authentication state interface
 */
interface AuthState {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Authentication context interface
 */
interface AuthContextValue extends AuthState {
  supabaseClient: SupabaseClient<Database>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  clearError: () => void;
}

/**
 * Create authentication context
 */
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Custom hook to use authentication context
 * @throws Error if used outside of SupabaseAuthProvider
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within SupabaseAuthProvider');
  }
  return context;
}

/**
 * Props for SupabaseAuthProvider
 */
interface SupabaseAuthProviderProps {
  children: React.ReactNode;
  initialSession?: Session | null;
}

/**
 * Enterprise-grade Supabase authentication provider
 * Handles authentication state, session management, and security
 */
export function SupabaseAuthProvider({ 
  children, 
  initialSession = null 
}: SupabaseAuthProviderProps) {
  // Initialize Supabase client
  const [supabaseClient] = useState(() => createPagesBrowserClient());

  // Authentication state
  const [authState, setAuthState] = useState<AuthState>({
    session: initialSession,
    user: initialSession?.user || null,
    isLoading: !initialSession,
    error: null,
  });

  /**
   * Update authentication state
   */
  const updateAuthState = useCallback((
    updates: Partial<AuthState>
  ) => {
    setAuthState(prev => ({ ...prev, ...updates }));
  }, []);

  /**
   * Handle authentication state changes
   */
  useEffect(() => {
    let mounted = true;

    // Get initial session
    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabaseClient.auth.getSession();
        
        if (mounted) {
          if (error) {
            logger.error('Failed to get initial session', { error });
            updateAuthState({ 
              session: null, 
              user: null, 
              isLoading: false, 
              error 
            });
          } else {
            updateAuthState({ 
              session, 
              user: session?.user || null, 
              isLoading: false,
              error: null 
            });
          }
        }
      } catch (error) {
        if (mounted) {
          logger.error('Auth initialization error', { error });
          updateAuthState({ 
            session: null, 
            user: null, 
            isLoading: false, 
            error: error as Error 
          });
        }
      }
    };

    // Only initialize if we don't have an initial session
    if (!initialSession) {
      initializeAuth();
    }

    // Subscribe to auth state changes
    const { data: { subscription } } = supabaseClient.auth.onAuthStateChange(
      async (event, session) => {
        if (mounted) {
          logger.info('Auth state changed', { event, userId: session?.user?.id });
          
          updateAuthState({
            session,
            user: session?.user || null,
            isLoading: false,
            error: null,
          });

          // Handle specific auth events
          switch (event) {
            case 'SIGNED_IN':
              logger.info('User signed in', { userId: session?.user?.id });
              break;
            case 'SIGNED_OUT':
              logger.info('User signed out');
              break;
            case 'TOKEN_REFRESHED':
              logger.info('Token refreshed', { userId: session?.user?.id });
              break;
            case 'USER_UPDATED':
              logger.info('User updated', { userId: session?.user?.id });
              break;
            case 'PASSWORD_RECOVERY':
              logger.info('Password recovery initiated');
              break;
          }
        }
      }
    );

    // Cleanup
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabaseClient, initialSession, updateAuthState]);

  /**
   * Sign in with email and password
   */
  const signIn = useCallback(async (email: string, password: string) => {
    updateAuthState({ isLoading: true, error: null });
    
    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        throw error;
      }

      if (!data.session) {
        throw new Error('No session returned after sign in');
      }

      logger.info('User signed in successfully', { 
        userId: data.session.user.id 
      });
    } catch (error) {
      logger.error('Sign in failed', { error, email });
      updateAuthState({ 
        isLoading: false, 
        error: error as Error 
      });
      throw error;
    }
  }, [supabaseClient, updateAuthState]);

  /**
   * Sign up with email and password
   */
  const signUp = useCallback(async (email: string, password: string) => {
    updateAuthState({ isLoading: true, error: null });
    
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        throw error;
      }

      logger.info('User signed up successfully', { 
        userId: data.user?.id 
      });
    } catch (error) {
      logger.error('Sign up failed', { error, email });
      updateAuthState({ 
        isLoading: false, 
        error: error as Error 
      });
      throw error;
    }
  }, [supabaseClient, updateAuthState]);

  /**
   * Sign out the current user
   */
  const signOut = useCallback(async () => {
    updateAuthState({ isLoading: true, error: null });
    
    try {
      const { error } = await supabaseClient.auth.signOut();
      
      if (error) {
        throw error;
      }

      logger.info('User signed out successfully');
    } catch (error) {
      logger.error('Sign out failed', { error });
      updateAuthState({ 
        isLoading: false, 
        error: error as Error 
      });
      throw error;
    }
  }, [supabaseClient, updateAuthState]);

  /**
   * Refresh the current session
   */
  const refreshSession = useCallback(async () => {
    try {
      const { data, error } = await supabaseClient.auth.refreshSession();
      
      if (error) {
        throw error;
      }

      if (data.session) {
        updateAuthState({
          session: data.session,
          user: data.session.user,
          error: null,
        });
      }

      logger.info('Session refreshed successfully');
    } catch (error) {
      logger.error('Session refresh failed', { error });
      updateAuthState({ 
        error: error as Error 
      });
      throw error;
    }
  }, [supabaseClient, updateAuthState]);

  /**
   * Clear authentication error
   */
  const clearError = useCallback(() => {
    updateAuthState({ error: null });
  }, [updateAuthState]);

  // Context value
  const value: AuthContextValue = {
    ...authState,
    supabaseClient,
    signIn,
    signUp,
    signOut,
    refreshSession,
    clearError,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * HOC to protect pages that require authentication
 */
export function withAuth<P extends object>(
  Component: React.ComponentType<P>
): React.ComponentType<P> {
  return function AuthenticatedComponent(props: P) {
    const { session, isLoading } = useAuth();
    const router = typeof window !== 'undefined' ? require('next/router').useRouter() : null;

    useEffect(() => {
      if (!isLoading && !session && router) {
        router.replace('/login');
      }
    }, [isLoading, session, router]);

    if (isLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      );
    }

    if (!session) {
      return null;
    }

    return <Component {...props} />;
  };
}