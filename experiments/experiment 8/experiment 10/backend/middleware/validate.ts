import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import type { ZodSchema } from 'zod';
import { ApiError } from '../utils/ApiError';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      next(new ApiError(400, issues[0]?.message || 'Validation failed.', issues));
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateObjectId(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const value = req.params[paramName];
    if (!value || !mongoose.Types.ObjectId.isValid(value)) {
      next(new ApiError(400, `Invalid identifier provided for '${paramName}'.`));
      return;
    }
    next();
  };
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
