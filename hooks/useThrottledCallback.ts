//File: /hooks/useThrottledCallback.ts
// ============================================================================
// Performance Optimization Hooks
// ============================================================================

import { useCallback, useRef, useEffect } from 'react';

export function useThrottledCallback<T extends (...args: any[]) => any>(
  callback: T,
  delay: number,
  deps: React.DependencyList = []
): T {
  const timeoutRef = useRef<NodeJS.Timeout>();
  const lastRunRef = useRef<number>(0);
  const pendingArgsRef = useRef<any[]>();
  
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);
  
  const throttled = useCallback((...args: any[]) => {
    const now = Date.now();
    const timeSinceLastRun = now - lastRunRef.current;
    
    if (timeSinceLastRun >= delay) {
      lastRunRef.current = now;
      callback(...args);
    } else {
      pendingArgsRef.current = args;
      
      if (!timeoutRef.current) {
        timeoutRef.current = setTimeout(() => {
          lastRunRef.current = Date.now();
          callback(...(pendingArgsRef.current || []));
          timeoutRef.current = undefined;
          pendingArgsRef.current = undefined;
        }, delay - timeSinceLastRun);
      }
    }
  }, [callback, delay, ...deps]);
  
  return throttled as T;
}