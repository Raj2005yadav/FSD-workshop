import { io, type Socket } from 'socket.io-client';
import type { SocketStatus } from '../types';

export interface SocketConnectionMeta {
  authenticated: boolean;
  role: string;
  connectedAt: string;
  viewerCount: number;
}

export interface ScoreUpdatedEvent {
  tournamentId: string;
  match: Record<string, unknown>;
  updatedAt: string;
}

export interface MatchLockedEvent {
  matchId: string;
  code: string;
  tournamentId: string;
  status: string;
  lockedAt: string;
}

export interface ResultConfirmedEvent {
  tournamentId: string;
  match: Record<string, unknown>;
  nextMatch?: Record<string, unknown> | null;
  tournamentStatus?: string;
  championTeamId?: string | null;
  corrected?: boolean;
  reason?: string;
  updatedAt: string;
}

export interface BracketUpdatedEvent {
  tournamentId: string;
  matchCount: number;
  byeCount: number;
  reason: string;
  updatedAt: string;
}

export interface LeaderboardUpdatedEvent {
  updatedAt: string;
  reason: string;
}

export interface PredictionSettledEvent {
  predictionId: string;
  matchId: string;
  matchCode: string;
  outcome: 'won' | 'lost' | 'pending';
  points: number;
  corrected?: boolean;
  updatedAt: string;
}

const SOCKET_URL = (() => {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (apiUrl && /^https?:\/\//.test(apiUrl)) {
    return apiUrl.replace(/\/api\/?$/, '');
  }
  return undefined; // Same-origin connection (port 3000 via Vite/Express)
})();

let socket: Socket | null = null;
let currentToken: string | null = null;

export function getSocket(): Socket | null {
  return socket;
}

export function connectSocket(
  token: string | null,
  onStatusChange?: (status: SocketStatus) => void
): Socket {
  // Reuse active socket only if the auth token hasn't changed
  if (socket && currentToken === token) {
    if (!socket.connected && !socket.active) {
      socket.connect();
    }
    return socket;
  }

  // Cleanly tear down previous socket before re-authenticating
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  currentToken = token;
  onStatusChange?.('connecting');

  socket = io(SOCKET_URL, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    auth: token ? { token } : {},
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    timeout: 10000,
  });

  socket.on('connect', () => {
    onStatusChange?.('connected');
  });

  socket.on('disconnect', () => {
    onStatusChange?.('disconnected');
  });

  socket.on('connect_error', () => {
    onStatusChange?.('reconnecting');
  });

  socket.io.on('reconnect_attempt', () => {
    onStatusChange?.('reconnecting');
  });

  socket.io.on('reconnect', () => {
    onStatusChange?.('connected');
  });

  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  currentToken = null;
}
