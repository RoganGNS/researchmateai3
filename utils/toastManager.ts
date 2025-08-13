// File: /utils/toastManager.tsx
// ============================================================================
// Toast Manager - Enterprise Edition with Sonner Integration
// ============================================================================

import { toast as sonnerToast, ExternalToast } from 'sonner';
import { CheckCircle, XCircle, AlertCircle, Info, Loader2 } from 'lucide-react';
import React from 'react';

/**
 * Toast configuration options extending Sonner's options
 */
export interface ToastOptions extends Omit<ExternalToast, 'action' | 'promise'> {
  /** Action button configuration */
  action?: {
    label: string;
    onClick: () => void;
  };
  /** Custom icon component */
  icon?: React.ReactNode;
  /** Enable close button (default: true) */
  closeButton?: boolean;
  /** Position on screen */
  position?: 'top-left' | 'top-center' | 'top-right' | 
             'bottom-left' | 'bottom-center' | 'bottom-right';
}

/**
 * Toast type definitions
 */
export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'loading';

/**
 * Default toast configurations by type
 */
const DEFAULT_CONFIGS: Record<ToastType, Partial<ToastOptions>> = {
  success: {
    duration: 4000,
    closeButton: true,
    className: 'sonner-toast-success',
  },
  error: {
    duration: 6000,
    closeButton: true,
    className: 'sonner-toast-error',
  },
  warning: {
    duration: 5000,
    closeButton: true,
    className: 'sonner-toast-warning',
  },
  info: {
    duration: 4000,
    closeButton: true,
    className: 'sonner-toast-info',
  },
  loading: {
    duration: Infinity,
    closeButton: false,
    className: 'sonner-toast-loading',
  },
};

/**
 * Get default icon for toast type
 */
function getDefaultIcon(type: ToastType): React.ReactNode {
  switch (type) {
    case 'success':
      return React.createElement(CheckCircle, { className: "w-5 h-5 text-green-600" });
    case 'error':
      return React.createElement(XCircle, { className: "w-5 h-5 text-red-600" });
    case 'warning':
      return React.createElement(AlertCircle, { className: "w-5 h-5 text-yellow-600" });
    case 'info':
      return React.createElement(Info, { className: "w-5 h-5 text-blue-600" });
    case 'loading':
      return React.createElement(Loader2, { className: "w-5 h-5 text-blue-600 animate-spin" });
    default:
      return null;
  }
}

/**
 * Format message with optional description
 * Returns either a string or a React element
 */
function formatMessage(
  message: string,
  description?: string
): string | React.ReactElement {
  if (!description) {
    return message;
  }

  return React.createElement(
    'div',
    { className: 'flex flex-col gap-1' },
    React.createElement('div', { className: 'font-medium' }, message),
    React.createElement('div', { className: 'text-sm opacity-90' }, description)
  );
}

/**
 * Sanitize and validate input to prevent XSS attacks
 */
function sanitizeInput(input: string): string {
  if (typeof input !== 'string') {
    return String(input);
  }
  // Basic XSS prevention - remove script tags and dangerous attributes
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/on\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/on\w+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * Show a success toast
 */
function showSuccess(
  message: string,
  options?: ToastOptions
): string | number {
  const sanitizedMessage = sanitizeInput(message);
  const sanitizedDescription = options?.description ? sanitizeInput(String(options.description)) : undefined;
  
  const config: ExternalToast = {
    ...DEFAULT_CONFIGS.success,
    ...options,
    icon: options?.icon || getDefaultIcon('success'),
    description: undefined, // Remove description from config as we handle it in content
  };

  const content = formatMessage(sanitizedMessage, sanitizedDescription);

  if (options?.action) {
    return sonnerToast.success(content, {
      ...config,
      action: {
        label: sanitizeInput(options.action.label),
        onClick: () => {
          try {
            options.action?.onClick();
          } catch (error) {
            console.error('Toast action error:', error);
          }
        },
      },
    });
  }

  return sonnerToast.success(content, config);
}

/**
 * Show an error toast
 */
function showError(
  message: string,
  options?: ToastOptions
): string | number {
  const sanitizedMessage = sanitizeInput(message);
  const sanitizedDescription = options?.description ? sanitizeInput(String(options.description)) : undefined;
  
  const config: ExternalToast = {
    ...DEFAULT_CONFIGS.error,
    ...options,
    icon: options?.icon || getDefaultIcon('error'),
    description: undefined,
  };

  const content = formatMessage(sanitizedMessage, sanitizedDescription);

  if (options?.action) {
    return sonnerToast.error(content, {
      ...config,
      action: {
        label: sanitizeInput(options.action.label),
        onClick: () => {
          try {
            options.action?.onClick();
          } catch (error) {
            console.error('Toast action error:', error);
          }
        },
      },
    });
  }

  return sonnerToast.error(content, config);
}

/**
 * Show a warning toast
 */
function showWarning(
  message: string,
  options?: ToastOptions
): string | number {
  const sanitizedMessage = sanitizeInput(message);
  const sanitizedDescription = options?.description ? sanitizeInput(String(options.description)) : undefined;
  
  const config: ExternalToast = {
    ...DEFAULT_CONFIGS.warning,
    ...options,
    icon: options?.icon || getDefaultIcon('warning'),
    description: undefined,
  };

  const content = formatMessage(sanitizedMessage, sanitizedDescription);

  if (options?.action) {
    return sonnerToast(content, {
      ...config,
      action: {
        label: sanitizeInput(options.action.label),
        onClick: () => {
          try {
            options.action?.onClick();
          } catch (error) {
            console.error('Toast action error:', error);
          }
        },
      },
    });
  }

  return sonnerToast(content, config);
}

/**
 * Show an info toast
 */
function showInfo(
  message: string,
  options?: ToastOptions
): string | number {
  const sanitizedMessage = sanitizeInput(message);
  const sanitizedDescription = options?.description ? sanitizeInput(String(options.description)) : undefined;
  
  const config: ExternalToast = {
    ...DEFAULT_CONFIGS.info,
    ...options,
    icon: options?.icon || getDefaultIcon('info'),
    description: undefined,
  };

  const content = formatMessage(sanitizedMessage, sanitizedDescription);

  if (options?.action) {
    return sonnerToast(content, {
      ...config,
      action: {
        label: sanitizeInput(options.action.label),
        onClick: () => {
          try {
            options.action?.onClick();
          } catch (error) {
            console.error('Toast action error:', error);
          }
        },
      },
    });
  }

  return sonnerToast(content, config);
}

/**
 * Show a loading toast
 */
function showLoading(
  message: string,
  options?: ToastOptions
): string | number {
  const sanitizedMessage = sanitizeInput(message);
  const sanitizedDescription = options?.description ? sanitizeInput(String(options.description)) : undefined;
  
  const config: ExternalToast = {
    ...DEFAULT_CONFIGS.loading,
    ...options,
    icon: options?.icon || getDefaultIcon('loading'),
    description: undefined,
  };

  const content = formatMessage(sanitizedMessage, sanitizedDescription);

  return sonnerToast(content, config);
}

/**
 * Show a promise-based toast
 */
function showPromise<T>(
  promise: Promise<T>,
  messages: {
    loading: string;
    success: string | ((data: T) => string);
    error: string | ((error: any) => string);
  },
  options?: Omit<ToastOptions, 'description'>
): Promise<T> {
  // Show loading toast immediately with options
  const loadingId = sonnerToast.loading(
    sanitizeInput(typeof messages.loading === 'string' ? messages.loading : 'Loading...'),
    {
      duration: options?.duration || Infinity,
      position: options?.position as any,
      className: options?.className,
      closeButton: options?.closeButton || false,
      icon: options?.icon,
    }
  );

  // Handle promise resolution/rejection
  promise
    .then((data) => {
      sonnerToast.dismiss(loadingId);
      const successMessage = typeof messages.success === 'function'
        ? sanitizeInput((messages.success as (data: T) => string)(data))
        : sanitizeInput(messages.success as string);
      
      sonnerToast.success(successMessage, {
        duration: options?.duration || 4000,
        position: options?.position as any,
        className: options?.className,
        closeButton: options?.closeButton !== false,
        icon: options?.icon,
      });
    })
    .catch((error) => {
      sonnerToast.dismiss(loadingId);
      const errorMessage = typeof messages.error === 'function'
        ? sanitizeInput((messages.error as (error: any) => string)(error))
        : sanitizeInput(messages.error as string);
      
      sonnerToast.error(errorMessage, {
        duration: options?.duration || 6000,
        position: options?.position as any,
        className: options?.className,
        closeButton: options?.closeButton !== false,
        icon: options?.icon,
      });
    });

  // Return the original promise for chaining
  return promise;
}

/**
 * Dismiss a specific toast or all toasts
 */
function dismiss(toastId?: string | number): void {
  if (toastId !== undefined && toastId !== null) {
    sonnerToast.dismiss(toastId);
  } else {
    sonnerToast.dismiss();
  }
}

/**
 * Custom toast with full control
 * Provides maximum flexibility for custom toast content
 */
function custom(
  content: React.ReactNode,
  options?: ToastOptions
): string | number {
  // For custom toasts, we trust the developer to provide safe content
  // but still apply the configuration options
  const config: ExternalToast = {
    ...options,
    description: undefined,
  };
  
  return sonnerToast.custom(
    () => {
      // Ensure content is renderable
      if (React.isValidElement(content)) {
        return content;
      }
      // If it's a string or number, wrap it in a div
      if (typeof content === 'string' || typeof content === 'number') {
        return React.createElement('div', null, sanitizeInput(String(content)));
      }
      // For other types, return as-is and let React handle it
      return content as React.ReactElement;
    },
    config
  );
}

/**
 * Main toast manager export
 * 
 * @example
 * ```tsx
 * // Simple success toast
 * showToast.success('Operation completed');
 * 
 * // Toast with description
 * showToast.error('Operation failed', {
 *   description: 'Please check your input and try again'
 * });
 * 
 * // Toast with action button
 * showToast.warning('Unsaved changes', {
 *   action: {
 *     label: 'Save',
 *     onClick: () => saveChanges()
 *   }
 * });
 * 
 * // Loading toast
 * const toastId = showToast.loading('Processing...');
 * // Later...
 * showToast.dismiss(toastId);
 * showToast.success('Processing complete!');
 * 
 * // Promise-based toast
 * showToast.promise(
 *   saveData(),
 *   {
 *     loading: 'Saving...',
 *     success: 'Data saved successfully',
 *     error: 'Failed to save data'
 *   }
 * );
 * 
 * // Custom toast
 * showToast.custom(
 *   <div className="custom-toast">
 *     <h3>Custom Content</h3>
 *     <p>This is a custom toast</p>
 *   </div>
 * );
 * ```
 */
export const showToast = {
  success: showSuccess,
  error: showError,
  warning: showWarning,
  info: showInfo,
  loading: showLoading,
  promise: showPromise,
  dismiss,
  custom,
  // Convenience method for simple toasts
  show: (message: string, type: ToastType = 'info', options?: ToastOptions) => {
    const sanitizedMessage = sanitizeInput(message);
    
    switch (type) {
      case 'success':
        return showSuccess(sanitizedMessage, options);
      case 'error':
        return showError(sanitizedMessage, options);
      case 'warning':
        return showWarning(sanitizedMessage, options);
      case 'loading':
        return showLoading(sanitizedMessage, options);
      case 'info':
      default:
        return showInfo(sanitizedMessage, options);
    }
  },
};

// Re-export toast for advanced usage
export { sonnerToast as toast };

// Export types
export type { ExternalToast as SonnerToastOptions };