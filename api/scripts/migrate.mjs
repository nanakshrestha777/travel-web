// Applies database/migrations in order (tracked in public.schema_migrations, same as migrate.ps1).
//   node scripts/migrate.mjs            migrations only
//   node scripts/migrate.mjs --seed     migrations + database/seeds (development data)
// Uses DATABASE_URL, or TEST_DATABASE_URL when NODE_ENV=test.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const dbDir = fileURLToPath(new URL('../../database', import.meta.url));
const sqlFiles = (dir) => readdirSync(join(dbDir, dir)).filter((f) => f.endsWith('.sql')).sort()
  .map((f) => ({ name: f, sql: readFileSync(join(dbDir, dir, f), 'utf8') }));

async function applied(version) {
  const table = await pool.query("SELECT to_regclass('public.schema_migrations') AS t");
  if (!table.rows[0].t) return false;
  return (await pool.query('SELECT 1 FROM public.schema_migrations WHERE version = $1', [version])).rowCount > 0;
}

try {
  for (const file of sqlFiles('migrations')) {
    const version = file.name.replace(/\.sql$/, '');
    if (await applied(version)) {
      console.log(`  [SKIP]  ${file.name}`);
      continue;
    }
    console.log(`  [APPLY] ${file.name}`);
    await pool.query(file.sql); // each file wraps itself in BEGIN/COMMIT
    await pool.query(
      'INSERT INTO public.schema_migrations (version, checksum) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
      [version, createHash('sha256').update(file.sql).digest('hex').toUpperCase()]);
  }
  if (process.argv.includes('--seed')) {
    for (const file of sqlFiles('seeds')) {
      console.log(`  [SEED]  ${file.name}`);
      await pool.query(file.sql);
    }
  }
  console.log('Done.');
} catch (err) {
  console.error(`Migration failed: ${err.message}`);
  await pool.query('ROLLBACK').catch(() => {});
  process.exitCode = 1;
} finally {
  await pool.end();
}
