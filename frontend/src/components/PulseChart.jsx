import React, { useRef, useEffect } from 'react';
import './PulseChart.css';

export function PulseChart({ signal, status }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !signal.length) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);

    // Grid lines
    ctx.strokeStyle = 'rgba(26,58,85,0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (H / 4) * i);
      ctx.lineTo(W, (H / 4) * i);
      ctx.stroke();
    }
    // Vertical grid
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo((W / 6) * i, 0);
      ctx.lineTo((W / 6) * i, H);
      ctx.stroke();
    }

    const min = Math.min(...signal);
    const max = Math.max(...signal);
    const range = max - min || 1;

    // Waveform gradient
    const lineGrad = ctx.createLinearGradient(0, 0, W, 0);
    lineGrad.addColorStop(0, 'rgba(0,212,255,0.4)');
    lineGrad.addColorStop(0.5, 'rgba(0,212,255,0.9)');
    lineGrad.addColorStop(1, 'rgba(57,255,122,1)');

    ctx.beginPath();
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.shadowColor = '#00d4ff';
    ctx.shadowBlur = 8;

    signal.forEach((v, i) => {
      const x = (i / (signal.length - 1)) * W;
      const y = H - ((v - min) / range) * H * 0.82 - H * 0.09;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Area fill
    ctx.shadowBlur = 0;
    const lastX = W;
    const lastY = H - ((signal[signal.length - 1] - min) / range) * H * 0.82 - H * 0.09;
    ctx.lineTo(lastX, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    const fillGrad = ctx.createLinearGradient(0, 0, 0, H);
    fillGrad.addColorStop(0, 'rgba(0,212,255,0.1)');
    fillGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = fillGrad;
    ctx.fill();
  }, [signal]);

  return (
    <div className="card pulse-chart">
      <div className="card-title">
        rPPG WAVEFORM — Bandpass Filtered (0.75–3.0 Hz)
        {status === 'capturing' && <span className="live-tag">● LIVE</span>}
      </div>
      <canvas
        ref={canvasRef}
        className="pulse-canvas"
        width={620}
        height={100}
      />
      <div className="pulse-axis">
        <span>45 BPM</span>
        <span>Signal amplitude (green channel ΔG)</span>
        <span>180 BPM</span>
      </div>
    </div>
  );
}
