import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env, getJwtSecret } from '../config/env';
import { UserModel, type IUser, type UserRole } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export interface AuthJwtPayload {
  sub: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

export function signAccessToken(user: IUser): string {
  const payload: AuthJwtPayload = {
    sub: String(user._id),
    role: user.role,
  };
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export const authenticate = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication required. Please sign in to continue.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new ApiError(401, 'Authentication token is missing.');
  }

  let decoded: AuthJwtPayload;
  try {
    decoded = jwt.verify(token, getJwtSecret()) as AuthJwtPayload;
  } catch {
    throw new ApiError(401, 'Invalid or expired authentication token.');
  }

  if (!decoded.sub) {
    throw new ApiError(401, 'Invalid token payload.');
  }

  // Always load authoritative role & user record from MongoDB — never trust client/token claims alone
  const user = await UserModel.findById(decoded.sub);
  if (!user) {
    throw new ApiError(401, 'Account associated with this token no longer exists.');
  }

  req.user = user;
  next();
});

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'Authentication required.'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new ApiError(
          403,
          `Access denied. This action requires one of these roles: ${allowedRoles.join(', ')}.`
        )
      );
      return;
    }
    next();
  };
}
