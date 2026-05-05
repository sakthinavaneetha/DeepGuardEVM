import { useRef, useCallback } from 'react';
import { extractROIGreen } from '../utils/signalProcessing.js';

const FRAME_BUFFER   = 90;
const KEYFRAME_EVERY = 15;
const MAX_KEYFRAMES  = 6;
const TARGET_FPS     = 30;
const FRAME_INTERVAL = 1000 / TARGET_FPS; // ~33ms

/**
 * useCapture — manages webcam / video frame capture.
 * Returns refs and capture utilities.
 */
export function useCapture({ onProgress, onSignalUpdate, onComplete }) {
  const videoRef     = useRef(null);
  const canvasRef    = useRef(null);
  const streamRef    = useRef(null);
  const rafRef       = useRef(null);
  const signalRef    = useRef([]);
  const framesRef    = useRef([]);
  const frameCountRef = useRef(0);
  const doneRef      = useRef(false); // guard against double-completion

  // ─── reset ───────────────────────────────────────────────────────────────
  const reset = useCallback(() => {
    doneRef.current = false;

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }

    signalRef.current    = [];
    framesRef.current    = [];
    frameCountRef.current = 0;

    const video = videoRef.current;
    if (video) {
      video.ontimeupdate = null;
      video.onloadeddata = null;
      video.srcObject    = null;
      video.src          = '';
      video.load();
    }
  }, []);

  // ─── single-frame extraction ──────────────────────────────────────────────
  /**
   * Draws the current video frame to canvas, extracts the green ROI value,
   * optionally saves a keyframe, updates progress, and fires onComplete when
   * the buffer is full.
   *
   * Returns true if the buffer is now full (caller should stop the loop).
   */
  const captureFrame = useCallback(() => {
    // Safety guard — never process after we've already called onComplete
    if (doneRef.current) return true;

    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return false;

    // Don't try to draw if the video has no valid dimensions yet
    if (video.videoWidth === 0 || video.videoHeight === 0) return false;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const greenVal = extractROIGreen(ctx, canvas);
    signalRef.current.push(greenVal);

    const count = frameCountRef.current;
    if (count % KEYFRAME_EVERY === 0 && framesRef.current.length < MAX_KEYFRAMES) {
      framesRef.current.push(
        canvas.toDataURL('image/jpeg', 0.5).split(',')[1]
      );
    }
    frameCountRef.current++;

    const collected = signalRef.current.length;
    onProgress(Math.min(100, Math.round((collected / FRAME_BUFFER) * 100)));
    onSignalUpdate([...signalRef.current]);

    if (collected >= FRAME_BUFFER) {
      doneRef.current = true;
      return true; // signal the caller to stop
    }
    return false;
  }, [onProgress, onSignalUpdate]);

  // ─── completion helper ────────────────────────────────────────────────────
  const finish = useCallback((stopStream = true) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (stopStream && streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    onComplete({
      signal: [...signalRef.current],
      frames: [...framesRef.current],
    });
  }, [onComplete]);

  // ─── webcam ──────────────────────────────────────────────────────────────
  const startWebcam = useCallback(async () => {
    reset();

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, frameRate: TARGET_FPS },
    });
    streamRef.current = stream;

    const video  = videoRef.current;
    const canvas = canvasRef.current;

    video.srcObject = stream;
    video.src       = ''; // clear any previous file src

    // Set canvas dimensions once we know the real track settings
    const track    = stream.getVideoTracks()[0];
    const settings = track.getSettings();
    canvas.width   = settings.width  || 640;
    canvas.height  = settings.height || 480;

    await video.play();

    // RAF loop — throttled to TARGET_FPS
    let lastTs = 0;
    const loop = (ts) => {
      // Re-check doneRef at the top of every tick
      if (doneRef.current) return;

      rafRef.current = requestAnimationFrame(loop);

      if (ts - lastTs < FRAME_INTERVAL) return;
      lastTs = ts;

      const full = captureFrame();
      if (full) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        finish(true);
      }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [reset, captureFrame, finish]);

  // ─── file video ───────────────────────────────────────────────────────────
  const startVideo = useCallback((file) => {
    reset();

    const url    = URL.createObjectURL(file);
    const video  = videoRef.current;
    const canvas = canvasRef.current;

    video.srcObject = null;
    video.src       = url;
    video.muted     = true; // required for autoplay in many browsers

    video.onloadeddata = () => {
      canvas.width  = video.videoWidth  || 640;
      canvas.height = video.videoHeight || 480;
      video.play().catch(console.error);
    };

    // ontimeupdate only fires ~4×/s in most browsers — not suitable for
    // 30 fps extraction. We drive the loop with requestAnimationFrame instead.
    let lastTs = 0;
    const loop = (ts) => {
      if (doneRef.current) return;

      rafRef.current = requestAnimationFrame(loop);

      // Skip if the video hasn't loaded or has ended
      if (video.readyState < 2 || video.paused || video.ended) return;
      if (ts - lastTs < FRAME_INTERVAL) return;
      lastTs = ts;

      const full = captureFrame();
      if (full) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        video.pause();
        URL.revokeObjectURL(url); // free memory
        finish(false);            // no stream to stop for file mode
      }
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [reset, captureFrame, finish]);

  return { videoRef, canvasRef, startWebcam, startVideo, reset };
}