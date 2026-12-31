import type { NextFunction, Request, Response } from 'express';
import { getDbStatus, isDbConnected } from '../config/db';
import { ApiError } from '../utils/ApiError';

export function requireDb(_req: Request, _res: Response, next: NextFunction): void {
  if (!isDbConnected()) {
    const status = getDbStatus();
    next(
      new ApiError(
        503,
        status.error ||
          (status.configured
            ? 'MongoDB is currently unreachable. Verify the database server and MONGODB_URI.'
            : 'MongoDB is not configured. Set MONGODB_URI in Settings → Secrets or backend/.env and restart the server.')
      )
    );
    return;
  }
  next();
}
