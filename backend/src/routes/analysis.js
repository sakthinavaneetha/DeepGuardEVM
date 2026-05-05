import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { analyzeSignal, runForensic, runFullAnalysis } from '../controllers/analysisController.js';
import { validateForensicRequest, validateSignalRequest } from '../middleware/validate.js';

export const analysisRouter = Router();

// Rate limit: 20 forensic requests per IP per minute
const forensicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many requests. Please wait before submitting again.' } },
});

// Rate limit: 60 signal-only requests per minute
const signalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * POST /api/analysis/signal
 * Pure DSP: bandpass filter + SNR + BPM on raw green-channel signal.
 */
analysisRouter.post('/signal', signalLimiter, validateSignalRequest, analyzeSignal);

/**
 * POST /api/analysis/forensic
 * Sends frames + pre-computed signal metrics to Gemini.
 */
analysisRouter.post('/forensic', forensicLimiter, validateForensicRequest, runForensic);

/**
 * POST /api/analysis/full
 * One-shot: signal processing + Gemini forensics combined.
 */
analysisRouter.post('/full', forensicLimiter, runFullAnalysis);
