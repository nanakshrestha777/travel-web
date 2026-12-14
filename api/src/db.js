import pg from 'pg';
import { config } from './config.js';

// BIGINT: every int8 in this schema is paisa or a count, far below 2^53.
pg.types.setTypeParser(20, Number);
// NUMERIC: coordinates, quantities and ratings only (money is never NUMERIC here).
pg.types.setTypeParser(1700, Number);
// DATE: keep 'YYYY-MM-DD' strings; a JS Date would shift by timezone.
pg.types.setTypeParser(1082, (v) => v);
// DATERANGE[]: return as an array of range literals, e.g. "[2026-10-01,2026-10-06)".
pg.types.setTypeParser(3913, pg.types.getTypeParser(1009));

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: config.dbPoolMax,
  ssl: config.dbSsl ? { rejectUnauthorized: true } : undefined,
});

pool.on('error', (err) => console.error('Idle PostgreSQL client error:', err.message));

export const query = (text, params) => pool.query(text, params);

/**
 * Runs fn inside a transaction. When an actor is given, its id and role are
 * published as app.current_user_id / app.current_user_role so the database
 * audit triggers (and RLS, for non-owner roles) attribute the change.
 */
export async function withTransaction(actor, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (actor) {
      await client.query(
        "SELECT set_config('app.current_user_id', $1, true), set_config('app.current_user_role', $2, true)",
        [actor.id, actor.role],
      );
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
