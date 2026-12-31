import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import apiRouter from './routes';

export function createApiApp(): Express {
  const app = express();

  // Security headers (relaxed CSP so Vite dev / embedded preview iframes render cleanly)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Restricted CORS allowlist — never wildcard '*' on authenticated APIs
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const isLocalDevOrigin =
          env.nodeEnv !== 'production' &&
          (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'));
        const allowed =
          env.clientOrigins.includes(origin) ||
          origin.endsWith('.run.app') ||
          isLocalDevOrigin;
        return allowed ? callback(null, true) : callback(null, false);
      },
      credentials: false,
      allowedHeaders: ['Content-Type', 'Authorization'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  app.use('/api', apiRouter);
  app.use('/api/*', notFoundHandler);
  app.use(errorHandler);

  return app;
}
