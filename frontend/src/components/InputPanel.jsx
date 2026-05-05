import React, { useRef } from 'react';
import './InputPanel.css';

export function InputPanel({ status, busy, progress, errorMsg, onWebcam, onUpload, onReset }) {
  const fileRef = useRef(null);
  const isCapturing = status === 'capturing';
  const isAnalyzing = status === 'analyzing';
  const isDone = status === 'done';
  const isError = status === 'error';

  return (
    <div className="card input-panel">
      <div className="card-title">INPUT SOURCE</div>

      <div className="input-buttons">
        <button className="inp-btn inp-btn--webcam" onClick={onWebcam} disabled={busy}>
          <span className="inp-btn__icon">◉</span>
          <span className="inp-btn__label">LIVE WEBCAM</span>
          <span className="inp-btn__sub">Real-time rPPG</span>
        </button>

        <button className="inp-btn inp-btn--upload" onClick={() => fileRef.current?.click()} disabled={busy}>
          <span className="inp-btn__icon">⬡</span>
          <span className="inp-btn__label">UPLOAD VIDEO</span>
          <span className="inp-btn__sub">Forensic audit</span>
        </button>

        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          style={{ display: 'none' }}
          onChange={e => { if (e.target.files?.[0]) onUpload(e.target.files[0]); e.target.value = ''; }}
        />
      </div>

      {(busy || isDone || isError) && (
        <button className="reset-btn" onClick={onReset}>↺ RESET</button>
      )}

      {isCapturing && (
        <div className="progress-wrap">
          <div className="progress-header">
            <span className="progress-blink" />
            <span className="progress-label">CAPTURING FRAMES</span>
            <span className="progress-pct">{progress}%</span>
          </div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="progress-sub">Sampling rPPG — {Math.round(progress * 0.9)} / 90 frames</div>
        </div>
      )}

      {isAnalyzing && (
        <div className="analyzing-row">
          <div className="spinner" />
          <span>BACKEND FORENSIC ANALYSIS IN PROGRESS...</span>
        </div>
      )}

      {isError && errorMsg && (
        <div className={`error-box ${errorMsg.isAuthError ? 'error-box--auth' : ''}`}>
          <div className="error-box__title">
            {errorMsg.isAuthError ? '⚠ GEMINI API KEY ERROR' : '✗ ANALYSIS FAILED'}
          </div>
          <div className="error-box__msg">{errorMsg.message}</div>
          {errorMsg.hint && (
            <div className="error-box__hint">{errorMsg.hint}</div>
          )}
          {errorMsg.isAuthError && (
            <a
              className="error-box__link"
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
            >
              → Get a valid API key at aistudio.google.com
            </a>
          )}
        </div>
      )}
    </div>
  );
}
