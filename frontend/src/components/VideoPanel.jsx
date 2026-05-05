import React from 'react';
import './VideoPanel.css';

export function VideoPanel({ videoRef, canvasRef, status }) {
  const isCapturing = status === 'capturing';
  const isIdle = status === 'idle';

  return (
    <div className="video-panel">
      <video
        ref={videoRef}
        muted
        playsInline
        className={`video-el ${isCapturing ? 'video-el--active' : ''}`}
      />
      <canvas ref={canvasRef} className="canvas-el" />

      {isCapturing && (
        <div className="roi-overlay">
          <div className="roi-box">
            <span className="roi-corner roi-corner--tl" />
            <span className="roi-corner roi-corner--tr" />
            <span className="roi-corner roi-corner--bl" />
            <span className="roi-corner roi-corner--br" />
          </div>
          <div className="roi-label">FOREHEAD ROI</div>
        </div>
      )}

      {isIdle && (
        <div className="video-idle">
          <div className="idle-hex">⬡</div>
          <div className="idle-text">NO SIGNAL</div>
          <div className="idle-sub">Select an input source above</div>
        </div>
      )}

      {status === 'analyzing' && (
        <div className="video-overlay-text">
          <div className="overlay-spinner" />
          <span>PROCESSING...</span>
        </div>
      )}

      <div className="video-corner-tl" />
      <div className="video-corner-tr" />
      <div className="video-corner-bl" />
      <div className="video-corner-br" />
    </div>
  );
}
