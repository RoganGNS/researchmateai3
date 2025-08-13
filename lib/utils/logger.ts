// File: /lib/utils/logger.ts

/**
 * Log levels enumeration
 */
export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
}

/**
 * Log context metadata that can be attached to log entries
 */
export interface LogContext {
  [key: string]: any;
}

/**
 * Timestamp format options
 */
export enum TimestampFormat {
  ISO = 'iso',
  UNIX = 'unix',
  LOCAL = 'local',
  CUSTOM = 'custom',
}

/**
 * Logger configuration interface
 */
export interface LoggerConfig {
  /** Minimum log level to output */
  minLevel: LogLevel;
  /** Whether to log in production */
  enableInProduction: boolean;
  /** Timestamp format */
  timestampFormat?: TimestampFormat;
  /** Custom timestamp formatter */
  customTimestampFormatter?: () => string;
  /** Maximum context object depth for serialization */
  maxContextDepth?: number;
  /** Custom log handler (e.g., for sending to external service) */
  customHandler?: (level: LogLevel, message: string, context?: LogContext) => void | Promise<void>;
}

/**
 * Safe JSON stringifier that handles circular references and large objects
 */
export class SafeJsonStringifier {
  private maxDepth: number;
  
  constructor(maxDepth = 3) {
    this.maxDepth = maxDepth;
  }
  
  stringify(obj: any): string {
    const cache = new WeakSet();
    
    try {
      return JSON.stringify(obj, (key, value) => {
        // Handle circular references
        if (typeof value === 'object' && value !== null) {
          if (cache.has(value)) {
            return '[Circular]';
          }
          cache.add(value);
        }
        
        // Handle special types
        if (value instanceof Error) {
          return {
            name: value.name,
            message: value.message,
            stack: value.stack,
          };
        }
        
        if (value instanceof Date) {
          return value.toISOString();
        }
        
        if (typeof value === 'function') {
          return '[Function]';
        }
        
        if (typeof value === 'symbol') {
          return value.toString();
        }
        
        if (typeof value === 'bigint') {
          return value.toString();
        }
        
        return value;
      }, 2);
    } catch (error) {
      return '"[Serialization Error]"';
    }
  }
}

/**
 * Enterprise-grade logger implementation with async support
 */
export class Logger {
  private config: LoggerConfig;
  private isDevelopment: boolean;
  private stringifier: SafeJsonStringifier;

  constructor(config?: Partial<LoggerConfig>) {
    this.isDevelopment = process.env.NODE_ENV !== 'production';
    
    this.config = {
      minLevel: this.isDevelopment ? LogLevel.DEBUG : LogLevel.INFO,
      enableInProduction: true,
      timestampFormat: TimestampFormat.ISO,
      maxContextDepth: 3,
      ...config,
    };
    
    this.stringifier = new SafeJsonStringifier(this.config.maxContextDepth);
  }

  /**
   * Check if a log level should be output
   */
  private shouldLog(level: LogLevel): boolean {
    if (!this.isDevelopment && !this.config.enableInProduction) {
      return false;
    }

    const levels = [LogLevel.DEBUG, LogLevel.INFO, LogLevel.WARN, LogLevel.ERROR];
    const minLevelIndex = levels.indexOf(this.config.minLevel);
    const currentLevelIndex = levels.indexOf(level);

    return currentLevelIndex >= minLevelIndex;
  }

  /**
   * Get formatted timestamp based on configuration
   */
  private getTimestamp(): string {
    switch (this.config.timestampFormat) {
      case TimestampFormat.UNIX:
        return String(Date.now());
      case TimestampFormat.LOCAL:
        return new Date().toLocaleString();
      case TimestampFormat.CUSTOM:
        return this.config.customTimestampFormatter?.() || new Date().toISOString();
      case TimestampFormat.ISO:
      default:
        return new Date().toISOString();
    }
  }

  /**
   * Format log message with context
   */
  private formatMessage(message: string, context?: LogContext): string {
    if (!context || Object.keys(context).length === 0) {
      return message;
    }

    return `${message} | ${this.stringifier.stringify(context)}`;
  }

  /**
   * Internal async log method
   */
  async logAsync(level: LogLevel, message: string, context?: LogContext): Promise<void> {
    if (!this.shouldLog(level)) {
      return;
    }

    const timestamp = this.getTimestamp();
    const formattedMessage = this.formatMessage(message, context);
    const logEntry = `[${timestamp}] [${level.toUpperCase()}] ${formattedMessage}`;

    // Console output
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(logEntry);
        break;
      case LogLevel.INFO:
        console.info(logEntry);
        break;
      case LogLevel.WARN:
        console.warn(logEntry);
        break;
      case LogLevel.ERROR:
        console.error(logEntry);
        break;
    }

    // Custom handler with proper async handling
    if (this.config.customHandler) {
      try {
        const result = this.config.customHandler(level, message, context);
        if (result instanceof Promise) {
          await result;
        }
      } catch (error) {
        console.error('Logger custom handler failed:', error);
      }
    }
  }

  /**
   * Log debug message
   */
  debug(message: string, context?: LogContext): void {
    if (this.isDevelopment) {
      this.logAsync(LogLevel.DEBUG, message, context).catch(console.error);
    }
  }

  /**
   * Log info message
   */
  info(message: string, context?: LogContext): void {
    this.logAsync(LogLevel.INFO, message, context).catch(console.error);
  }

  /**
   * Log warning message
   */
  warn(message: string, context?: LogContext): void {
    this.logAsync(LogLevel.WARN, message, context).catch(console.error);
  }

  /**
   * Log error message
   */
  error(message: string, context?: LogContext): void {
    this.logAsync(LogLevel.ERROR, message, context).catch(console.error);
  }

  /**
   * Create a child logger with additional context
   */
  child(defaultContext: LogContext): Logger {
    const parentLogger = this;
    
    // Create a new Logger instance that inherits parent config
    const childLogger = new Logger(this.config);
    
    // Override log methods to include default context
    childLogger.debug = (message: string, context?: LogContext) => 
      parentLogger.debug(message, { ...defaultContext, ...context });
    childLogger.info = (message: string, context?: LogContext) => 
      parentLogger.info(message, { ...defaultContext, ...context });
    childLogger.warn = (message: string, context?: LogContext) => 
      parentLogger.warn(message, { ...defaultContext, ...context });
    childLogger.error = (message: string, context?: LogContext) => 
      parentLogger.error(message, { ...defaultContext, ...context });
    childLogger.logAsync = (level: LogLevel, message: string, context?: LogContext) =>
      parentLogger.logAsync(level, message, { ...defaultContext, ...context });
    
    // Recursive child creation
    childLogger.child = (additionalContext: LogContext) => 
      parentLogger.child({ ...defaultContext, ...additionalContext });
    
    return childLogger;
  }
}

// Environment variable helpers
const getLogLevel = (): LogLevel => {
  const envLevel = process.env.LOG_LEVEL?.toLowerCase();
  return Object.values(LogLevel).includes(envLevel as LogLevel) 
    ? (envLevel as LogLevel) 
    : LogLevel.INFO;
};

const getTimestampFormat = (): TimestampFormat => {
  const envFormat = process.env.LOG_TIMESTAMP_FORMAT?.toLowerCase();
  return Object.values(TimestampFormat).includes(envFormat as TimestampFormat)
    ? (envFormat as TimestampFormat)
    : TimestampFormat.ISO;
};

// Create and export singleton instance
export const logger = new Logger({
  minLevel: getLogLevel(),
  enableInProduction: process.env.ENABLE_LOGS_IN_PRODUCTION === 'true',
  timestampFormat: getTimestampFormat(),
});