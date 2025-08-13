//File: /pages/api/health.ts
// ============================================================================
// Health Check API
// ============================================================================

import type { NextApiRequest, NextApiResponse } from 'next';

export default function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.status(200).json({ 
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'research-mate-api'
  });
}
