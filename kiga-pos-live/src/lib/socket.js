import { io } from 'socket.io-client';

let sock = null;
export function getSocket() {
  if (!sock) {
    sock = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
    });
  }
  return sock;
}
