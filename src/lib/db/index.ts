import pg from "pg";

const { Pool } = pg;

const DEFAULT_DATABASE_URL = "postgres://postgres:password@localhost:55432/tennis_club_saas";

export function databaseUrl() {
  return process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
}

let pool: pg.Pool | undefined;

export function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl(),
      max: Number(process.env.PGPOOL_MAX || 10),
      idleTimeoutMillis: 30_000
    });
  }
  return pool;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  return getPool().query<T>(text, params);
}

export async function one<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  const result = await query<T>(text, params);
  return result.rows[0] as T | undefined;
}

export async function many<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  const result = await query<T>(text, params);
  return result.rows as T[];
}

export type DbClient = pg.Pool | pg.PoolClient;

export async function transaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function isExclusionViolation(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23P01";
}

export function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "23505";
}

export async function closePoolForTests() {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
