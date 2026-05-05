/**
 * Client-side signal processing utilities.
 * Used for LIVE chart rendering only.
 * Authoritative DSP runs on the backend.
 */

export function extractROIGreen(ctx, canvas) {
  const cx = Math.floor(canvas.width / 2);
  const cy = Math.floor(canvas.height * 0.25);
  const half = 40;
  const x = Math.max(0, cx - half);
  const y = Math.max(0, cy - half);
  const w = Math.min(canvas.width - x, half * 2);
  const h = Math.min(canvas.height - y, half * 2);
  const data = ctx.getImageData(x, y, w, h).data;
  let g = 0, count = 0;
  for (let i = 0; i < data.length; i += 4) { g += data[i + 1]; count++; }
  return count ? g / count : 0;
}

export function bandpassFilterLive(signal, fps = 30) {
  const lowFreq = 0.75, highFreq = 3.0;
  const dt = 1 / fps;
  const RC_low = 1 / (2 * Math.PI * highFreq);
  const RC_high = 1 / (2 * Math.PI * lowFreq);
  const al = dt / (RC_low + dt);
  const ah = RC_high / (RC_high + dt);
  const out = [];
  let prevIn = signal[0] ?? 0, prevLow = signal[0] ?? 0, prevOut = 0;
  for (let i = 0; i < signal.length; i++) {
    const low = prevLow + al * (signal[i] - prevLow);
    const high = ah * (prevOut + signal[i] - prevIn);
    out.push(high);
    prevLow = low; prevIn = signal[i]; prevOut = high;
  }
  return out;
}
