//File: /pages/_app.tsx
// ============================================================================
// Enterprise Application Root Component
// ============================================================================

import '@/styles/globals.css';
import type { AppProps } from 'next/app';
import type { NextPage } from 'next';
import type { ReactElement, ReactNode } from 'react';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, MutationCache, QueryCache } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { SupabaseAuthProvider } from '@/providers/SupabaseAuthProvider';
import AppLayout from '@/components/layout/AppLayout';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { logger } from '@/lib/utils/logger';

// Optional imports - will use fallbacks if not available
let CACHE_CONFIG: any;
let shouldRetryQuery: any;
let getRetryDelay: any;

try {
  const cacheConfigModule = require('@/lib/constants/cacheConfig');
  CACHE_CONFIG = cacheConfigModule.CACHE_CONFIG;
  shouldRetryQuery = cacheConfigModule.shouldRetryQuery;
  getRetryDelay = cacheConfigModule.getRetryDelay;
} catch (e) {
  // Use defaults if cacheConfig doesn't exist
  CACHE_CONFIG = {
    DEFAULT_STALE_TIME: 1000 * 60 * 5, // 5 minutes
    DEFAULT_GC_TIME: 1000 * 60 * 10, // 10 minutes
  };
}

// Extended page type with layout support
export type NextPageWithLayout<P = {}, IP = P> = NextPage<P, IP> & {
  getLayout?: (page: ReactElement) => ReactNode;
  requireAuth?: boolean;
};

// Extended app props type
type AppPropsWithLayout = AppProps & {
  Component: NextPageWithLayout;
};

// Routes that should not use the app layout
const EXCLUDED_ROUTES = [
  '/login',
  '/register', 
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/404',
  '/500',
  '/_error'
];

// Routes that don't require authentication
const PUBLIC_ROUTES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/404',
  '/500',
  '/_error',
  '/api',
];

/**
 * Create QueryClient with enterprise-grade configuration
 * Uses your existing cache configuration from constants
 */
function createQueryClient() {
  // Create mutation cache with error handler
  const mutationCache = new MutationCache({
    onError: (error: any) => {
      logger.error('Mutation error', {
        error: error?.message || 'Unknown mutation error',
        code: error?.code,
        details: error?.details,
      });
    },
  });

  // Create query cache with error handler
  const queryCache = new QueryCache({
    onError: (error: any) => {
      logger.error('Query error', {
        error: error?.message || 'Unknown query error',
        code: error?.code,
        details: error?.details,
      });
    },
  });

  return new QueryClient({
    mutationCache,
    queryCache,
    defaultOptions: {
      queries: {
        // Use your existing cache config with fallback values
        staleTime: CACHE_CONFIG?.DEFAULT_STALE_TIME || 1000 * 60 * 5, // 5 minutes fallback
        gcTime: CACHE_CONFIG?.DEFAULT_GC_TIME || 1000 * 60 * 10, // 10 minutes fallback
        // Use your existing retry logic
        retry: shouldRetryQuery || ((failureCount: number, error: any) => {
          // Don't retry on 4xx errors
          if (error?.status >= 400 && error?.status < 500) {
            return false;
          }
          // Retry up to 3 times for other errors
          return failureCount < 3;
        }),
        // Use your existing retry delay
        retryDelay: getRetryDelay || ((attemptIndex: number) => 
          Math.min(1000 * Math.pow(2, attemptIndex), 30000)
        ),
        // Refetch on window focus in production only
        refetchOnWindowFocus: process.env.NODE_ENV === 'production',
        refetchOnReconnect: true,
        // Network error handling
        networkMode: 'online',
      },
      mutations: {
        // Retry configuration for mutations
        retry: (failureCount: number, error: any) => {
          // Don't retry on 4xx errors
          if (error?.status >= 400 && error?.status < 500) {
            return false;
          }
          // Retry up to 2 times for mutations
          return failureCount < 2;
        },
        // Mutation retry delay
        retryDelay: getRetryDelay || ((attemptIndex: number) => 
          Math.min(1000 * Math.pow(2, attemptIndex), 30000)
        ),
        // Network mode for mutations
        networkMode: 'online',
      },
    },
  });
}

/**
 * Enterprise-grade Next.js application root
 * Handles authentication, layouts, error boundaries, and security
 */
function MyApp({ Component, pageProps }: AppPropsWithLayout) {
  const router = useRouter();
  
  // Create QueryClient instance once per app lifecycle
  const [queryClient] = useState(() => createQueryClient());
  
  // Security: Log page views for audit
  useEffect(() => {
    const handleRouteChange = (url: string) => {
      logger.info('Page view', { 
        url,
        timestamp: new Date().toISOString(),
      });
    };

    router.events.on('routeChangeComplete', handleRouteChange);
    return () => {
      router.events.off('routeChangeComplete', handleRouteChange);
    };
  }, [router.events]);

  // Clean up query cache on unmount
  useEffect(() => {
    return () => {
      queryClient.clear();
    };
  }, [queryClient]);

  // Determine if route should exclude the layout
  const shouldExcludeLayout = EXCLUDED_ROUTES.some(route => 
    router.pathname.startsWith(route)
  );

  // Determine if route requires authentication
  const requiresAuth = !PUBLIC_ROUTES.some(route =>
    router.pathname.startsWith(route)
  );

  // Use component-level layout if defined, otherwise use default
  const getLayout = Component.getLayout ?? ((page: ReactElement) => {
    if (shouldExcludeLayout) {
      return page;
    }
    return <AppLayout>{page}</AppLayout>;
  });

  // Extract initial session from pageProps if available (for SSR)
  const initialSession = pageProps.initialSession || null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SupabaseAuthProvider initialSession={initialSession}>
          {getLayout(<Component {...pageProps} />)}
        </SupabaseAuthProvider>
        {/* React Query Devtools - only in development */}
        {process.env.NODE_ENV === 'development' && (
          <ReactQueryDevtools 
            initialIsOpen={false}
          />
        )}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default MyApp;