import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { sql } from 'drizzle-orm';
import { corsOrigins, env } from './config/env.js';
import { logger } from './config/logger.js';
import { OPENAPI_SPEC } from './config/openapi.js';
import { getDb } from './db/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { employeesRouter } from './modules/employees/employees.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { publicRouter } from './modules/public/public.routes.js';
import { customersRouter } from './modules/customers/customers.routes.js';
import { vehiclesRouter } from './modules/vehicles/vehicles.routes.js';
import { packagesRouter } from './modules/packages/packages.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { attendanceRouter } from './modules/attendance/attendance.routes.js';
import { syncRouter } from './modules/sync/sync.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { whatsappRouter } from './modules/messaging/messaging.routes.js';
import { financeRouter } from './modules/finance/finance.routes.js';
import { customerStatusRouter } from './modules/public/status.routes.js';
import { remindersRouter } from './modules/reminders/reminders.routes.js';
import { growthRouter } from './modules/growth/growth.routes.js';
import { bookingsRouter } from './modules/bookings/bookings.routes.js';
import { peopleRouter } from './modules/people/people.routes.js';
import { inventoryRouter } from './modules/inventory/inventory.routes.js';
import { complaintsRouter } from './modules/complaints/complaints.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { branchesRouter } from './modules/branches/branches.routes.js';
import { approvalsRouter } from './modules/approvals/approvals.routes.js';
import { cxRouter, publicCxRouter } from './modules/futuristic/cx.routes.js';
import { opsProRouter } from './modules/futuristic/ops-pro.routes.js';
import { enterpriseRouter, publicStudioMetricsRouter } from './modules/futuristic/enterprise.routes.js';
import { financeService } from './modules/finance/finance.service.js';
import { peopleService } from './modules/people/people.service.js';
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

  app.get('/api/openapi.json', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });

  app.use('/api/public', publicRouter);
  app.use('/api/public', customerStatusRouter);
  app.use('/api/public/cx', publicCxRouter);
  app.use('/api/public', publicStudioMetricsRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/employees', employeesRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/audit', auditRouter);
  app.use('/api/customers', customersRouter);
  app.use('/api/vehicles', vehiclesRouter);
  app.use('/api/packages', packagesRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/attendance', attendanceRouter);
  app.use('/api/sync', syncRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/whatsapp', whatsappRouter);
  app.use('/api/reminders', remindersRouter);
  app.use('/api/growth', growthRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/people', peopleRouter);
  app.use('/api/inventory', inventoryRouter);
  app.use('/api/complaints', complaintsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/branches', branchesRouter);
  app.use('/api/approvals', approvalsRouter);
  app.use('/api/cx', cxRouter);
  app.use('/api/ops-pro', opsProRouter);
  app.use('/api/enterprise', enterpriseRouter);
  app.use('/api', financeRouter);

  app.get(
    '/api/financial/reports',
    authenticate,
    requirePermission(PERMISSIONS.FINANCE_REPORTS),
    async (req, res, next) => {
      try {
        const summary = await financeService.getFinancialSummary(req.auth!.branchId);
        sendSuccess(res, summary);
      } catch (err) {
        next(err);
      }
    },
  );

  app.get(
    '/api/salaries',
    authenticate,
    requirePermission(PERMISSIONS.SALARY_READ),
    async (req, res, next) => {
      try {
        const salaries = await peopleService.listSalaryTransactions(req.auth!.branchId);
        sendSuccess(res, { salaries });
      } catch (err) {
        next(err);
      }
    },
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
