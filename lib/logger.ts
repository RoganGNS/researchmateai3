//File: /lib/logger.ts
// ============================================================================
// Simple logger implementation for development
// In production, replace with a proper logging service like Winston or Pino

type LogLevel = 'info' | 'warn' | 'error' | 'debug';

interface LogContext {
  [key: string]: any;
}

class Logger {
  private isDevelopment = process.env.NODE_ENV === 'development';

  private log(level: LogLevel, message: string, context?: LogContext) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      ...context
    };

    if (this.isDevelopment) {
      // In development, use console methods
      switch (level) {
        case 'error':
          console.error(`[${timestamp}] ERROR:`, message, context || '');
          break;
        case 'warn':
          console.warn(`[${timestamp}] WARN:`, message, context || '');
          break;
        case 'info':
          console.log(`[${timestamp}] INFO:`, message, context || '');
          break;
        case 'debug':
          console.debug(`[${timestamp}] DEBUG:`, message, context || '');
          break;
      }
    } else {
      // In production, send to logging service
      // Example: send to CloudWatch, Datadog, etc.
      this.sendToLoggingService(logEntry);
    }
  }

  private sendToLoggingService(logEntry: any) {
    // Implement your production logging service integration here
    // For now, we'll just use console.log as a placeholder
    console.log(JSON.stringify(logEntry));
  }

  info(message: string, context?: LogContext) {
    this.log('info', message, context);
  }

  warn(message: string, context?: LogContext) {
    this.log('warn', message, context);
  }

  error(message: string, context?: LogContext) {
    this.log('error', message, context);
  }

  debug(message: string, context?: LogContext) {
    if (this.isDevelopment) {
      this.log('debug', message, context);
    }
  }
}

// Export singleton instance
export const logger = new Logger();