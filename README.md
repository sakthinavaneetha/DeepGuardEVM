# DeepGuard EVM
### Forensic Synthetic Media Detector — Full-Stack Application

Detects deepfakes using **Eulerian Video Magnification (EVM)** and **remote photoplethysmography (rPPG)**, powered by **Gemini 2.5 Flash** visual forensics.

```
deepguard/
├── backend/          Node.js + Express API
│   ├── config/       Central configuration
│   └── src/
│       ├── server.js         Express entry point
│       ├── routes/           Route definitions
│       ├── controllers/      Request handlers
│       ├── services/         Signal processing + Gemini
│       └── middleware/       Validation, error handling
│
├── frontend/         React + Vite SPA
│   └── src/
│       ├── App.jsx           Root component + state
│       ├── components/       UI components
│       ├── hooks/            useCapture, useLogger
│       ├── utils/            api.js, signalProcessing.js
│       └── styles/           CSS design system
│
└── docker-compose.yml
```

---

## Quick Start

### Prerequisites
- Node.js 20+
- A Gemini API key from https://aistudio.google.com/app/apikey

---

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=your_key_here
npm install
npm run dev
# → Listening on http://localhost:3001
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
# → http://localhost:5173
```

Open **http://localhost:5173** in Chrome or Edge.

---

## API Reference

### `GET /api/health`
Returns server status and Gemini key configuration state.

### `POST /api/analysis/signal`
Server-side DSP only (no Gemini).
```json
{ "signal": [120.4, 121.1, ...], "fps": 30 }
```
Returns: `{ snr, bpm, amplitude, regularity, frameCount, filtered }`

### `POST /api/analysis/forensic`
Gemini visual analysis only (pre-computed signal data).
```json
{
  "frames": ["<base64-jpeg>", ...],
  "signalData": { "snr": "4.12", "bpm": 72, "amplitude": "0.0182", "regularity": "Periodic", "frameCount": 90 }
}
```

### `POST /api/analysis/full`
**Main endpoint** — runs both signal processing and Gemini in one call.
```json
{ "signal": [...], "frames": ["<base64>", ...], "fps": 30 }
```

---

## How It Works

| Stage | Where | Detail |
|-------|-------|--------|
| Frame capture | Browser | Webcam or video file, 90 frames @ 30fps |
| ROI extraction | Browser | 80×80px forehead, green channel |
| Signal → Backend | HTTP POST | Raw green-channel values + JPEG keyframes |
| Bandpass filter | Backend | IIR 0.75–3.0 Hz (45–180 BPM) |
| SNR computation | Backend | Key deepfake discriminator |
| BPM estimation | Backend | Autocorrelation |
| Gemini analysis | Backend | Frames + biometrics → structured verdict |
| Result | Browser | Verdict, confidence, risk, findings |

**The key insight:** A high-quality deepfake may look visually perfect but will have zero or arrhythmic rPPG signal — it cannot fake a heartbeat.

| SNR | Interpretation |
|-----|----------------|
| > 5 dB | Strong biological pulse → likely REAL |
| 2–5 dB | Weak signal → UNCERTAIN |
| < 2 dB | No pulse detected → likely DEEPFAKE |

---

## Docker

```bash
# Set your Gemini key first
GEMINI_API_KEY=your_key docker-compose up --build
```

Frontend: http://localhost:5173  
Backend:  http://localhost:3001

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Server port |
| `NODE_ENV` | `development` | Environment |
| `GEMINI_API_KEY` | — | **Required** |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | CORS origins |

### Frontend (`frontend/.env`)
| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_BASE_URL` | `''` (proxied) | Backend URL in production |
