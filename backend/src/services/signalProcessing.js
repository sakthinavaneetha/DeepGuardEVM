import { config } from '../../config/index.js';

const { lowFreqHz, highFreqHz } = config.rppg;

// ---------------------------------------------------------------------------
// Core DSP utilities
// ---------------------------------------------------------------------------

/**
 * IIR bandpass filter (Butterworth approximation).
 * Passes frequencies between lowFreq and highFreq Hz.
 */
export function bandpassFilter(signal, fps, lowFreq = lowFreqHz, highFreq = highFreqHz) {
  const filtered = [];
  const dt = 1 / fps;
  const RC_low = 1 / (2 * Math.PI * highFreq);
  const RC_high = 1 / (2 * Math.PI * lowFreq);
  const alpha_low = dt / (RC_low + dt);
  const alpha_high = RC_high / (RC_high + dt);

  let prev_in = signal[0] ?? 0;
  let prev_low = signal[0] ?? 0;
  let prev_out = 0;

  for (let i = 0; i < signal.length; i++) {
    const low = prev_low + alpha_low * (signal[i] - prev_low);
    const high = alpha_high * (prev_out + signal[i] - prev_in);
    filtered.push(high);
    prev_low = low;
    prev_in = signal[i];
    prev_out = high;
  }
  return filtered;
}

/**
 * Detrend a signal by subtracting a linear fit.
 * Removes slow baseline drift before spectral analysis.
 */
function detrendSignal(signal) {
  const n = signal.length;
  if (n < 2) return signal.slice();
  const xMean = (n - 1) / 2;
  const yMean = signal.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (signal[i] - yMean);
    den += (i - xMean) ** 2;
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = yMean - slope * xMean;
  return signal.map((v, i) => v - (slope * i + intercept));
}

/**
 * Apply a Hann window to reduce spectral leakage before FFT.
 */
function applyHannWindow(signal) {
  const n = signal.length;
  return signal.map((v, i) => v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1))));
}

/**
 * Discrete Fourier Transform (DFT) — returns magnitude spectrum.
 * For production with long signals, replace with an FFT library.
 * Sufficient and accurate for typical rPPG frame counts (64–300 frames).
 */
function computeDFT(signal) {
  const n = signal.length;
  const real = new Float64Array(n);
  const imag = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    for (let t = 0; t < n; t++) {
      const angle = (2 * Math.PI * k * t) / n;
      real[k] += signal[t] * Math.cos(angle);
      imag[k] -= signal[t] * Math.sin(angle);
    }
  }
  const magnitude = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    magnitude[k] = Math.sqrt(real[k] ** 2 + imag[k] ** 2);
  }
  return magnitude;
}

/**
 * Normalize a signal to zero-mean, unit variance (z-score).
 */
function normalize(signal) {
  const mean = signal.reduce((a, b) => a + b, 0) / signal.length;
  const std = Math.sqrt(signal.reduce((a, b) => a + (b - mean) ** 2, 0) / signal.length);
  if (std < 1e-10) return signal.map(() => 0);
  return signal.map(v => (v - mean) / std);
}

// ---------------------------------------------------------------------------
// Multi-channel rPPG extraction (CHROM method approximation)
// ---------------------------------------------------------------------------

/**
 * CHROM-based rPPG: combines R, G, B channels with chrominance weights
 * that cancel motion artifacts while preserving the pulse component.
 *
 * Reference: de Haan & Jeanne (2013) "Robust Pulse Rate from Chrominance-
 * Based rPPG", IEEE TBME.
 *
 * @param {Array<{r, g, b}>} rgbTrace  — per-frame mean RGB values from the ROI
 * @returns {number[]} CHROM pulse signal
 */
export function extractCHROM(rgbTrace) {
  if (!rgbTrace || rgbTrace.length < 10) return [];

  const Xs = [], Ys = [];
  for (const { r, g, b } of rgbTrace) {
    const sum = r + g + b || 1;
    const rn = r / sum;
    const gn = g / sum;
    const bn = b / sum;
    Xs.push(3 * rn - 2 * gn);           // Chrominance X
    Ys.push(1.5 * rn + gn - 1.5 * bn); // Chrominance Y
  }

  // Normalize both channels
  const Xn = normalize(Xs);
  const Yn = normalize(Ys);

  // Standard deviation ratio for alpha
  const stdX = Math.sqrt(Xn.reduce((a, v) => a + v ** 2, 0) / Xn.length) || 1;
  const stdY = Math.sqrt(Yn.reduce((a, v) => a + v ** 2, 0) / Yn.length) || 1;
  const alpha = stdX / stdY;

  return Xn.map((x, i) => x - alpha * Yn[i]);
}

/**
 * POS (Plane Orthogonal to Skin) method — complementary to CHROM.
 * More robust under illumination changes.
 *
 * Reference: Wang et al. (2017) "Algorithmic Principles of Remote PPG",
 * IEEE TBME.
 *
 * @param {Array<{r, g, b}>} rgbTrace
 * @returns {number[]} POS pulse signal
 */
export function extractPOS(rgbTrace) {
  if (!rgbTrace || rgbTrace.length < 10) return [];

  const S1 = [], S2 = [];
  for (const { r, g, b } of rgbTrace) {
    const sum = r + g + b || 1;
    const rn = r / sum;
    const gn = g / sum;
    const bn = b / sum;
    S1.push(rn - gn);
    S2.push(rn + gn - 2 * bn);
  }

  const S1n = normalize(S1);
  const S2n = normalize(S2);
  const stdS1 = Math.sqrt(S1n.reduce((a, v) => a + v ** 2, 0) / S1n.length) || 1;
  const stdS2 = Math.sqrt(S2n.reduce((a, v) => a + v ** 2, 0) / S2n.length) || 1;
  const beta = stdS1 / stdS2;

  return S1n.map((s, i) => s + beta * S2n[i]);
}

// ---------------------------------------------------------------------------
// Spectral analysis
// ---------------------------------------------------------------------------

/**
 * FFT-based BPM estimation with spectral purity score.
 *
 * Returns:
 *   bpm          — dominant frequency in BPM
 *   spectralSNR  — ratio of pulse-band power to total power (0–1)
 *   harmonicScore — ratio of 2nd harmonic power to fundamental (0–1, real pulses ~0.1–0.4)
 *   spectralPurity — how peaked the spectrum is in the pulse band (0–1)
 */
export function spectralAnalysis(signal, fps) {
  if (signal.length < 16) {
    return { bpm: 0, spectralSNR: 0, harmonicScore: 0, spectralPurity: 0 };
  }

  const detrended = detrendSignal(signal);
  const windowed  = applyHannWindow(detrended);
  const magnitude = computeDFT(windowed);

  const n        = windowed.length;
  const freqStep = fps / n; // Hz per bin

  // Pulse band: 45–180 BPM → 0.75–3.0 Hz
  const minBin = Math.ceil(lowFreqHz / freqStep);
  const maxBin = Math.floor(highFreqHz / freqStep);

  let peakBin = minBin;
  let peakMag = 0;
  let bandPower = 0;

  for (let k = minBin; k <= Math.min(maxBin, n / 2); k++) {
    bandPower += magnitude[k] ** 2;
    if (magnitude[k] > peakMag) {
      peakMag = magnitude[k];
      peakBin = k;
    }
  }

  // Total power (DC excluded)
  let totalPower = 0;
  for (let k = 1; k <= n / 2; k++) totalPower += magnitude[k] ** 2;

  const bpm = Math.round((peakBin * freqStep) * 60);
  const spectralSNR = totalPower > 0 ? bandPower / totalPower : 0;

  // Spectral purity: peak power vs rest of band power
  const peakPower = peakMag ** 2;
  const restBandPower = Math.max(bandPower - peakPower, 1e-10);
  const spectralPurity = Math.min(peakPower / (peakPower + restBandPower), 1);

  // Harmonic score: check 2nd harmonic (2×fundamental frequency)
  const harmonicBin = peakBin * 2;
  let harmonicScore = 0;
  if (harmonicBin <= n / 2) {
    harmonicScore = Math.min(magnitude[harmonicBin] / (peakMag + 1e-10), 1);
  }

  return {
    bpm: Math.max(30, Math.min(bpm, 220)),
    spectralSNR: parseFloat(spectralSNR.toFixed(4)),
    harmonicScore: parseFloat(harmonicScore.toFixed(4)),
    spectralPurity: parseFloat(spectralPurity.toFixed(4)),
  };
}

// ---------------------------------------------------------------------------
// Temporal regularity — Inter-Beat Interval analysis
// ---------------------------------------------------------------------------

/**
 * Detect peaks in a signal using a simple threshold + minimum distance.
 */
function detectPeaks(signal, minDistSamples = 5) {
  const peaks = [];
  const threshold = (Math.max(...signal) + Math.min(...signal)) / 2;
  let lastPeak = -minDistSamples;

  for (let i = 1; i < signal.length - 1; i++) {
    if (
      signal[i] > threshold &&
      signal[i] > signal[i - 1] &&
      signal[i] > signal[i + 1] &&
      i - lastPeak >= minDistSamples
    ) {
      peaks.push(i);
      lastPeak = i;
    }
  }
  return peaks;
}

/**
 * Inter-Beat Interval (IBI) analysis.
 *
 * Real hearts have low IBI variance (coefficient of variation ~3–8%).
 * Deepfakes often have no peaks, or artificially regular / irregular IBIs.
 *
 * Returns:
 *   ibiMean    — mean IBI in ms
 *   ibiCV      — coefficient of variation (std/mean) — lower = more regular
 *   ibiScore   — 0–1 score (higher = more physiologically plausible)
 *   peakCount  — number of detected beats
 */
export function analyzeIBI(signal, fps) {
  const minDist = Math.floor(fps * 60 / 180); // min samples between beats at 180 BPM
  const peaks = detectPeaks(signal, minDist);

  if (peaks.length < 3) {
    return { ibiMean: 0, ibiCV: 1, ibiScore: 0, peakCount: peaks.length };
  }

  const ibis = [];
  for (let i = 1; i < peaks.length; i++) {
    ibis.push(((peaks[i] - peaks[i - 1]) / fps) * 1000); // ms
  }

  const ibiMean = ibis.reduce((a, b) => a + b, 0) / ibis.length;
  const ibiStd  = Math.sqrt(ibis.reduce((a, b) => a + (b - ibiMean) ** 2, 0) / ibis.length);
  const ibiCV   = ibiStd / (ibiMean + 1e-10);

  // Physiologically plausible: mean IBI 333–1333 ms (45–180 BPM), CV < 0.25
  const meanPlausible = ibiMean >= 333 && ibiMean <= 1333;
  const cvPlausible   = ibiCV < 0.25;

  let ibiScore = 0;
  if (meanPlausible && cvPlausible) ibiScore = 1 - ibiCV * 2; // penalize high variance
  else if (meanPlausible)           ibiScore = 0.3;
  else                              ibiScore = 0;

  return {
    ibiMean: parseFloat(ibiMean.toFixed(1)),
    ibiCV:   parseFloat(ibiCV.toFixed(4)),
    ibiScore: parseFloat(Math.max(0, ibiScore).toFixed(4)),
    peakCount: peaks.length,
  };
}

// ---------------------------------------------------------------------------
// Spatial coherence (multi-ROI)
// ---------------------------------------------------------------------------

/**
 * Measure spatial coherence between rPPG signals from different facial regions.
 *
 * Real faces: all ROIs share the same cardiac pulse → high cross-correlation.
 * Deepfakes: ROIs are generated independently → low / incoherent correlation.
 *
 * @param {Array<number[]>} roiSignals  — array of per-ROI filtered signals
 * @returns {{ meanCorrelation, minCorrelation, coherenceScore }}
 */
export function spatialCoherence(roiSignals) {
  if (!roiSignals || roiSignals.length < 2) {
    return { meanCorrelation: 0, minCorrelation: 0, coherenceScore: 0 };
  }

  const normalizedROIs = roiSignals.map(normalize);
  const correlations = [];

  for (let i = 0; i < normalizedROIs.length; i++) {
    for (let j = i + 1; j < normalizedROIs.length; j++) {
      const a = normalizedROIs[i];
      const b = normalizedROIs[j];
      const len = Math.min(a.length, b.length);
      let corr = 0;
      for (let k = 0; k < len; k++) corr += a[k] * b[k];
      correlations.push(corr / len);
    }
  }

  const meanCorrelation = correlations.reduce((a, b) => a + b, 0) / correlations.length;
  const minCorrelation  = Math.min(...correlations);

  // Score: mean cross-correlation clamped to [0, 1]
  const coherenceScore = parseFloat(Math.max(0, Math.min(meanCorrelation, 1)).toFixed(4));

  return {
    meanCorrelation: parseFloat(meanCorrelation.toFixed(4)),
    minCorrelation:  parseFloat(minCorrelation.toFixed(4)),
    coherenceScore,
  };
}

// ---------------------------------------------------------------------------
// Chrominance ratio consistency
// ---------------------------------------------------------------------------

/**
 * Real skin follows predictable chrominance ratios during pulse cycles.
 * This measures how well the RGB trace follows the expected skin-color
 * locus in chrominance space — deepfakes often deviate.
 *
 * Returns a score 0–1 (higher = more skin-like chrominance behavior).
 */
export function chrominanceConsistency(rgbTrace) {
  if (!rgbTrace || rgbTrace.length < 10) return 0;

  const ratios = rgbTrace.map(({ r, g, b }) => {
    const sum = r + g + b || 1;
    return { rg: r / g, rb: r / (b || 1), gSum: g / sum };
  });

  // Real skin: rg ≈ 1.0–1.8, rb ≈ 1.2–2.5
  const rgInRange  = ratios.filter(({ rg }) => rg >= 0.8 && rg <= 2.2).length;
  const rbInRange  = ratios.filter(({ rb }) => rb >= 0.9 && rb <= 3.0).length;
  const n = ratios.length;

  const score = (rgInRange / n) * 0.5 + (rbInRange / n) * 0.5;

  // Also check if ratios vary in pulse-correlated way
  const rgVariance = ratios.reduce((a, { rg }) => {
    const mean = ratios.reduce((s, r) => s + r.rg, 0) / n;
    return a + (rg - mean) ** 2;
  }, 0) / n;

  // Real skin shows some variation; completely flat = synthetic
  const varianceBonus = Math.min(rgVariance * 10, 0.15);

  return parseFloat(Math.min(score + varianceBonus, 1).toFixed(4));
}

// ---------------------------------------------------------------------------
// Legacy SNR (kept for backward compatibility with Gemini prompt)
// ---------------------------------------------------------------------------

/**
 * Signal-to-Noise Ratio — key deepfake discriminator.
 * Higher SNR → stronger periodic biological pulse.
 */
export function computeSNR(signal) {
  if (signal.length < 10) return 0;
  const mean = signal.reduce((a, b) => a + b, 0) / signal.length;
  const variance = signal.reduce((a, b) => a + (b - mean) ** 2, 0) / signal.length;
  const noise = signal.slice(1).reduce((a, b, i) => a + (b - signal[i]) ** 2, 0) / (signal.length - 1);
  if (noise === 0) return 0;
  const snr = 20 * Math.log10(Math.sqrt(variance) / Math.sqrt(noise + 1e-10));
  return Math.min(Math.max(snr, 0), 30);
}

/**
 * Autocorrelation-based BPM estimation (legacy fallback).
 */
export function estimateBPM(signal, fps) {
  if (signal.length < 10) return 0;
  const mean = signal.reduce((a, b) => a + b, 0) / signal.length;
  const centered = signal.map(v => v - mean);
  const minLag = Math.floor(fps * 60 / 180);
  const maxLag = Math.floor(fps * 60 / 45);
  let bestLag = 0;
  let bestCorr = -Infinity;

  for (let lag = minLag; lag <= Math.min(maxLag, signal.length - 1); lag++) {
    let corr = 0;
    for (let i = 0; i < signal.length - lag; i++) {
      corr += centered[i] * centered[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  return bestLag === 0 ? 0 : Math.round((fps * 60) / bestLag);
}

/**
 * Compute peak-to-peak amplitude of a signal.
 */
export function computeAmplitude(signal) {
  if (!signal.length) return 0;
  return Math.max(...signal) - Math.min(...signal);
}

/**
 * Classify signal regularity based on SNR.
 */
export function classifyRegularity(snr) {
  if (snr > 4) return 'Periodic';
  if (snr > 1.5) return 'Weak';
  return 'Absent';
}

// ---------------------------------------------------------------------------
// Composite authenticity score
// ---------------------------------------------------------------------------

/**
 * Fuse all biometric features into a single authenticity score (0–1).
 *
 * Each feature is weighted by its discriminative power against modern deepfakes:
 *   - Spectral SNR:        highest weight — hard to fake a clean pulse spectrum
 *   - IBI score:           high weight    — heartbeat timing is hard to synthesize
 *   - Spatial coherence:   high weight    — ROI correlation absent in deepfakes
 *   - Harmonic score:      medium weight  — real pulses have physiological harmonics
 *   - Chrominance:         medium weight  — skin color ratios constrain real faces
 *   - Spectral purity:     lower weight   — can vary with motion in real videos
 *
 * Returns 0 (deepfake) → 1 (real).
 */
export function computeAuthenticityScore({
  spectralSNR,
  harmonicScore,
  spectralPurity,
  ibiScore,
  coherenceScore,
  chrominanceScore,
}) {
  const weights = {
    spectralSNR:     0.30,
    ibiScore:        0.25,
    coherenceScore:  0.20,
    harmonicScore:   0.10,
    chrominanceScore:0.10,
    spectralPurity:  0.05,
  };

  // Harmonic score: real hearts show 2nd harmonic at 10–40% of fundamental.
  // Too low (no harmonic) OR too high (harmonic-dominated = artifact) → penalize.
  const harmonicInRange = harmonicScore >= 0.05 && harmonicScore <= 0.50;
  const adjustedHarmonicScore = harmonicInRange ? 0.8 + harmonicScore * 0.4 : harmonicScore * 0.5;

  const raw =
    spectralSNR     * weights.spectralSNR     +
    ibiScore        * weights.ibiScore        +
    coherenceScore  * weights.coherenceScore  +
    Math.min(adjustedHarmonicScore, 1) * weights.harmonicScore +
    chrominanceScore * weights.chrominanceScore +
    spectralPurity  * weights.spectralPurity;

  return parseFloat(Math.min(Math.max(raw, 0), 1).toFixed(4));
}

/**
 * Map authenticity score to a verdict + confidence for the Gemini prompt
 * and fallback verdict path.
 */
export function scoreToVerdict(authenticityScore) {
  let verdict, riskLevel;

  if (authenticityScore >= 0.65) {
    verdict   = 'REAL';
    riskLevel = 'LOW';
  } else if (authenticityScore >= 0.38) {
    verdict   = 'UNCERTAIN';
    riskLevel = 'MEDIUM';
  } else {
    verdict   = 'DEEPFAKE';
    riskLevel = 'HIGH';
  }

  // Confidence: scale the distance from the nearest threshold
  const confidence = Math.round(
    authenticityScore >= 0.65
      ? 50 + (authenticityScore - 0.65) / 0.35 * 50
      : authenticityScore <= 0.38
      ? 50 + (0.38 - authenticityScore) / 0.38 * 50
      : 30 + Math.abs(authenticityScore - 0.515) / 0.135 * 20
  );

  return { verdict, riskLevel, confidence: Math.min(confidence, 97) };
}

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------

/**
 * Full multi-feature signal pipeline.
 *
 * @param {number[]} rawSignal     — single-channel (green or luma) per-frame trace
 * @param {number}   fps           — capture frame rate
 * @param {object}   [opts]
 * @param {Array<{r,g,b}>} [opts.rgbTrace]   — per-frame RGB means for CHROM/POS
 * @param {number[][]}     [opts.roiSignals]  — per-region raw signals for spatial coherence
 *
 * @returns Full signal metrics object consumed by geminiService and fallbackVerdict.
 */
export function processSignal(rawSignal, fps = config.rppg.fps, opts = {}) {
  const { rgbTrace = null, roiSignals = null } = opts;

  // --- 1. Baseline filter (legacy, always computed for Gemini prompt compat) ---
  const filtered = bandpassFilter(rawSignal, fps);

  // --- 2. Choose best available pulse signal ---
  let pulseSignal = filtered;

  if (rgbTrace && rgbTrace.length >= 10) {
    const chrom = bandpassFilter(extractCHROM(rgbTrace), fps);
    const pos   = bandpassFilter(extractPOS(rgbTrace), fps);

    // Pick the channel with highest spectral SNR
    const snrChrom = spectralAnalysis(chrom, fps).spectralSNR;
    const snrPos   = spectralAnalysis(pos,   fps).spectralSNR;
    const snrGreen = spectralAnalysis(filtered, fps).spectralSNR;

    if (snrChrom >= snrPos && snrChrom >= snrGreen) pulseSignal = chrom;
    else if (snrPos >= snrGreen)                     pulseSignal = pos;
    // else: green channel wins, already set
  }

  // --- 3. Spectral analysis on best pulse signal ---
  const spectral = spectralAnalysis(pulseSignal, fps);

  // --- 4. Legacy SNR (for Gemini prompt field compatibility) ---
  const snr = computeSNR(pulseSignal);

  // --- 5. IBI analysis ---
  const ibi = analyzeIBI(pulseSignal, fps);

  // --- 6. Spatial coherence ---
  let coherence = { meanCorrelation: 0, minCorrelation: 0, coherenceScore: 0 };
  if (roiSignals && roiSignals.length >= 2) {
    const filteredROIs = roiSignals.map(s => bandpassFilter(s, fps));
    coherence = spatialCoherence(filteredROIs);
  } else if (rgbTrace) {
    // Derive pseudo-ROIs from individual channels as a fallback
    const rChannel = bandpassFilter(rgbTrace.map(p => p.r), fps);
    const gChannel = bandpassFilter(rgbTrace.map(p => p.g), fps);
    const bChannel = bandpassFilter(rgbTrace.map(p => p.b), fps);
    coherence = spatialCoherence([rChannel, gChannel, bChannel]);
  }

  // --- 7. Chrominance consistency ---
  const chrominanceScore = rgbTrace ? chrominanceConsistency(rgbTrace) : 0.5;

  // --- 8. Composite authenticity score ---
  const authenticityScore = computeAuthenticityScore({
    spectralSNR:     spectral.spectralSNR,
    harmonicScore:   spectral.harmonicScore,
    spectralPurity:  spectral.spectralPurity,
    ibiScore:        ibi.ibiScore,
    coherenceScore:  coherence.coherenceScore,
    chrominanceScore,
  });

  const { verdict, riskLevel, confidence } = scoreToVerdict(authenticityScore);

  // BPM: prefer spectral estimate, fall back to autocorrelation
  const bpm = spectral.bpm || estimateBPM(filtered, fps);
  const amplitude = computeAmplitude(pulseSignal);
  const regularity = classifyRegularity(snr);

  return {
    // ---- Legacy fields (Gemini prompt + fallbackVerdict compatibility) ----
    filtered,
    snr:        parseFloat(snr.toFixed(3)),
    bpm,
    amplitude:  parseFloat(amplitude.toFixed(4)),
    regularity,
    frameCount: rawSignal.length,

    // ---- Extended biometric features ----
    spectral,
    ibi,
    coherence,
    chrominanceScore,
    authenticityScore,

    // ---- Pre-computed verdict for signal-only path ----
    signalVerdict:     verdict,
    signalRiskLevel:   riskLevel,
    signalConfidence:  confidence,
  };
}