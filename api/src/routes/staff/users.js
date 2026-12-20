import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db.js';
import { hashPassword, requireRole } from '../../lib/auth.js';
import { HttpError, notFound } from '../../lib/errors.js';
import { Where, idParam, likeTerm, pageQuery, paged, text, uuid } from '../../lib/validate.js';
import { password } from '../auth.js';

const router = Router();
export const auditEvents = Router();

const role = z.enum(['administrator', 'travel_consultant', 'reservation_officer', 'finance', 'manager', 'partner', 'traveler']);
const status = z.enum(['active', 'invited', 'suspended', 'deactivated']);
// password_hash is never selected.
const COLS = 'id, full_name, email, phone, role, mfa_enabled, mfa_method, status, last_login_at, created_at, updated_at';

// Any staff member can look up colleagues (for assignment pickers); only administrators manage accounts.
router.get('/', requireRole('administrator', 'travel_consultant', 'reservation_officer', 'finance', 'manager'), async (req, res) => {
  const q = pageQuery.extend({ role: role.optional(), status: status.optional(), q: z.string().trim().min(1).max(100).optional() }).parse(req.query);
  const where = new Where().add('role = ?', q.role).add('status = ?', q.status)
    .add('(full_name ILIKE ? OR email::text ILIKE ?)', q.q && likeTerm(q.q));
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT ${COLS} FROM public.users ${where.sql} ORDER BY full_name ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM public.users ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.post('/', requireRole('administrator'), async (req, res) => {
  const body = z.object({
    full_name: text(120).min(2), email: z.email().max(254), phone: text(30).optional(), role, password,
  }).parse(req.body);
  const hash = await hashPassword(body.password);
  const user = await withTransaction(req.user, async (db) =>
    (await db.query(
      `INSERT INTO public.users (full_name, email, phone, role, password_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${COLS}`,
      [body.full_name, body.email, body.phone ?? null, body.role, hash])).rows[0]);
  res.status(201).json(user);
});

router.patch('/:id', requireRole('administrator'), async (req, res) => {
  const id = idParam(req);
  const body = z.object({
    full_name: text(120).min(2).optional(),
    phone: text(30).nullable().optional(),
    role: role.optional(),
    status: status.optional(),
    password: password.optional(),
  }).parse(req.body);
  if (id === req.user.id && (body.role || body.status)) {
    throw new HttpError(409, 'conflict', 'You cannot change your own role or status');
  }
  const { password: newPassword, ...fields } = body;
  if (newPassword) fields.password_hash = await hashPassword(newPassword);
  const cols = Object.keys(fields).filter((k) => fields[k] !== undefined);
  if (!cols.length) throw new HttpError(400, 'validation_error', 'No fields to update');
  const user = await withTransaction(req.user, async (db) =>
    (await db.query(
      `UPDATE public.users SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING ${COLS}`,
      [id, ...cols.map((k) => fields[k])])).rows[0]);
  if (!user) throw notFound('User');
  res.json(user);
});

// Append-only audit trail. Password hashes captured by the row trigger are stripped before returning.
auditEvents.get('/', requireRole('administrator', 'manager', 'finance'), async (req, res) => {
  const q = pageQuery.extend({
    entity_type: z.string().max(60).optional(),
    entity_id: uuid.optional(),
    user_id: uuid.optional(),
    action: z.enum(['INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'EXPORT', 'APPROVE', 'VERIFY_PAYMENT', 'STATE_CHANGE']).optional(),
  }).parse(req.query);
  const where = new Where().add('entity_type = ?', q.entity_type).add('entity_id = ?', q.entity_id)
    .add('user_id = ?', q.user_id).add('action = ?', q.action);
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT id, event_uuid, user_id, actor_role, entity_type, entity_id, action,
                  old_values - 'password_hash' AS old_values, new_values - 'password_hash' AS new_values,
                  ip_address, user_agent, created_at
           FROM public.audit_events ${where.sql} ORDER BY id DESC ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM public.audit_events ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

export default router;
