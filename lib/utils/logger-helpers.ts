//File: /lib/utils/logger-helpers.ts
// ============================================================================

import { logger, Logger, LogContext } from '@/lib/utils/logger';

/**
 * Create a logger instance for API endpoints
 */
export function createApiLogger(endpoint: string, requestId?: string) {
  return logger.child({
    endpoint,
    requestId,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Create a logger instance for React components
 */
export function createComponentLogger(componentName: string) {
  return logger.child({
    component: componentName,
    environment: 'client',
  });
}

/**
 * Log API response with sanitized data
 */
export function logApiResponse(
  logger: Logger,
  status: number,
  data?: any,
  error?: any
) {
  const context: LogContext = {
    status,
    success: status >= 200 && status < 300,
  };

  if (data) {
    // Sanitize sensitive data before logging
    context.responseSize = JSON.stringify(data).length;
    context.hasData = true;
  }

  if (error) {
    context.error = error instanceof Error ? {
      message: error.message,
      name: error.name,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    } : error;
  }

  if (status >= 400) {
    logger.error(`API response error: ${status}`, context);
  } else {
    logger.info(`API response: ${status}`, context);
  }
}

/**
 * Performance logging helper
 */
export class PerformanceLogger {
  private startTime: number;
  private logger: Logger;
  private operation: string;

  constructor(operation: string, parentLogger?: Logger) {
    this.startTime = performance.now();
    this.operation = operation;
    this.logger = parentLogger || logger;
  }

  end(metadata?: LogContext) {
    const duration = performance.now() - this.startTime;
    this.logger.info(`Performance: ${this.operation}`, {
      duration: `${duration.toFixed(2)}ms`,
      ...metadata,
    });
  }
}