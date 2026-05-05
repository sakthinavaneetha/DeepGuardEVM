const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    const errData = json?.error || {};
    const msg = errData.message || `HTTP ${res.status}`;
    const hint = errData.hint || null;
    const err = new Error(msg);
    err.status = res.status;
    err.hint = hint;
    throw err;
  }
  return json.data;
}

export const api = {
  health: () => request('/api/health'),

  /** Run full pipeline: signal processing + Gemini forensics */
  fullAnalysis: (signal, frames, fps = 30) =>
    request('/api/analysis/full', {
      method: 'POST',
      body: JSON.stringify({ signal, frames, fps }),
    }),

  /** Signal processing only */
  analyzeSignal: (signal, fps = 30) =>
    request('/api/analysis/signal', {
      method: 'POST',
      body: JSON.stringify({ signal, fps }),
    }),

  /** Gemini forensics only */
  forensic: (frames, signalData) =>
    request('/api/analysis/forensic', {
      method: 'POST',
      body: JSON.stringify({ frames, signalData }),
    }),
};
