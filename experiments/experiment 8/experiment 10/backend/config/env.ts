import crypto from 'crypto';
import dotenv from 'dotenv';
import path from 'path';

// Load backend/.env if present, then root .env
dotenv.config({ path: path.resolve(process.cwd(), 'backend', '.env') });
dotenv.config();

const rawJwtSecret = process.env.JWT_SECRET?.trim();
let fallbackSecretWarningLogged = false;
const ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  if (rawJwtSecret && rawJwtSecret.length >= 16) {
    return rawJwtSecret;
  }
  if (!fallbackSecretWarningLogged) {
    fallbackSecretWarningLogged = true;
    console.warn(
      '[BracketBuzz Backend] WARNING: JWT_SECRET is unset or too short. Using an ephemeral in-memory secret for this session. Configure JWT_SECRET in .env before deploying.'
    );
  }
  return ephemeralFallbackSecret;
}

export const env = {
  port: Number(process.env.BACKEND_PORT || process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI?.trim() || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
};
