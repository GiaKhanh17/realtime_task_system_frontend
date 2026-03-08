import { io, Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from './events';
import { getTokens } from '../utils/tokenManager';

export type ConnectionStatus = 'connected' | 'disconnected' | 'connecting';

let socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

// Kết nối trực tiếp backend (tránh lỗi ECONNABORTED khi dùng Vite proxy cho WebSocket)
const WS_URL =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_BACKEND_WS_URL) ||
  'http://localhost:3001';

export function getSocket() {
  return socket;
}

export function createSocket(): Socket<ServerToClientEvents, ClientToServerEvents> {
  const tokens = getTokens();

  socket = io(WS_URL, {
    path: '/socket.io',
    auth: {
      token: tokens?.accessToken ?? ''
    },
    transports: ['websocket', 'polling'],
    autoConnect: !!tokens?.accessToken,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000
  });

  return socket;
}

export function updateSocketAuthToken(accessToken: string | null) {
  if (!socket) return;
  socket.auth = {
    ...(socket.auth || {}),
    token: accessToken ?? ''
  };
  if (accessToken && socket.disconnected) {
    socket.connect();
  }
}

