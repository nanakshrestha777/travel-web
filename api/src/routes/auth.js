import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db.js';
import { authenticate, hashPassword, signToken, verifyPassword } from '../lib/auth.js';
import { HttpError } from '../lib/errors.js';
import { text } from '../lib/validate.js';

const router = Router();

// bcrypt only reads the first 72 bytes, so longer passwords are rejected rather than silently truncated.
export const password = z.string().min(10).max(72).refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long');

const registerBody = z.object({
  full_name: text(120).min(2),
  email: z.email().max(254),
  phone: text(30).optional(),
  password,
});

const loginBody = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });

const publicUser = (u) => ({ id: u.id, full_name: u.full_name, email: u.email, phone: u.phone, role: u.role });

// Traveler self sign-up. Staff and partner accounts are created by an administrator.
router.post('/register', async (req, res) => {
  const body = registerBody.parse(req.body);
  const hash = await hashPassword(body.password);
  const user = await withTransaction(null, async (db) => {
    const { rows } = await db.query(
      `INSERT INTO public.users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'traveler')
       ON CONFLICT (email) DO NOTHING
       RETURNING id, full_name, email, phone, role`,
      [body.full_name, body.email, body.phone ?? null, hash],
    );
    if (!rows[0]) throw new HttpError(409, 'conflict', 'An account with this email already exists');
    // A fresh customer profile. Earlier guest enquiries made with the same email are
    // deliberately not attached: the address has not been verified yet.
    await db.query(
      'INSERT INTO public.customers (user_id, full_name, email, phone) VALUES ($1, $2, $3, $4)',
      [rows[0].id, body.full_name, body.email, body.phone ?? null],
    );
    return rows[0];
  });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post('/login', async (req, res) => {
  const body = loginBody.parse(req.body);
  const { rows } = await query(
    'SELECT id, full_name, email, phone, role, status, password_hash FROM public.users WHERE email = $1',
    [body.email],
  );
  const user = rows[0];
  const ok = await verifyPassword(body.password, user?.password_hash);
  if (!ok || user.status !== 'active') {
    throw new HttpError(401, 'invalid_credentials', 'Email or password is incorrect');
  }
  await query('UPDATE public.users SET last_login_at = now() WHERE id = $1', [user.id]);
  await query(
    `INSERT INTO public.audit_events (user_id, actor_role, entity_type, entity_id, action, ip_address, user_agent)
     VALUES ($1, $2, 'users', $1, 'LOGIN', $3, $4)`,
    [user.id, user.role, req.ip, req.get('user-agent')?.slice(0, 500) ?? null],
  );
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

router.post('/change-password', authenticate, async (req, res) => {
  const body = z.object({ current_password: z.string().min(1).max(200), new_password: password }).parse(req.body);
  const { rows } = await query('SELECT password_hash FROM public.users WHERE id = $1', [req.user.id]);
  if (!(await verifyPassword(body.current_password, rows[0]?.password_hash))) {
    throw new HttpError(401, 'invalid_credentials', 'Current password is incorrect');
  }
  const hash = await hashPassword(body.new_password);
  await withTransaction(req.user, (db) =>
    db.query('UPDATE public.users SET password_hash = $2 WHERE id = $1', [req.user.id, hash]));
  res.status(204).end();
});

export default router;
