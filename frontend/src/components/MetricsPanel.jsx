import React, { useRef, useEffect } from 'react';
import './MetricsPanel.css';

function MetricBox({ label, value, unit, color }) {
  const style = color ? { color } : {};
  return (
    <div className={`metric-box ${color ? 'metric-box--colored' : ''}`} style={color ? { borderColor: `${color}33` } : {}}>
      <div className="metric-label">{label}</div>
      <div className="metric-value" style={style}>
        {value ?? '—'}
        {unit && value != null && <span className="metric-unit"> {unit}</span>}
      </div>
    </div>
  );
}

export function MetricsPanel({ metrics, status, logs }) {
  const logRef = useRef(null);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  const snr = metrics ? parseFloat(metrics.snr) : null;
  const snrColor = snr === null ? null : snr > 4 ? 'var(--accent3)' : snr > 2 ? 'var(--warn)' : 'var(--accent2)';

  return (
    <div className="card metrics-panel">
      <div className="card-title">BIOMETRIC SIGNAL METRICS</div>

      <div className="metrics-grid">
        <MetricBox label="SNR" value={metrics?.snr} unit="dB" color={snrColor} />
        <MetricBox label="HEART RATE" value={metrics?.bpm} unit="BPM" />
        <MetricBox label="AMPLITUDE" value={metrics?.amplitude} />
        <MetricBox label="REGULARITY" value={metrics?.regularity} />
        <MetricBox label="FRAMES" value={metrics?.frameCount} />
        <MetricBox label="STATUS" value={status.toUpperCase()} />
      </div>

      <div className="log-wrap">
        <div className="log-header">
          <span className="log-title">SYSTEM LOG</span>
          <span className="log-count">{logs.length} entries</span>
        </div>
        <div className="log-body" ref={logRef}>
          {logs.length === 0 && <div className="log-empty">Awaiting input...</div>}
          {logs.map((entry, i) => (
            <div key={i} className={`log-entry log-entry--${entry.type}`}>
              <span className="log-ts">
                {new Date(entry.ts).toLocaleTimeString('en', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="log-msg">{entry.msg}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
