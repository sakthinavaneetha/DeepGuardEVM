import React from 'react';
import './ResultPanel.css';

const VERDICT = {
  REAL:      { color: 'var(--accent3)', label: 'AUTHENTIC',  icon: '✓', bg: 'rgba(57,255,122,0.05)' },
  DEEPFAKE:  { color: 'var(--accent2)', label: 'SYNTHETIC',  icon: '✗', bg: 'rgba(255,60,110,0.05)' },
  UNCERTAIN: { color: 'var(--warn)',    label: 'UNCERTAIN',  icon: '?', bg: 'rgba(255,170,0,0.05)'  },
};

const RISK_COLOR = {
  LOW:    'var(--accent3)',
  MEDIUM: 'var(--warn)',
  HIGH:   'var(--accent2)',
};

function ConfidenceArc({ value, color }) {
  const r = 24;
  const circ = 2 * Math.PI * r;
  const dash = (value / 100) * circ;
  return (
    <svg viewBox="0 0 60 60" className="conf-svg" aria-label={`Confidence: ${value}%`}>
      <circle cx="30" cy="30" r={r} fill="none" stroke="var(--border)" strokeWidth="4" />
      <circle
        cx="30" cy="30" r={r}
        fill="none"
        stroke={color}
        strokeWidth="4"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform="rotate(-90 30 30)"
        style={{ filter: `drop-shadow(0 0 4px ${color})`, transition: 'stroke-dasharray 0.6s ease' }}
      />
      <text x="30" y="35" textAnchor="middle" fill={color} fontSize="11" fontFamily="var(--font-mono)" fontWeight="600">
        {value}%
      </text>
    </svg>
  );
}

export function ResultPanel({ result }) {
  if (!result) return null;
  const cfg = VERDICT[result.verdict] || VERDICT.UNCERTAIN;

  return (
    <div className="card result-panel" style={{ borderColor: cfg.color, background: cfg.bg }}>
      {/* Header */}
      <div className="result-header">
        <div className="result-icon" style={{ color: cfg.color }}>{cfg.icon}</div>
        <div className="result-title-wrap">
          <div className="result-verdict" style={{ color: cfg.color }}>{cfg.label}</div>
          <div className="result-sub">
            {result.fallback ? '⚠ Signal-only verdict' : 'Gemini + rPPG multimodal'}
          </div>
        </div>
        <div className="conf-ring">
          <ConfidenceArc value={result.confidence} color={cfg.color} />
        </div>
      </div>

      {/* Risk level */}
      <div className="risk-row">
        <span className="risk-label">RISK LEVEL</span>
        <span
          className="badge"
          style={{ color: RISK_COLOR[result.risk_level], borderColor: RISK_COLOR[result.risk_level] }}
        >
          {result.risk_level}
        </span>
        {result.signalData && (
          <span className="snr-pill" style={{ color: cfg.color }}>
            SNR {result.signalData.snr} dB · {result.signalData.bpm} BPM
          </span>
        )}
      </div>

      {/* Assessments */}
      <div className="assessment-grid">
        <div className="assessment-block">
          <div className="assessment-label">rPPG ASSESSMENT</div>
          <div className="assessment-body">{result.rppg_assessment}</div>
        </div>
        <div className="assessment-block">
          <div className="assessment-label">VISUAL ASSESSMENT</div>
          <div className="assessment-body">{result.visual_assessment}</div>
        </div>
      </div>

      {/* Key findings */}
      <div className="findings-wrap">
        <div className="findings-label">KEY FINDINGS</div>
        {(result.key_findings || []).map((f, i) => (
          <div key={i} className="finding">
            <span className="finding-bullet" style={{ color: cfg.color }}>›</span>
            <span className="finding-text">{f}</span>
          </div>
        ))}
      </div>

      {/* Plain-language explanation */}
      <div className="explanation">
        <div className="explanation-label">SUMMARY</div>
        <div className="explanation-body">{result.explanation}</div>
      </div>

      <div className="result-footer">
        <span>Analyzed at {result.analyzedAt ? new Date(result.analyzedAt).toLocaleTimeString() : '—'}</span>
        {result.fallback && <span className="fallback-badge">SIGNAL-ONLY MODE</span>}
      </div>
    </div>
  );
}
