import { Router } from 'express';
import { config } from '../../config/index.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'DeepGuard EVM API',
      version: '1.0.0',
      environment: config.nodeEnv,
      geminiConfigured: !!config.geminiApiKey,
      timestamp: new Date().toISOString(),
    },
  });
});
