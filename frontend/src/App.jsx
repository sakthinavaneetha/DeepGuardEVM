import React, { useState, useCallback, useEffect } from 'react';
import { Header } from './components/Header.jsx';
import { InputPanel } from './components/InputPanel.jsx';
import { VideoPanel } from './components/VideoPanel.jsx';
import { MetricsPanel } from './components/MetricsPanel.jsx';
import { PulseChart } from './components/PulseChart.jsx';
import { ResultPanel } from './components/ResultPanel.jsx';
import { useCapture } from './hooks/useCapture.js';
import { useLogger } from './hooks/useLogger.js';
import { bandpassFilterLive } from './utils/signalProcessing.js';
import { api } from './utils/api.js';
import './styles/App.css';

export default function App() {
  const [status, setStatus] = useState('idle'); // idle | capturing | analyzing | done | error
  const [progress, setProgress] = useState(0);
  const [filteredSignal, setFilteredSignal] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [serverOnline, setServerOnline] = useState(null);

  const { logs, log, clearLogs } = useLogger();

  useEffect(() => {
    api.health()
      .then(() => setServerOnline(true))
      .catch(() => setServerOnline(false));
  }, []);

  const handleProgress = useCallback((pct) => setProgress(pct), []);

  const handleSignalUpdate = useCallback((signal) => {
    if (signal.length > 5) {
      const filtered = bandpassFilterLive(signal);
      setFilteredSignal(filtered.slice(-60));
    }
  }, []);

  const handleCaptureComplete = useCallback(async ({ signal, frames }) => {
    setStatus('analyzing');
    setErrorMsg(null);
    log('Capture complete — sending to backend for analysis...', 'info');
    log(`Signal: ${signal.length} samples | Keyframes: ${frames.length}`, 'info');

    try {
      const data = await api.fullAnalysis(signal, frames);
      setMetrics(data.signalData);
      if (data.filteredSignal?.length) setFilteredSignal(data.filteredSignal);
      setResult(data);
      setStatus('done');
      log(`SNR: ${data.signalData.snr} dB | BPM: ${data.signalData.bpm} | Regularity: ${data.signalData.regularity}`, 'info');
      log(
        `VERDICT: ${data.verdict} — ${data.confidence}% confidence`,
        data.verdict === 'REAL' ? 'success' : data.verdict === 'DEEPFAKE' ? 'error' : 'warn'
      );
      if (data.fallback) log('⚠ Gemini unavailable — signal-only verdict used', 'warn');
    } catch (err) {
      const isAuthError = err.status === 401;
      const msg = isAuthError
        ? `Gemini API key error: ${err.message}`
        : `Analysis failed: ${err.message}`;
      log(msg, 'error');
      if (err.hint) log(`Hint: ${err.hint}`, 'warn');
      setErrorMsg({ message: msg, hint: err.hint, isAuthError });
      setStatus('error');
    }
  }, [log]);

  const { videoRef, canvasRef, startWebcam, startVideo, reset: resetCapture } = useCapture({
    onProgress: handleProgress,
    onSignalUpdate: handleSignalUpdate,
    onComplete: handleCaptureComplete,
  });

  const handleWebcam = useCallback(async () => {
    resetCapture();
    setStatus('capturing');
    setProgress(0);
    setFilteredSignal([]);
    setMetrics(null);
    setResult(null);
    setErrorMsg(null);
    clearLogs();
    log('Initializing webcam...', 'info');
    try {
      await startWebcam();
      log('Webcam active — capturing rPPG signal...', 'success');
    } catch (e) {
      log('Webcam error: ' + e.message, 'error');
      setStatus('error');
    }
  }, [resetCapture, startWebcam, log, clearLogs]);

  const handleUpload = useCallback((file) => {
    resetCapture();
    setStatus('capturing');
    setProgress(0);
    setFilteredSignal([]);
    setMetrics(null);
    setResult(null);
    setErrorMsg(null);
    clearLogs();
    log(`Processing: ${file.name}`, 'info');
    startVideo(file);
    log('Extracting rPPG signal from video frames...', 'success');
  }, [resetCapture, startVideo, log, clearLogs]);

  const handleReset = useCallback(() => {
    resetCapture();
    setStatus('idle');
    setProgress(0);
    setFilteredSignal([]);
    setMetrics(null);
    setResult(null);
    setErrorMsg(null);
    clearLogs();
  }, [resetCapture, clearLogs]);

  const busy = status === 'capturing' || status === 'analyzing';

  return (
    <div className="app">
      <div className="app-scanline" />
      <Header serverOnline={serverOnline} />
      <main className="app-main">
        <div className="app-grid">
          <div className="col-left">
            <InputPanel
              status={status}
              busy={busy}
              progress={progress}
              errorMsg={errorMsg}
              onWebcam={handleWebcam}
              onUpload={handleUpload}
              onReset={handleReset}
            />
            <VideoPanel videoRef={videoRef} canvasRef={canvasRef} status={status} />
          </div>
          <div className="col-right">
            <MetricsPanel metrics={metrics} status={status} logs={logs} />
            {filteredSignal.length > 5 && <PulseChart signal={filteredSignal} status={status} />}
            {result && <ResultPanel result={result} />}
          </div>
        </div>
      </main>
    </div>
  );
}
