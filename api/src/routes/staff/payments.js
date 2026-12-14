import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db.js';
import { STAFF_ROLES, requireRole } from '../../lib/auth.js';
import { conflict, notFound } from '../../lib/errors.js';
import { Where, idParam, jsonObject, pageQuery, paged, text, uuid } from '../../lib/validate.js';

const router = Router();
router.use(requireRole(...STAFF_ROLES));
// Same roles the payments RLS policy allows to write.
const canWrite = requireRole('administrator', 'finance', 'manager');

const gateway = z.enum(['esewa', 'khalti', 'stripe', 'razorpay', 'paypal', 'bank_transfer', 'cash']);
const amount = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);

router.get('/', async (req, res) => {
  const q = pageQuery.extend({
    booking_id: uuid.optional(),
    customer_id: uuid.optional(),
    status: z.enum(['PENDING', 'VERIFIED', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED']).optional(),
    gateway: gateway.optional(),
  }).parse(req.query);
  const where = new Where()
    .add('p.booking_id = ?', q.booking_id)
    .add('p.customer_id = ?', q.customer_id)
    .add('p.status = ?', q.status)
    .add('p.gateway = ?', q.gateway);
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT p.*, b.booking_reference FROM public.payments p JOIN public.bookings b ON b.id = p.booking_id
           ${where.sql} ORDER BY p.created_at DESC ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM public.payments p ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/:id', async (req, res) => {
  const { rows } = await query('SELECT * FROM public.payments WHERE id = $1', [idParam(req)]);
  if (!rows[0]) throw notFound('Payment');
  res.json(rows[0]);
});

// Records a PENDING payment. Safe to retry: the same idempotency key returns the original record.
router.post('/', canWrite, async (req, res) => {
  const body = z.object({
    booking_id: uuid,
    amount_paisa: amount,
    gateway,
    idempotency_key: z.string().trim().min(8).max(200),
    gateway_reference: text(200).optional(),
    notes: text(2000).optional(),
  }).parse({ idempotency_key: req.get('idempotency-key'), ...req.body });

  const result = await withTransaction(req.user, async (db) => {
    const booking = await db.query('SELECT customer_id, currency, status FROM public.bookings WHERE id = $1', [body.booking_id]);
    if (!booking.rows[0]) throw notFound('Booking');
    const inserted = await db.query(
      `INSERT INTO public.payments (booking_id, customer_id, amount_paisa, currency, gateway, idempotency_key, gateway_reference, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (idempotency_key) DO NOTHING RETURNING *`,
      [body.booking_id, booking.rows[0].customer_id, body.amount_paisa, booking.rows[0].currency, body.gateway,
        body.idempotency_key, body.gateway_reference ?? null, body.notes ?? null]);
    if (inserted.rows[0]) {
      if (['CANCELLED', 'COMPLETED', 'REFUNDED'].includes(booking.rows[0].status)) {
        throw conflict(`Cannot take a payment for a ${booking.rows[0].status} booking`);
      }
      return { payment: inserted.rows[0], created: true };
    }
    const existing = await db.query('SELECT * FROM public.payments WHERE idempotency_key = $1', [body.idempotency_key]);
    const prior = existing.rows[0];
    if (prior.booking_id !== body.booking_id || prior.amount_paisa !== body.amount_paisa || prior.gateway !== body.gateway) {
      throw conflict('This idempotency key was already used for a different payment');
    }
    return { payment: prior, created: false };
  });
  res.status(result.created ? 201 : 200).json(result.payment);
});

/** Locks a payment row and applies `change` if `check` passes. */
async function transition(req, check, change) {
  const id = idParam(req);
  return withTransaction(req.user, async (db) => {
    const { rows } = await db.query('SELECT * FROM public.payments WHERE id = $1 FOR UPDATE', [id]);
    if (!rows[0]) throw notFound('Payment');
    check(rows[0]);
    return (await change(db, rows[0])).rows[0];
  });
}

// Marks a payment verified after the gateway (or bank statement) has been checked. Only verified
// payments count toward bookings.paid_amount_paisa; the database trigger then updates the booking.
router.post('/:id/verify', canWrite, async (req, res) => {
  const body = z.object({
    gateway_reference: text(200).optional(),
    gateway_payload: jsonObject.optional(),
  }).parse(req.body ?? {});
  const payment = await transition(req,
    (p) => {
      if (p.status !== 'PENDING') throw conflict(`Payment is already ${p.status}`);
      if (!p.gateway_reference && !body.gateway_reference && p.gateway !== 'cash') {
        throw conflict('gateway_reference is required to verify a non-cash payment');
      }
    },
    (db, p) => db.query(
      `UPDATE public.payments
       SET status = 'VERIFIED', verified_status = TRUE, verified_at = now(), verified_by = $2,
           gateway_reference = COALESCE($3, gateway_reference),
           gateway_payload = COALESCE($4::jsonb, gateway_payload)
       WHERE id = $1 RETURNING *`,
      [p.id, req.user.id, body.gateway_reference ?? null, body.gateway_payload ? JSON.stringify(body.gateway_payload) : null]));
  res.json(payment);
});

router.post('/:id/fail', canWrite, async (req, res) => {
  const body = z.object({ notes: text(2000).optional() }).parse(req.body ?? {});
  const payment = await transition(req,
    (p) => { if (p.status !== 'PENDING') throw conflict(`Payment is already ${p.status}`); },
    (db, p) => db.query(
      "UPDATE public.payments SET status = 'FAILED', notes = COALESCE($2, notes) WHERE id = $1 RETURNING *",
      [p.id, body.notes ?? null]));
  res.json(payment);
});

// Records a refund already issued through the gateway; amounts accumulate across partial refunds.
router.post('/:id/refund', canWrite, async (req, res) => {
  const body = z.object({ amount_paisa: amount, refund_reference: text(200) }).parse(req.body);
  const payment = await transition(req,
    (p) => {
      if (!['VERIFIED', 'PARTIALLY_REFUNDED'].includes(p.status)) throw conflict(`A ${p.status} payment cannot be refunded`);
      if (p.refunded_amount_paisa + body.amount_paisa > p.amount_paisa) throw conflict('Refund exceeds the amount paid');
    },
    (db, p) => db.query(
      `UPDATE public.payments
       SET refunded_amount_paisa = refunded_amount_paisa + $2,
           status = CASE WHEN refunded_amount_paisa + $2 >= amount_paisa THEN 'REFUNDED' ELSE 'PARTIALLY_REFUNDED' END::public.payment_status,
           refund_reference = $3, refunded_at = now()
       WHERE id = $1 RETURNING *`,
      [p.id, body.amount_paisa, body.refund_reference]));
  res.json(payment);
});

export default router;
