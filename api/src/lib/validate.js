import { z } from 'zod';

export const uuid = z.uuid();
export const isoDate = z.iso.date();
export const paisa = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'must be a lowercase-hyphenated slug').max(120);
export const text = (max = 2000) => z.string().trim().min(1).max(max);
export const textList = z.array(z.string().trim().min(1).max(500)).max(100);
export const jsonObject = z.record(z.string(), z.unknown());
export const queryBool = z.enum(['true', 'false']).transform((v) => v === 'true');

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParam = (req) => uuid.parse(req.params.id);

export function paged(rows, total, { page, limit }) {
  return { data: rows, page, limit, total };
}

/** Incrementally builds a parameterised WHERE clause. */
export class Where {
  clauses = [];
  params = [];

  add(sqlWithPlaceholder, value) {
    if (value === undefined) return this;
    this.params.push(value);
    this.clauses.push(sqlWithPlaceholder.replaceAll('?', `$${this.params.length}`));
    return this;
  }

  raw(sql) {
    this.clauses.push(sql);
    return this;
  }

  get sql() {
    return this.clauses.length ? `WHERE ${this.clauses.join(' AND ')}` : '';
  }

  /** Appends LIMIT/OFFSET params and returns the SQL fragment. */
  page({ page, limit }) {
    const params = [...this.params, limit, (page - 1) * limit];
    return { params, sql: `LIMIT $${params.length - 1} OFFSET $${params.length}` };
  }
}

/** Escapes LIKE wildcards so user search text is matched literally. */
export const likeTerm = (q) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
