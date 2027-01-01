import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api-client';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export function createScopedSocket(scope: 'user' | 'admin'): Socket {
  const token = getAccessToken(scope);
  return io(WS_URL, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });
}
