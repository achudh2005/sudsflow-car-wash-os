import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import { env } from '../config/env.js';
import * as schema from './schema/index.js';

export type SudsDb = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

let dbInstance: SudsDb | null = null;
let pgliteClient: PGlite | null = null;
let pgPool: Pool | null = null;

export function createDbConnection(databaseUrl = env.DATABASE_URL): SudsDb {
  if (databaseUrl.startsWith('pglite://') || databaseUrl === 'memory://') {
    const rawDir =
      databaseUrl === 'memory://' ? undefined : databaseUrl.replace(/^pglite:\/\//, '');
    const dataDir = rawDir ? path.resolve(rawDir) : undefined;
    if (dataDir) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    pgliteClient = new PGlite(dataDir);
    return drizzlePglite(pgliteClient, { schema });
  }

  pgPool = new Pool({ connectionString: databaseUrl });
  return drizzlePg(pgPool, { schema });
}

export function getDb(): SudsDb {
  if (!dbInstance) {
    dbInstance = createDbConnection();
  }
  return dbInstance;
}

export function setDbForTesting(testDb: SudsDb): void {
  dbInstance = testDb;
}

export function getRawClients(): { pglite: PGlite | null; pool: Pool | null } {
  return { pglite: pgliteClient, pool: pgPool };
}

export async function closeDb(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteClient) {
    await pgliteClient.close();
    pgliteClient = null;
  }
  dbInstance = null;
}
