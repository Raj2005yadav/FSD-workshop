import mongoose from 'mongoose';
import { env } from './env';

let connectionError: string | null = null;
let isPlaceholderUri = false;

function detectPlaceholderReason(uri: string): string | null {
  if (/xxxxx/i.test(uri)) {
    return 'MONGODB_URI still contains the example hostname "xxxxx". Copy the real cluster URL from MongoDB Atlas → Connect → Drivers.';
  }
  if (/<[^>]+>/.test(uri)) {
    return 'MONGODB_URI still contains angle-bracket placeholders (like <password> or <db_password>). Replace them with your real database username/password without < >. ';
  }
  if (/your[_-]?(?:username|password|cluster|uri|mongodb)|replace_with|example\.com/i.test(uri)) {
    return 'MONGODB_URI still contains example placeholder text. Replace it with your real MongoDB Atlas connection string.';
  }
  return null;
}

function formatDbError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unable to connect to MongoDB.';
  if (/querySrv ENOTFOUND|ENOTFOUND/i.test(raw)) {
    return 'MongoDB cluster hostname could not be resolved. Check your MONGODB_URI in Settings → Secrets or backend/.env.';
  }
  if (/ECONNREFUSED/i.test(raw)) {
    return 'MongoDB refused the connection. Start your local MongoDB server (mongod) or switch MONGODB_URI to a reachable Atlas cluster.';
  }
  if (/authentication failed|bad auth/i.test(raw)) {
    return 'MongoDB authentication failed. Verify the database username and password in MONGODB_URI (Atlas → Database Access).';
  }
  if (/timed out|ServerSelectionTimeout/i.test(raw)) {
    return 'Connection to MongoDB timed out. In MongoDB Atlas → Network Access, allow 0.0.0.0/0 and try again.';
  }
  return raw;
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export function getDbStatus(): {
  connected: boolean;
  readyState: number;
  error: string | null;
  configured: boolean;
  placeholder: boolean;
} {
  return {
    connected: isDbConnected(),
    readyState: mongoose.connection.readyState,
    error: connectionError,
    configured: Boolean(env.mongoUri) && !isPlaceholderUri,
    placeholder: isPlaceholderUri,
  };
}

export async function connectDB(): Promise<boolean> {
  if (!env.mongoUri) {
    isPlaceholderUri = false;
    connectionError =
      'MONGODB_URI is not set. Add it in Settings → Secrets (or backend/.env locally).';
    console.warn(`[BracketBuzz DB] ${connectionError} Database API routes will return HTTP 503.`);
    return false;
  }

  const placeholderReason = detectPlaceholderReason(env.mongoUri);
  if (placeholderReason) {
    isPlaceholderUri = true;
    connectionError = placeholderReason.trim();
    console.warn(`[BracketBuzz DB] ${connectionError}`);
    return false;
  }

  isPlaceholderUri = false;

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    connectionError = null;
    console.log(`[BracketBuzz DB] Connected to MongoDB (${mongoose.connection.name}).`);
    return true;
  } catch (err) {
    connectionError = formatDbError(err);
    console.warn(`[BracketBuzz DB] ${connectionError}`);
    return false;
  }
}

export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
