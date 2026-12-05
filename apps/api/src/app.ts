import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { sql } from 'drizzle-orm';
import { corsOrigins, env } from './config/env.js';
import { logger } from './config/logger.js';
import { getDb } from './db/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { employeesRouter } from './modules/employees/employees.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { publicRouter } from './modules/public/public.routes.js';
import { sendSuccess } from './utils/response.js';
import { authenticate, requirePermission } from './middleware/auth.js';
import { PERMISSIONS } from '@sudsflow/shared';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser(env.COOKIE_SECRET));

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: env.NODE_ENV === 'test' ? 2000 : 300,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get('/api/health', async (_req, res, next) => {
    try {
      const db = getDb();
      await db.execute(sql`SELECT 1`);
      sendSuccess(res, {
        status: 'ok',
        service: 'sudsflow-api',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        timezone: env.DEFAULT_TIMEZONE,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/public', publicRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/employees', employeesRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/audit', auditRouter);

  // Guarded financial/salary placeholder endpoints for Phase 1 RBAC verification
  app.get(
    '/api/financial/reports',
    authenticate,
    requirePermission(PERMISSIONS.FINANCE_REPORTS),
    (_req, res) => {
      sendSuccess(res, { summary: 'Owner financial reports module ready for Phase 3' });
    },
  );

  app.get(
    '/api/salaries',
    authenticate,
    requirePermission(PERMISSIONS.SALARY_READ),
    (_req, res) => {
      sendSuccess(res, { salaries: [] });
    },
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
