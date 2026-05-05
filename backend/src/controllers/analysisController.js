import { processSignal } from '../services/signalProcessing.js';
import { runForensicAnalysis, fallbackVerdict } from '../services/geminiService.js';

/**
 * POST /api/analysis/signal
 */
export async function analyzeSignal(req, res, next) {
  try {
    const { signal, fps = 30 } = req.body;
    const result = processSignal(signal, fps);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/analysis/forensic
 */
export async function runForensic(req, res, next) {
  try {
    const { frames, signalData } = req.body;
    let geminiResult;
    let usedFallback = false;

    try {
      geminiResult = await runForensicAnalysis({ frames, signalData });
    } catch (geminiErr) {
      if (geminiErr.status === 401) {
        console.error(`[Gemini] Auth error: ${geminiErr.message}`);
        return res.status(401).json({
          success: false,
          error: {
            message: `Gemini API key error: ${geminiErr.message}`,
            hint: 'Check that GEMINI_API_KEY in backend/.env is valid.',
          },
        });
      }
      console.warn(`[Gemini] ${geminiErr.message} — using signal-only fallback`);
      geminiResult = fallbackVerdict(signalData);
      usedFallback = true;
    }

    res.json({
      success: true,
      data: {
        ...geminiResult,
        signalData,
        fallback: usedFallback,
        analyzedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/analysis/full
 * Runs signal processing + Gemini forensics in one call.
 */
export async function runFullAnalysis(req, res, next) {
  try {
    const { signal, frames, fps = 30 } = req.body;

    if (!signal || !Array.isArray(signal) || signal.length < 10) {
      return res.status(400).json({
        success: false,
        error: { message: '`signal` array with at least 10 values is required.' },
      });
    }

    if (!frames || !Array.isArray(frames) || frames.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: '`frames` array is required.' },
      });
    }

    // 1. Signal processing (server-side DSP)
    const signalData = processSignal(signal, fps);

    // 2. Gemini forensic analysis
    let geminiResult;
    let usedFallback = false;

    try {
      geminiResult = await runForensicAnalysis({ frames, signalData });
    } catch (geminiErr) {
      // Surface auth errors immediately — do NOT silently fall back on key problems
      if (geminiErr.status === 401) {
        console.error(`[Gemini] Auth error (HTTP ${geminiErr.geminiHttpStatus || '?'}): ${geminiErr.message}`);
        return res.status(401).json({
          success: false,
          error: {
            message: `Gemini API key error: ${geminiErr.message}`,
            hint: 'Ensure GEMINI_API_KEY in backend/.env is set to a valid key with the Generative Language API enabled at https://aistudio.google.com/app/apikey',
          },
        });
      }
      // Non-auth errors (network, quota, etc.) → fall back to signal-only
      console.warn(`[Gemini] ${geminiErr.message} — using signal-only fallback`);
      geminiResult = fallbackVerdict(signalData);
      usedFallback = true;
    }

    res.json({
      success: true,
      data: {
        ...geminiResult,
        signalData,
        filteredSignal: signalData.filtered,
        fallback: usedFallback,
        analyzedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
}
