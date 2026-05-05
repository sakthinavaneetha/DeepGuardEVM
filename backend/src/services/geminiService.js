import { config } from '../../config/index.js';

// Built lazily so dotenv has time to populate config.geminiApiKey
function getGeminiURL() {
  return `${config.geminiApiBase}/${config.geminiModel}:generateContent?key=${config.geminiApiKey}`;
}

const SYSTEM_PROMPT = `You are a forensic AI analyst specializing in deepfake detection using Eulerian Video Magnification (EVM) and remote photoplethysmography (rPPG).

Your task: analyze the provided video keyframes together with biometric signal data to determine if the video is authentic or synthetically generated.

SIGNAL INTERPRETATION GUIDE:
- SNR > 5 dB  → Strong biological pulse → strong indicator of REAL video
- SNR 2–5 dB  → Weak pulse signal     → UNCERTAIN, needs visual corroboration  
- SNR < 2 dB  → No detectable pulse   → strong indicator of DEEPFAKE
- BPM 45–180  → Physiologically plausible range
- BPM outside → Suspicious

VISUAL INDICATORS TO EXAMINE:
1. Skin texture consistency and pore structure naturalness
2. Facial boundary artifacts (hair edges, jawline blending)
3. Eye blinking frequency and naturalness
4. Micro-expression coherence and timing
5. Lighting consistency — specular highlights, shadow direction
6. Temporal consistency between frames (jitter, flicker)
7. Correlation between skin color variation and claimed rPPG signal

OUTPUT FORMAT — respond with ONLY a valid JSON object, no markdown, no preamble:
{
  "verdict": "REAL" | "DEEPFAKE" | "UNCERTAIN",
  "confidence": <integer 0-100>,
  "rppg_assessment": "<concise assessment of the pulse signal>",
  "visual_assessment": "<concise visual analysis>",
  "key_findings": ["<finding 1>", "<finding 2>", "<finding 3>"],
  "risk_level": "LOW" | "MEDIUM" | "HIGH",
  "explanation": "<2-3 sentence plain-language summary for non-experts>"
}`;

/**
 * Calls Gemini 2.5 Flash with frames + signal data.
 * Returns a structured forensic verdict.
 */
export async function runForensicAnalysis({ frames, signalData }) {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const parts = [];

  // Attach frames as inline images
  for (const b64 of frames.slice(0, config.maxFramesForAI)) {
    parts.push({
      inlineData: { mimeType: 'image/jpeg', data: b64 },
    });
  }

  // Attach signal data + instructions
  parts.push({
    text: `${SYSTEM_PROMPT}

BIOMETRIC SIGNAL DATA (from rPPG / EVM pipeline):
- Signal-to-Noise Ratio (SNR): ${signalData.snr} dB
- Estimated Heart Rate: ${signalData.bpm} BPM
- Signal Amplitude: ${signalData.amplitude}
- Signal Regularity: ${signalData.regularity}
- Frames Analyzed: ${signalData.frameCount}
- Frames Provided for Visual Analysis: ${frames.length}

Analyze the frames above and the biometric data. Return ONLY the JSON object described.`,
  });

  const body = {
    contents: [{ parts }],
    generationConfig: {
      temperature: 0.1,
       maxOutputTokens: 8192,
       thinkingConfig: { thinkingBudget: 0 },
      // Note: responseMimeType omitted — not supported on all key tiers
    },
  };

  const response = await fetch(getGeminiURL(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Gemini API error: HTTP ${response.status}`;
    const err = new Error(msg);
    // 400 = bad request (often invalid key format), 401/403 = auth failure
    err.status = [400, 401, 403].includes(response.status) ? 401 : 502;
    err.geminiHttpStatus = response.status;
    throw err;
  }

  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  try {
    const clean = rawText.replace(/```json|```/g, '').trim();
    // Try direct parse first
    try {
      return JSON.parse(clean);
    } catch {
      // Extract the first {...} block from the response
      const match = clean.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
      throw new Error('No JSON object found in response');
    }
  } catch (e) {
    throw new Error(`Failed to parse Gemini JSON response: ${rawText.slice(0, 120)}`);
  }
}

/**
 * Signal-only fallback verdict when Gemini is unavailable.
 */
export function fallbackVerdict(signalData) {
  const { snr, bpm, amplitude, regularity, frameCount } = signalData;
  const snrNum = parseFloat(snr);

  let verdict, riskLevel;
  if (snrNum > 4) { verdict = 'REAL'; riskLevel = 'LOW'; }
  else if (snrNum > 2) { verdict = 'UNCERTAIN'; riskLevel = 'MEDIUM'; }
  else { verdict = 'DEEPFAKE'; riskLevel = 'HIGH'; }

  const confidence = Math.round(Math.min(88, 30 + snrNum * 8));

  return {
    verdict,
    confidence,
    rppg_assessment: `SNR of ${snr} dB indicates a ${regularity.toLowerCase()} pulse signal.`,
    visual_assessment: 'Visual analysis unavailable — Gemini API not reachable.',
    key_findings: [
      `rPPG SNR: ${snr} dB (threshold for live human: >4 dB)`,
      `Estimated heart rate: ${bpm} BPM`,
      `Signal regularity: ${regularity} across ${frameCount} frames`,
    ],
    risk_level: riskLevel,
    explanation: `Signal-only assessment: ${regularity} physiological pulse with SNR of ${snr} dB. ${
      snrNum < 2
        ? 'No detectable heartbeat — consistent with synthetic media.'
        : snrNum > 4
        ? 'Strong, periodic pulse detected — consistent with authentic video.'
        : 'Ambiguous signal. Visual analysis recommended for a definitive verdict.'
    }`,
    fallback: true,
  };
}
