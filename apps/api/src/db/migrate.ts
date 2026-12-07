import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate as migratePg } from 'drizzle-orm/node-postgres/migrator';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { closeDb, getDb, getRawClients } from './index.js';
import { logger } from '../config/logger.js';
import type * as schema from './schema/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distMigrations = path.resolve(__dirname, 'migrations');
const srcMigrations = path.resolve(__dirname, '../../src/db/migrations');
export const MIGRATIONS_FOLDER = fs.existsSync(distMigrations) ? distMigrations : srcMigrations;

export async function runMigrations(db = getDb()): Promise<void> {
  const { pglite } = getRawClients();
  if (pglite) {
    await migratePglite(db as PgliteDatabase<typeof schema>, {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  } else {
    await migratePg(db as NodePgDatabase<typeof schema>, {
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runMigrations()
    .then(async () => {
      logger.info('Database migrations completed successfully');
      await closeDb();
    })
    .catch(async (err) => {
      logger.error({ err }, 'Database migration failed');
      await closeDb();
      process.exit(1);
    });
}
