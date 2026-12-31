import type { Server as HttpServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env, getJwtSecret } from '../config/env';
import type { AuthJwtPayload } from '../middleware/auth';
import { UserModel, type UserRole } from '../models/User';

export interface SocketUser {
  id: string;
  role: UserRole | 'viewer';
  name: string;
}

declare module 'socket.io' {
  interface SocketData {
    user: SocketUser;
  }
}

let ioInstance: SocketIOServer | null = null;

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  const isLocalDevOrigin =
    env.nodeEnv !== 'production' &&
    (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'));
  return (
    env.clientOrigins.includes(origin) ||
    origin.endsWith('.run.app') ||
    isLocalDevOrigin
  );
}

/**
 * Attaches Socket.io to the existing Node HTTP server on the same port.
 * Security rules:
 *  - Restricted CORS allowlist matching Express.
 *  - Optional JWT auth on handshake; if provided, verifies signature and loads
 *    authoritative role from MongoDB. Invalid tokens are rejected.
 *  - Unauthenticated clients join ONLY the public read-only 'scoreboard' room.
 *  - Authenticated users also join their private 'user:<id>' room so private
 *    prediction settlement events never leak to other users.
 *  - Clients cannot mutate scores/results over Socket.io; all writes go through
 *    RBAC-protected REST endpoints backed by MongoDB.
 */
export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  if (ioInstance) return ioInstance;

  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS policy.'));
      },
      methods: ['GET', 'POST'],
      credentials: false,
    },
    transports: ['websocket', 'polling'],
  });

  // Handshake authentication middleware
  io.use(async (socket: Socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token.trim()
          : '';
      const headerAuth =
        typeof socket.handshake.headers.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : '';
      const token = authToken || headerAuth;

      if (!token) {
        socket.data.user = { id: 'viewer', role: 'viewer', name: 'Guest Viewer' };
        next();
        return;
      }

      let decoded: AuthJwtPayload;
      try {
        decoded = jwt.verify(token, getJwtSecret()) as AuthJwtPayload;
      } catch {
        next(new Error('Invalid or expired authentication token.'));
        return;
      }

      if (!decoded.sub) {
        next(new Error('Invalid token payload.'));
        return;
      }

      const user = await UserModel.findById(decoded.sub).select('name role');
      if (!user) {
        next(new Error('Account associated with this token no longer exists.'));
        return;
      }

      socket.data.user = {
        id: String(user._id),
        role: user.role,
        name: user.name,
      };
      next();
    } catch {
      next(new Error('Socket authentication error.'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user ?? { id: 'viewer', role: 'viewer' as const, name: 'Guest Viewer' };

    // Public read-only scoreboard room
    socket.join('scoreboard');

    // Private per-user room for settled prediction alerts
    if (user.role !== 'viewer' && user.id !== 'viewer') {
      socket.join(`user:${user.id}`);
      socket.join(`role:${user.role}`);
    }

    // Confirm connection with sanitized user metadata only (no secrets/email/hashes)
    socket.emit('connection:ready', {
      authenticated: user.role !== 'viewer',
      role: user.role,
      connectedAt: new Date().toISOString(),
      viewerCount: io.engine.clientsCount,
    });

    // Notify viewers of presence count changes safely
    io.to('scoreboard').emit('presence:count', { viewerCount: io.engine.clientsCount });

    // Room subscriptions for scoped tournament/match updates
    socket.on('subscribe:tournament', (tournamentId: unknown) => {
      if (typeof tournamentId === 'string' && /^[a-fA-F0-9]{24}$/.test(tournamentId)) {
        socket.join(`tournament:${tournamentId}`);
      }
    });

    socket.on('unsubscribe:tournament', (tournamentId: unknown) => {
      if (typeof tournamentId === 'string' && /^[a-fA-F0-9]{24}$/.test(tournamentId)) {
        socket.leave(`tournament:${tournamentId}`);
      }
    });

    // Clients are never allowed to push score/result mutations directly via Socket.io
    const rejectUnauthorizedWrite = (eventName: string) => {
      socket.on(eventName, () => {
        socket.emit('error:unauthorized', {
          event: eventName,
          message:
            'Score and match mutations are server-authoritative. Use the authenticated REST API.',
        });
      });
    };

    rejectUnauthorizedWrite('score:update');
    rejectUnauthorizedWrite('match:update');
    rejectUnauthorizedWrite('match:complete');
    rejectUnauthorizedWrite('match:correct');
    rejectUnauthorizedWrite('bracket:generate');
    rejectUnauthorizedWrite('prediction:settle');

    socket.on('disconnect', () => {
      io.to('scoreboard').emit('presence:count', { viewerCount: io.engine.clientsCount });
    });
  });

  ioInstance = io;
  return io;
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

// ---------------- Safe Typed Broadcast Helpers ----------------

export function emitScoreUpdated(payload: {
  tournamentId: string;
  match: Record<string, unknown>;
  updatedAt: string;
}): void {
  if (!ioInstance) return;
  ioInstance.to('scoreboard').to(`tournament:${payload.tournamentId}`).emit('match:score_updated', payload);
}

export function emitMatchLocked(payload: {
  matchId: string;
  code: string;
  tournamentId: string;
  status: string;
  lockedAt: string;
}): void {
  if (!ioInstance) return;
  ioInstance.to('scoreboard').to(`tournament:${payload.tournamentId}`).emit('match:locked', payload);
}

export function emitResultConfirmed(payload: {
  tournamentId: string;
  match: Record<string, unknown>;
  nextMatch?: Record<string, unknown> | null;
  tournamentStatus?: string;
  championTeamId?: string | null;
  corrected?: boolean;
  reason?: string;
  updatedAt: string;
}): void {
  if (!ioInstance) return;
  ioInstance
    .to('scoreboard')
    .to(`tournament:${payload.tournamentId}`)
    .emit('match:result_confirmed', payload);
}

export function emitBracketUpdated(payload: {
  tournamentId: string;
  matchCount: number;
  byeCount: number;
  reason: string;
  updatedAt: string;
}): void {
  if (!ioInstance) return;
  ioInstance
    .to('scoreboard')
    .to(`tournament:${payload.tournamentId}`)
    .emit('bracket:updated', payload);
}

export function emitLeaderboardUpdated(payload: {
  updatedAt: string;
  reason: string;
}): void {
  if (!ioInstance) return;
  ioInstance.to('scoreboard').emit('leaderboard:updated', payload);
}

export function emitPredictionSettledToUser(
  userId: string,
  payload: {
    predictionId: string;
    matchId: string;
    matchCode: string;
    outcome: 'won' | 'lost' | 'pending';
    points: number;
    corrected?: boolean;
    updatedAt: string;
  }
): void {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${userId}`).emit('prediction:settled', payload);
}
