import type { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { AccessTokenPayload } from '../middleware/auth.js';

let ioInstance: SocketIOServer | null = null;

export function attachSocketServer(io: SocketIOServer): void {
  ioInstance = io;

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      next(new Error('Unauthorized socket connection'));
      return;
    }
    try {
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      socket.data.auth = payload;
      next();
    } catch {
      next(new Error('Invalid socket token'));
    }
  });

  io.on('connection', (socket) => {
    const auth = socket.data.auth as AccessTokenPayload | undefined;
    if (auth) {
      const staffRoom = `branch:${auth.branchId}:staff`;
      void socket.join(staffRoom);
      if (auth.roleSlug === 'owner' || auth.roleSlug === 'manager') {
        void socket.join(`branch:${auth.branchId}:owner`);
      }
      logger.debug({ userId: auth.sub, role: auth.roleSlug }, 'Socket joined branch rooms');
    }
  });
}

export function emitBranchEvent(
  branchId: string,
  event: string,
  payload: unknown,
  scope: 'all' | 'owner' = 'all',
): void {
  if (!ioInstance) return;
  if (scope === 'owner') {
    ioInstance.to(`branch:${branchId}:owner`).emit(event, payload);
  } else {
    ioInstance.to(`branch:${branchId}:staff`).emit(event, payload);
  }
}
