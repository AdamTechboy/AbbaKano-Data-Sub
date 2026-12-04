import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { env, configStatus } from '@/server/config/env';

/**
 * PostgreSQL access layer.
 *
 * A single module-scoped pool is reused across serverless invocations.
 * `DATABASE_URL` should point at the Supabase *transaction pooler* (port 6543)
 * which is designed for serverless workloads. All queries MUST be
 * parameterised — helpers below never interpolate user input into SQL.
 */

declare global {
  // eslint-disable-next-line no-var
  var __abbakanoPool: Pool | undefined;
}

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('DATABASE_URL is not configured');
    this.name = 'DatabaseNotConfiguredError';
  }
}

function getPool(): Pool {
  if (!configStatus.database) {
    throw new DatabaseNotConfiguredError();
  }
  if (!global.__abbakanoPool) {
    global.__abbakanoPool = new Pool({
      connectionString: env.databaseUrl,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      ssl: env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    });
    global.__abbakanoPool.on('error', (err) => {
      console.error('[db] idle client error:', err.message);
    });
  }
  return global.__abbakanoPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return getPool().query<T>(sql, params);
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const result = await query<T>(sql, params);
  return result.rows[0] ?? null;
}

export type TransactionFn<T> = (client: PoolClient) => Promise<T>;

/**
 * Runs `fn` inside a single PostgreSQL transaction. Any thrown error rolls
 * everything back — financial operations MUST go through this helper.
 */
export async function withTransaction<T>(fn: TransactionFn<T>): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // connection may already be broken; nothing further to do
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Rows that keep Postgres bigint (kobo amounts) as JS-safe numbers. */
export function toInt(value: unknown): number {
  if (typeof value === 'number') return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function databaseHealthCheck(): Promise<'connected' | 'unconfigured' | 'error'> {
  if (!configStatus.database) return 'unconfigured';
  try {
    await query('SELECT 1');
    return 'connected';
  } catch {
    return 'error';
  }
}
