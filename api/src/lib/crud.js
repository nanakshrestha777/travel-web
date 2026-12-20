import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { requireRole } from './auth.js';
import { notFound } from './errors.js';
import { Where, idParam, likeTerm, pageQuery, paged } from './validate.js';

/**
 * Builds list / get / create / patch / delete routes for one table.
 *
 * Column names only ever come from the zod schemas declared in code, never from
 * the request, so the generated SQL is safe to interpolate. Values are always
 * bound as parameters.
 *
 * @param {object}   o
 * @param {string}   o.table      Table name in the public schema.
 * @param {z.ZodObject} [o.create] Body schema for POST. Omit to disable create.
 * @param {z.ZodObject} [o.update] Body schema for PATCH (defaults to create.partial()).
 * @param {string[]} o.read       Roles allowed to list and get.
 * @param {string[]} o.write      Roles allowed to create and patch.
 * @param {string[]} [o.remove]   Roles allowed to delete. Omit to disable delete.
 * @param {object}   [o.filters]  Query param name -> zod schema; matched by equality on the same column.
 * @param {string[]} [o.search]   Text columns matched by ?q=.
 * @param {string[]} [o.json]     JSONB columns (serialised explicitly so arrays are not sent as PG arrays).
 * @param {string}   [o.order]    ORDER BY expression.
 * @param {Function} [o.present]  (row, user) => row, to hide columns per role.
 * @param {Function} [o.stamp]    (data, req, isCreate) => extra column values set by the server.
 */
export function crud({
  table, create, update = create?.partial(), read, write, remove,
  filters = {}, search = [], json = [], order = 'created_at DESC', present = (row) => row, stamp = () => ({}),
}) {
  const router = Router();
  const tbl = `public.${table}`;
  const listQuery = pageQuery.extend({
    q: z.string().trim().min(1).max(100).optional(),
    ...Object.fromEntries(Object.entries(filters).map(([k, schema]) => [k, schema.optional()])),
  });
  const encode = (data) => Object.entries(data)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => [k, json.includes(k) && v !== null ? JSON.stringify(v) : v]);

  router.get('/', requireRole(...read), async (req, res) => {
    const q = listQuery.parse(req.query);
    const where = new Where();
    for (const column of Object.keys(filters)) where.add(`${column} = ?`, q[column]);
    if (q.q && search.length) {
      where.add(`(${search.map((c) => `${c}::text ILIKE ?`).join(' OR ')})`, likeTerm(q.q));
    }
    const page = where.page(q);
    const [rows, count] = await Promise.all([
      query(`SELECT * FROM ${tbl} ${where.sql} ORDER BY ${order} ${page.sql}`, page.params),
      query(`SELECT count(*)::int AS total FROM ${tbl} ${where.sql}`, where.params),
    ]);
    res.json(paged(rows.rows.map((r) => present(r, req.user)), count.rows[0].total, q));
  });

  router.get('/:id', requireRole(...read), async (req, res) => {
    const { rows } = await query(`SELECT * FROM ${tbl} WHERE id = $1`, [idParam(req)]);
    if (!rows[0]) throw notFound();
    res.json(present(rows[0], req.user));
  });

  if (create) {
    router.post('/', requireRole(...write), async (req, res) => {
      const body = create.parse(req.body);
      const entries = encode({ ...body, ...stamp(body, req, true) });
      const cols = entries.map(([k]) => k);
      const row = await withTransaction(req.user, async (db) => {
        const sql = cols.length
          ? `INSERT INTO ${tbl} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`
          : `INSERT INTO ${tbl} DEFAULT VALUES RETURNING *`;
        return (await db.query(sql, entries.map(([, v]) => v))).rows[0];
      });
      res.status(201).json(present(row, req.user));
    });
  }

  if (update) {
    router.patch('/:id', requireRole(...write), async (req, res) => {
      const id = idParam(req);
      const body = update.parse(req.body);
      const entries = encode({ ...body, ...stamp(body, req, false) });
      if (!entries.length) throw new z.ZodError([{ code: 'custom', path: [], message: 'No fields to update' }]);
      const row = await withTransaction(req.user, async (db) => {
        const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
        return (await db.query(`UPDATE ${tbl} SET ${sets} WHERE id = $1 RETURNING *`, [id, ...entries.map(([, v]) => v)])).rows[0];
      });
      if (!row) throw notFound();
      res.json(present(row, req.user));
    });
  }

  if (remove) {
    router.delete('/:id', requireRole(...remove), async (req, res) => {
      const id = idParam(req);
      const deleted = await withTransaction(req.user, async (db) =>
        (await db.query(`DELETE FROM ${tbl} WHERE id = $1`, [id])).rowCount);
      if (!deleted) throw notFound();
      res.status(204).end();
    });
  }

  return router;
}
