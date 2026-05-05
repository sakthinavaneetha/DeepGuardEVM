import { config } from '../../config/index.js';

/**
 * Central error handler — always returns JSON.
 */
export function errorHandler(err, req, res, _next) {
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  if (config.nodeEnv !== 'production') {
    console.error(`[Error] ${status} ${req.method} ${req.path} — ${message}`);
    if (err.stack) console.error(err.stack);
  }

  res.status(status).json({
    success: false,
    error: {
      message,
      ...(config.nodeEnv !== 'production' && { stack: err.stack }),
    },
  });
}
