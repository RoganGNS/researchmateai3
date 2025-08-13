// File: /lib/config/sync-beacon.config.ts

export const syncBeaconConfig = {
  // API configuration
  api: {
    maxPayloadSize: 102400, // 100KB in bytes
    bodyParser: {
      sizeLimit: '100kb',
    },
  },
  
  // Rate limiting configuration
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
    keyPrefix: process.env.RATE_LIMIT_KEY_PREFIX || 'beacon_sync:',
  },
  
  // Security configuration
  security: {
    requireCsrfForCookieAuth: process.env.REQUIRE_CSRF !== 'false',
    csrfTokenExpiry: parseInt(process.env.CSRF_TOKEN_EXPIRY_MS || '3600000', 10), // 1 hour
  },
  
  // Database configuration
  database: {
    maxBatchSize: parseInt(process.env.MAX_BATCH_SIZE || '1000', 10),
    transactionTimeout: parseInt(process.env.TRANSACTION_TIMEOUT_MS || '30000', 10),
  },
  
  // Monitoring configuration
  monitoring: {
    enableAuditLog: process.env.ENABLE_AUDIT_LOG !== 'false',
    logLevel: process.env.LOG_LEVEL || 'info',
  },
} as const;

export type SyncBeaconConfig = typeof syncBeaconConfig;