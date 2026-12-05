import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { corsOrigins, env } from './config/env.js';
import { logger } from './config/logger.js';
import { runMigrations } from './db/migrate.js';
import { createApp } from './app.js';

async function start() {
  await runMigrations();

  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: {
      origin: corsOrigins,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    logger.debug({ socketId: socket.id }, 'WebSocket client connected');
    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'WebSocket client disconnected');
    });
  });

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'SudsFlow API server listening');
  });
}

start().catch((err) => {
  logger.error({ err }, 'Failed to start SudsFlow API server');
  process.exit(1);
});
