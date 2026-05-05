import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  // Use the stable GA model name — works with all standard API keys
  geminiModel: 'gemini-2.5-flash',
  geminiApiBase: 'https://generativelanguage.googleapis.com/v1beta/models',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:4173').split(','),
  maxFileSizeMB: 50,
  maxFramesForAI: 6,
  rppg: {
    frameBuffer: 90,
    fps: 30,
    lowFreqHz: 0.75,
    highFreqHz: 3.0,
  },
};
