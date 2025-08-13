// File: /lib/middleware/rateLimiterInstance.ts
import { createRateLimiter } from '@/lib/utils/rate-limiter';

// You can switch strategy here: 'standard' | 'aggressive' | 'admin'
export const rateLimiter = createRateLimiter('standard');
