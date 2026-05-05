/**
 * Validates the /api/analysis/forensic request body.
 * Expects: { frames: string[], signalData: object }
 */
export function validateForensicRequest(req, res, next) {
  const { frames, signalData } = req.body;

  if (!frames || !Array.isArray(frames) || frames.length === 0) {
    return res.status(400).json({
      success: false,
      error: { message: '`frames` must be a non-empty array of base64 JPEG strings.' },
    });
  }

  if (frames.length > 10) {
    return res.status(400).json({
      success: false,
      error: { message: 'Maximum 10 frames allowed per request.' },
    });
  }

  if (!signalData || typeof signalData !== 'object') {
    return res.status(400).json({
      success: false,
      error: { message: '`signalData` object is required.' },
    });
  }

  const required = ['snr', 'bpm', 'amplitude', 'regularity', 'frameCount'];
  for (const field of required) {
    if (signalData[field] === undefined) {
      return res.status(400).json({
        success: false,
        error: { message: `signalData.${field} is required.` },
      });
    }
  }

  next();
}

/**
 * Validates the /api/analysis/signal request body.
 * Expects: { signal: number[], fps?: number }
 */
export function validateSignalRequest(req, res, next) {
  const { signal, fps } = req.body;

  if (!signal || !Array.isArray(signal) || signal.length < 10) {
    return res.status(400).json({
      success: false,
      error: { message: '`signal` must be an array of at least 10 numbers.' },
    });
  }

  if (fps !== undefined && (typeof fps !== 'number' || fps <= 0)) {
    return res.status(400).json({
      success: false,
      error: { message: '`fps` must be a positive number.' },
    });
  }

  next();
}
