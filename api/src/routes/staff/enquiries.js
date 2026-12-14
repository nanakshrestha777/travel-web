import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db.js';
import { STAFF_ROLES, requireRole } from '../../lib/auth.js';
import { notFound } from '../../lib/errors.js';
import { Where, idParam, likeTerm, pageQuery, paged, text, uuid } from '../../lib/validate.js';
import { insertEnquiry, tripFields } from '../enquiries.js';

const router = Router();
router.use(requireRole(...STAFF_ROLES));

export const enquiryStatus = z.enum([
  'ENQUIRY_NEW', 'IN_REVIEW', 'AVAILABILITY_PENDING', 'PROPOSAL_DRAFT', 'QUOTE_SENT', 'CHANGES_REQUESTED',
  'CUSTOMER_APPROVED', 'HOLD_CONFIRMED', 'PAYMENT_PENDING', 'BOOKING_CONFIRMED', 'COMPLETED', 'CANCELLED', 'LOST',
]);

const FROM = `public.trip_enquiries e
  JOIN public.customers c ON c.id = e.customer_id
  LEFT JOIN public.users u ON u.id = e.assigned_to`;
const COLS = `e.*, c.full_name AS customer_name, c.phone AS customer_phone, c.email AS customer_email,
  u.full_name AS assigned_to_name`;

router.get('/', async (req, res) => {
  const q = pageQuery.extend({
    status: enquiryStatus.optional(),
    assigned_to: uuid.optional(),
    unassigned: z.literal('true').optional(),
    customer_id: uuid.optional(),
    q: z.string().trim().min(1).max(100).optional(),
  }).parse(req.query);
  const where = new Where()
    .add('e.status = ?', q.status)
    .add('e.assigned_to = ?', q.assigned_to)
    .add('e.customer_id = ?', q.customer_id)
    .add('(e.reference_code ILIKE ? OR c.full_name ILIKE ? OR c.email::text ILIKE ? OR c.phone ILIKE ?)', q.q && likeTerm(q.q));
  if (q.unassigned) where.raw('e.assigned_to IS NULL');
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT ${COLS} FROM ${FROM} ${where.sql} ORDER BY e.created_at DESC ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM ${FROM} ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/:id', async (req, res) => {
  const id = idParam(req);
  const { rows } = await query(`SELECT ${COLS} FROM ${FROM} WHERE e.id = $1`, [id]);
  if (!rows[0]) throw notFound('Enquiry');
  const [availability, proposals, bookings, reservations] = await Promise.all([
    query('SELECT * FROM public.availability_requests WHERE enquiry_id = $1 ORDER BY created_at', [id]),
    query(`SELECT id, proposal_code, version, title, status, total_sell_paisa, issued_at, expiry_at, approved_at
           FROM public.proposals WHERE enquiry_id = $1 ORDER BY version DESC`, [id]),
    query('SELECT id, booking_reference, status, total_amount_paisa, paid_amount_paisa FROM public.bookings WHERE enquiry_id = $1', [id]),
    query('SELECT * FROM public.reservations WHERE enquiry_id = $1 ORDER BY start_date', [id]),
  ]);
  res.json({
    ...rows[0],
    availability_requests: availability.rows,
    proposals: proposals.rows,
    bookings: bookings.rows,
    reservations: reservations.rows,
  });
});

// Enquiries taken by phone, WhatsApp or walk-in, entered against an existing customer.
router.post('/', async (req, res) => {
  const { customer_id: customerId, source_channel: source, ...trip } = tripFields.extend({
    customer_id: uuid,
    source_channel: text(60).optional(),
  }).parse(req.body);
  const enquiry = await withTransaction(req.user, (db) =>
    insertEnquiry(db, customerId, trip, { source_channel: source ?? 'staff_entry' }));
  res.status(201).json(enquiry);
});

router.patch('/:id', async (req, res) => {
  const id = idParam(req);
  const body = tripFields.partial().extend({
    // Transitions are validated by the database state machine; an illegal move returns 422.
    status: enquiryStatus.optional(),
    assigned_to: uuid.nullable().optional(),
    lost_reason: text(1000).nullable().optional(),
  }).parse(req.body);
  if (body.travellers_summary) body.travellers_summary = JSON.stringify(body.travellers_summary);
  const cols = Object.keys(body).filter((k) => body[k] !== undefined);
  if (!cols.length) throw new z.ZodError([{ code: 'custom', path: [], message: 'No fields to update' }]);

  const sets = cols.map((k, i) => `${k} = $${i + 2}`);
  if (body.assigned_to !== undefined) sets.push('assigned_at = CASE WHEN $' + (cols.indexOf('assigned_to') + 2) + '::uuid IS NULL THEN NULL ELSE now() END');
  if (body.status && body.status !== 'ENQUIRY_NEW') sets.push('first_response_at = COALESCE(first_response_at, now())');

  const row = await withTransaction(req.user, async (db) =>
    (await db.query(`UPDATE public.trip_enquiries SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      [id, ...cols.map((k) => body[k])])).rows[0]);
  if (!row) throw notFound('Enquiry');
  res.json(row);
});

export default router;
