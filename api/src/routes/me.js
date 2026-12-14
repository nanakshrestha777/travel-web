// Signed-in traveler's own data. Every query is scoped to the caller's customer profile.
import { Router } from 'express';
import { z } from 'zod';
import { pool, query, withTransaction } from '../db.js';
import { authenticate } from '../lib/auth.js';
import { HttpError, notFound } from '../lib/errors.js';
import { loadCustomerProposal } from '../lib/proposals.js';
import { idParam, pageQuery, paged, text, uuid } from '../lib/validate.js';

const router = Router();
router.use(authenticate);

const CUSTOMER_COLS = 'id, full_name, phone, email, preferred_contact, country_code, marketing_consent';

async function customerOf(req) {
  const { rows } = await query(`SELECT ${CUSTOMER_COLS} FROM public.customers WHERE user_id = $1`, [req.user.id]);
  return rows[0] ?? null;
}

async function requireCustomer(req) {
  const customer = await customerOf(req);
  if (!customer) throw new HttpError(403, 'forbidden', 'This account has no traveler profile');
  return customer;
}

router.get('/', async (req, res) => {
  const { id, full_name, email, phone, role } = req.user;
  res.json({ user: { id, full_name, email, phone, role }, customer: await customerOf(req) });
});

router.patch('/', async (req, res) => {
  const body = z.object({
    full_name: text(120).min(2).optional(),
    phone: text(30).nullable().optional(),
    preferred_contact: z.enum(['email', 'phone', 'whatsapp', 'viber']).optional(),
    marketing_consent: z.boolean().optional(),
  }).parse(req.body);
  await withTransaction(req.user, async (db) => {
    await db.query(
      `UPDATE public.users SET full_name = COALESCE($2, full_name),
         phone = CASE WHEN $3 THEN $4 ELSE phone END WHERE id = $1`,
      [req.user.id, body.full_name ?? null, body.phone !== undefined, body.phone ?? null],
    );
    await db.query(
      `UPDATE public.customers SET
         full_name = COALESCE($2, full_name),
         phone = CASE WHEN $3 THEN $4 ELSE phone END,
         preferred_contact = COALESCE($5::public.contact_channel, preferred_contact),
         marketing_consent = COALESCE($6, marketing_consent),
         consent_at = CASE WHEN $6 IS TRUE AND NOT marketing_consent THEN now() ELSE consent_at END
       WHERE user_id = $1`,
      [req.user.id, body.full_name ?? null, body.phone !== undefined, body.phone ?? null,
        body.preferred_contact ?? null, body.marketing_consent ?? null],
    );
  });
  const { rows } = await query('SELECT id, full_name, email, phone, role FROM public.users WHERE id = $1', [req.user.id]);
  res.json({ user: rows[0], customer: await customerOf(req) });
});

// Columns a traveler may see about their own enquiry (no assignment or internal notes).
const ENQUIRY_COLS = `id, reference_code, origin, destinations, start_date, end_date, adult_count, child_count,
  budget_min_paisa, budget_max_paisa, currency, accommodation_pref, vehicle_pref, activities_pref,
  special_needs, status, created_at, updated_at`;

router.get('/enquiries', async (req, res) => {
  const customer = await requireCustomer(req);
  const q = pageQuery.parse(req.query);
  const [rows, count] = await Promise.all([
    query(`SELECT ${ENQUIRY_COLS} FROM public.trip_enquiries WHERE customer_id = $1
           ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [customer.id, q.limit, (q.page - 1) * q.limit]),
    query('SELECT count(*)::int AS total FROM public.trip_enquiries WHERE customer_id = $1', [customer.id]),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/enquiries/:id', async (req, res) => {
  const customer = await requireCustomer(req);
  const { rows } = await query(
    `SELECT ${ENQUIRY_COLS} FROM public.trip_enquiries WHERE id = $1 AND customer_id = $2`, [idParam(req), customer.id]);
  if (!rows[0]) throw notFound('Enquiry');
  const proposals = await query(
    `SELECT id, proposal_code, version, title, currency, total_sell_paisa, status, issued_at, expiry_at, approved_at
     FROM public.v_customer_proposals WHERE enquiry_id = $1 AND status <> 'DRAFT' ORDER BY version DESC`, [rows[0].id]);
  res.json({ ...rows[0], proposals: proposals.rows });
});

router.get('/proposals/:id', async (req, res) => {
  const customer = await requireCustomer(req);
  const owned = await query(
    `SELECT p.id FROM public.proposals p JOIN public.trip_enquiries te ON te.id = p.enquiry_id
     WHERE p.id = $1 AND te.customer_id = $2 AND p.status <> 'DRAFT'`, [idParam(req), customer.id]);
  if (!owned.rows[0]) throw notFound('Proposal');
  res.json(await loadCustomerProposal(pool, owned.rows[0].id));
});

const BOOKING_COLS = `id, booking_reference, enquiry_id, accepted_proposal_id, travel_start_date, travel_end_date,
  currency, total_amount_paisa, discount_amount_paisa, deposit_required_paisa, paid_amount_paisa,
  refunded_amount_paisa, status, policy_snapshot, confirmed_at, cancelled_at, cancellation_reason, created_at`;

router.get('/bookings', async (req, res) => {
  const customer = await requireCustomer(req);
  const q = pageQuery.parse(req.query);
  const [rows, count] = await Promise.all([
    query(`SELECT ${BOOKING_COLS} FROM public.bookings WHERE customer_id = $1
           ORDER BY travel_start_date DESC LIMIT $2 OFFSET $3`, [customer.id, q.limit, (q.page - 1) * q.limit]),
    query('SELECT count(*)::int AS total FROM public.bookings WHERE customer_id = $1', [customer.id]),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/bookings/:id', async (req, res) => {
  const customer = await requireCustomer(req);
  const { rows } = await query(
    `SELECT ${BOOKING_COLS} FROM public.bookings WHERE id = $1 AND customer_id = $2`, [idParam(req), customer.id]);
  if (!rows[0]) throw notFound('Booking');
  const payments = await query(
    `SELECT id, amount_paisa, currency, gateway, status, verified_at, refunded_amount_paisa, refunded_at, created_at
     FROM public.payments WHERE booking_id = $1 ORDER BY created_at`, [rows[0].id]);
  res.json({ ...rows[0], payments: payments.rows });
});

router.get('/saved-trips', async (req, res) => {
  const { rows } = await query(
    `SELECT vp.*, st.created_at AS saved_at FROM public.saved_trips st
     JOIN public.v_public_packages vp ON vp.id = st.package_id
     WHERE st.user_id = $1 ORDER BY st.created_at DESC`, [req.user.id]);
  res.json({ data: rows });
});

router.put('/saved-trips/:id', async (req, res) => {
  const packageId = idParam(req);
  const pkg = await query('SELECT 1 FROM public.v_public_packages WHERE id = $1', [packageId]);
  if (!pkg.rows[0]) throw notFound('Package');
  await query('INSERT INTO public.saved_trips (user_id, package_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.user.id, packageId]);
  res.status(204).end();
});

router.delete('/saved-trips/:id', async (req, res) => {
  await query('DELETE FROM public.saved_trips WHERE user_id = $1 AND package_id = $2', [req.user.id, idParam(req)]);
  res.status(204).end();
});

// Reviews are created as drafts and appear publicly only after staff publish them.
router.post('/reviews', async (req, res) => {
  const customer = await requireCustomer(req);
  const body = z.object({
    booking_id: uuid.optional(),
    package_id: uuid.optional(),
    rating: z.number().int().min(1).max(5),
    title: text(150).optional(),
    comment: text(4000),
    photo_urls: z.array(z.url({ protocol: /^https$/ }).max(1000)).max(10).optional(),
  }).refine((b) => b.booking_id || b.package_id, { message: 'Provide booking_id or package_id', path: ['package_id'] })
    .parse(req.body);

  let packageId = body.package_id ?? null;
  let verified = false;
  if (body.booking_id) {
    const { rows } = await query(
      `SELECT b.status, p.package_id FROM public.bookings b
       JOIN public.proposals p ON p.id = b.accepted_proposal_id
       WHERE b.id = $1 AND b.customer_id = $2`, [body.booking_id, customer.id]);
    if (!rows[0]) throw notFound('Booking');
    verified = rows[0].status === 'COMPLETED';
    packageId ??= rows[0].package_id;
  }
  const { rows } = await query(
    `INSERT INTO public.reviews (booking_id, package_id, customer_id, rating, title, comment, photo_urls, is_verified_booking)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, booking_id, package_id, rating, title, comment, photo_urls, is_verified_booking, status, created_at`,
    [body.booking_id ?? null, packageId, customer.id, body.rating, body.title ?? null, body.comment, body.photo_urls ?? [], verified],
  );
  res.status(201).json(rows[0]);
});

export default router;
