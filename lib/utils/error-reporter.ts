//File: /lib/utils/error-reporter.ts
// ============================================================================
// Error Reporting Service for Monitoring Integration
// ============================================================================

import { logger } from '@/lib/utils/logger';

/**
 * Error context metadata
 */
export interface ErrorContext {
  userId?: string;
  requestId?: string;
  endpoint?: string;
  query?: string;
  tier?: string;
  [key: string]: any;
}

/**
 * Error severity levels
 */
export enum ErrorSeverity {
  DEBUG = 'debug',
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

/**
 * Error reporting interface
 */
export interface IErrorReporter {
  reportError(error: Error, context?: ErrorContext, severity?: ErrorSeverity): Promise<void>;
  reportMessage(message: string, context?: ErrorContext, severity?: ErrorSeverity): Promise<void>;
  flush(): Promise<void>;
}

/**
 * Console error reporter (default implementation)
 */
export class ConsoleErrorReporter implements IErrorReporter {
  async reportError(error: Error, context?: ErrorContext, severity = ErrorSeverity.ERROR): Promise<void> {
    logger.error('Error reported', {
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
      context,
      severity,
      timestamp: new Date().toISOString(),
    });
  }

  async reportMessage(message: string, context?: ErrorContext, severity = ErrorSeverity.INFO): Promise<void> {
    const logMethod = severity === ErrorSeverity.ERROR ? 'error' : 
                     severity === ErrorSeverity.WARNING ? 'warn' : 'info';
    
    logger[logMethod](message, {
      context,
      severity,
      timestamp: new Date().toISOString(),
    });
  }

  async flush(): Promise<void> {
    // No-op for console reporter
  }
}

/**
 * Sentry error reporter implementation
 * Requires @sentry/node to be installed
 */
export class SentryErrorReporter implements IErrorReporter {
  private sentry: any;

  constructor() {
    // Lazy load Sentry to avoid issues if not installed
    try {
      this.sentry = require('@sentry/node');
      
      if (!this.sentry.getCurrentHub().getClient()) {
        this.sentry.init({
          dsn: process.env.SENTRY_DSN,
          environment: process.env.NODE_ENV || 'development',
          tracesSampleRate: 0.1,
          integrations: [
            new this.sentry.Integrations.Http({ tracing: true }),
          ],
        });
      }
    } catch (error) {
      logger.warn('Sentry not available, falling back to console reporter');
      this.sentry = null;
    }
  }

  async reportError(error: Error, context?: ErrorContext, severity = ErrorSeverity.ERROR): Promise<void> {
    if (!this.sentry) {
      return new ConsoleErrorReporter().reportError(error, context, severity);
    }

    this.sentry.withScope((scope: any) => {
      scope.setLevel(this.mapSeverity(severity));
      
      if (context) {
        scope.setContext('additional', context);
        if (context.userId) scope.setUser({ id: context.userId });
        if (context.requestId) scope.setTag('request_id', context.requestId);
        if (context.endpoint) scope.setTag('endpoint', context.endpoint);
        if (context.tier) scope.setTag('user_tier', context.tier);
      }

      this.sentry.captureException(error);
    });

    // Also log to console for debugging
    await new ConsoleErrorReporter().reportError(error, context, severity);
  }

  async reportMessage(message: string, context?: ErrorContext, severity = ErrorSeverity.INFO): Promise<void> {
    if (!this.sentry) {
      return new ConsoleErrorReporter().reportMessage(message, context, severity);
    }

    this.sentry.withScope((scope: any) => {
      scope.setLevel(this.mapSeverity(severity));
      
      if (context) {
        scope.setContext('additional', context);
      }

      this.sentry.captureMessage(message);
    });

    // Also log to console
    await new ConsoleErrorReporter().reportMessage(message, context, severity);
  }

  async flush(): Promise<void> {
    if (this.sentry) {
      await this.sentry.flush(2000);
    }
  }

  private mapSeverity(severity: ErrorSeverity): string {
    const mapping: Record<ErrorSeverity, string> = {
      [ErrorSeverity.DEBUG]: 'debug',
      [ErrorSeverity.INFO]: 'info',
      [ErrorSeverity.WARNING]: 'warning',
      [ErrorSeverity.ERROR]: 'error',
      [ErrorSeverity.CRITICAL]: 'fatal',
    };
    return mapping[severity] || 'error';
  }
}

/**
 * Datadog error reporter implementation
 * Requires dd-trace to be installed
 */
export class DatadogErrorReporter implements IErrorReporter {
  private tracer: any;

  constructor() {
    try {
      this.tracer = require('dd-trace').init({
        env: process.env.NODE_ENV || 'development',
        service: 'academic-search-api',
        version: process.env.APP_VERSION || '1.0.0',
      });
    } catch (error) {
      logger.warn('Datadog tracer not available');
      this.tracer = null;
    }
  }

  async reportError(error: Error, context?: ErrorContext, severity = ErrorSeverity.ERROR): Promise<void> {
    if (!this.tracer) {
      return new ConsoleErrorReporter().reportError(error, context, severity);
    }

    const span = this.tracer.scope().active();
    if (span) {
      span.setTag('error', true);
      span.setTag('error.type', error.name);
      span.setTag('error.message', error.message);
      span.setTag('error.stack', error.stack);
      span.setTag('error.severity', severity);
      
      if (context) {
        Object.entries(context).forEach(([key, value]) => {
          span.setTag(`error.context.${key}`, value);
        });
      }
    }

    // Also log to console
    await new ConsoleErrorReporter().reportError(error, context, severity);
  }

  async reportMessage(message: string, context?: ErrorContext, severity = ErrorSeverity.INFO): Promise<void> {
    if (!this.tracer) {
      return new ConsoleErrorReporter().reportMessage(message, context, severity);
    }

    const span = this.tracer.scope().active();
    if (span) {
      span.log({
        message,
        severity,
        ...context,
      });
    }

    // Also log to console
    await new ConsoleErrorReporter().reportMessage(message, context, severity);
  }

  async flush(): Promise<void> {
    // Datadog tracer handles flushing automatically
  }
}

/**
 * Composite error reporter that sends to multiple services
 */
export class CompositeErrorReporter implements IErrorReporter {
  private reporters: IErrorReporter[];

  constructor(reporters: IErrorReporter[]) {
    this.reporters = reporters;
  }

  async reportError(error: Error, context?: ErrorContext, severity = ErrorSeverity.ERROR): Promise<void> {
    await Promise.allSettled(
      this.reporters.map(reporter => reporter.reportError(error, context, severity))
    );
  }

  async reportMessage(message: string, context?: ErrorContext, severity = ErrorSeverity.INFO): Promise<void> {
    await Promise.allSettled(
      this.reporters.map(reporter => reporter.reportMessage(message, context, severity))
    );
  }

  async flush(): Promise<void> {
    await Promise.allSettled(
      this.reporters.map(reporter => reporter.flush())
    );
  }
}

/**
 * Factory function to create error reporter based on environment
 */
export function createErrorReporter(): IErrorReporter {
  const reporters: IErrorReporter[] = [];

  // Always include console reporter
  reporters.push(new ConsoleErrorReporter());

  // Add Sentry in production
  if (process.env.SENTRY_DSN && process.env.NODE_ENV === 'production') {
    reporters.push(new SentryErrorReporter());
  }

  // Add Datadog if configured
  if (process.env.DD_AGENT_HOST) {
    reporters.push(new DatadogErrorReporter());
  }

  // Return composite reporter if multiple services, otherwise single reporter
  return reporters.length > 1 
    ? new CompositeErrorReporter(reporters)
    : reporters[0];
}

// Global error reporter instance
export const errorReporter = createErrorReporter();

// Ensure errors are flushed on process exit
if (typeof window === 'undefined') {
  process.on('exit', () => errorReporter.flush());
  process.on('SIGINT', async () => {
    await errorReporter.flush();
    process.exit(0);
  });
  process.on('SIGTERM', async () => {
    await errorReporter.flush();
    process.exit(0);
  });
}