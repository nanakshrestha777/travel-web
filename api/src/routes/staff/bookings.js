import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../../db.js';
import { STAFF_ROLES, requireRole } from '../../lib/auth.js';
import { HttpError, conflict, notFound } from '../../lib/errors.js';
import { advanceEnquiry } from '../../lib/proposals.js';
import { Where, idParam, jsonObject, likeTerm, pageQuery, paged, paisa, text, uuid } from '../../lib/validate.js';

const router = Router();
router.use(requireRole(...STAFF_ROLES));
const canWrite = requireRole('administrator', 'manager', 'travel_consultant', 'reservation_officer');

const bookingStatus = z.enum([
  'AWAITING_DEPOSIT', 'DEPOSIT_PAID', 'FULLY_PAID', 'BOOKING_CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REFUNDED',
]);

const FROM = `public.bookings b
  JOIN public.customers c ON c.id = b.customer_id
  JOIN public.trip_enquiries te ON te.id = b.enquiry_id`;
const COLS = 'b.*, c.full_name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, te.reference_code AS enquiry_reference';

router.get('/', async (req, res) => {
  const q = pageQuery.extend({
    status: bookingStatus.optional(),
    customer_id: uuid.optional(),
    enquiry_id: uuid.optional(),
    q: z.string().trim().min(1).max(100).optional(),
  }).parse(req.query);
  const where = new Where()
    .add('b.status = ?', q.status)
    .add('b.customer_id = ?', q.customer_id)
    .add('b.enquiry_id = ?', q.enquiry_id)
    .add('(b.booking_reference ILIKE ? OR c.full_name ILIKE ?)', q.q && likeTerm(q.q));
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT ${COLS} FROM ${FROM} ${where.sql} ORDER BY b.created_at DESC ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM ${FROM} ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/:id', async (req, res) => {
  const id = idParam(req);
  const { rows } = await query(`SELECT ${COLS} FROM ${FROM} WHERE b.id = $1`, [id]);
  if (!rows[0]) throw notFound('Booking');
  const [reservations, payments] = await Promise.all([
    query('SELECT * FROM public.reservations WHERE booking_id = $1 ORDER BY start_date', [id]),
    query('SELECT * FROM public.payments WHERE booking_id = $1 ORDER BY created_at', [id]),
  ]);
  res.json({ ...rows[0], reservations: reservations.rows, payments: payments.rows });
});

/** Validates a coupon against the booking total and consumes one use. Returns the discount in paisa. */
async function redeemCoupon(db, code, totalPaisa) {
  const { rows } = await db.query('SELECT * FROM public.coupons WHERE code = $1 FOR UPDATE', [code]);
  const coupon = rows[0];
  const now = new Date();
  const invalid = (why) => new HttpError(422, 'coupon_invalid', why);
  if (!coupon || !coupon.is_active) throw invalid('Coupon code is not valid');
  if (now < coupon.valid_from || now > coupon.valid_to) throw invalid('Coupon is outside its validity period');
  if (coupon.usage_limit !== null && coupon.times_used >= coupon.usage_limit) throw invalid('Coupon has reached its usage limit');
  if (totalPaisa < coupon.min_booking_paisa) throw invalid('Booking total is below the coupon minimum');

  let discount = coupon.discount_type === 'percentage'
    ? Math.floor((totalPaisa * coupon.discount_value) / 100)
    : coupon.discount_value;
  if (coupon.max_discount_paisa !== null) discount = Math.min(discount, coupon.max_discount_paisa);
  discount = Math.min(discount, totalPaisa);
  await db.query('UPDATE public.coupons SET times_used = times_used + 1 WHERE id = $1', [coupon.id]);
  return { couponId: coupon.id, discount };
}

// Converts a customer-approved proposal into a booking. Amounts are copied from the proposal snapshot.
router.post('/', canWrite, async (req, res) => {
  const body = z.object({
    proposal_id: uuid,
    deposit_required_paisa: paisa,
    coupon_code: z.string().trim().min(3).max(40).optional(),
    coordinator_user_id: uuid.optional(),
    policy_snapshot: jsonObject.optional(),
  }).parse(req.body);

  const booking = await withTransaction(req.user, async (db) => {
    const { rows } = await db.query(
      `SELECT p.id, p.status, p.enquiry_id, p.total_sell_paisa, p.currency, p.accepted_policy_snapshot,
              te.customer_id, te.start_date, te.end_date
       FROM public.proposals p JOIN public.trip_enquiries te ON te.id = p.enquiry_id
       WHERE p.id = $1 FOR UPDATE OF p`, [body.proposal_id]);
    const proposal = rows[0];
    if (!proposal) throw notFound('Proposal');
    if (proposal.status !== 'CUSTOMER_APPROVED') throw conflict('Only a customer-approved proposal can be booked');

    let total = proposal.total_sell_paisa;
    let coupon = { couponId: null, discount: 0 };
    if (body.coupon_code) {
      coupon = await redeemCoupon(db, body.coupon_code, total);
      total -= coupon.discount;
    }
    const created = await db.query(
      `INSERT INTO public.bookings (enquiry_id, customer_id, accepted_proposal_id, coupon_id, travel_start_date,
         travel_end_date, currency, total_amount_paisa, discount_amount_paisa, deposit_required_paisa,
         policy_snapshot, coordinator_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [proposal.enquiry_id, proposal.customer_id, proposal.id, coupon.couponId, proposal.start_date, proposal.end_date,
        proposal.currency, total, coupon.discount, body.deposit_required_paisa,
        JSON.stringify(body.policy_snapshot ?? proposal.accepted_policy_snapshot), body.coordinator_user_id ?? req.user.id]);
    await advanceEnquiry(db, proposal.enquiry_id, ['CUSTOMER_APPROVED', 'HOLD_CONFIRMED'], 'PAYMENT_PENDING');
    return created.rows[0];
  });
  res.status(201).json(booking);
});

// Payment-driven statuses (DEPOSIT_PAID, FULLY_PAID, REFUNDED) are set by the database from verified payments.
const MANUAL_TRANSITIONS = {
  BOOKING_CONFIRMED: ['DEPOSIT_PAID', 'FULLY_PAID'],
  IN_PROGRESS: ['BOOKING_CONFIRMED', 'FULLY_PAID'],
  COMPLETED: ['IN_PROGRESS'],
  CANCELLED: ['AWAITING_DEPOSIT', 'DEPOSIT_PAID', 'FULLY_PAID', 'BOOKING_CONFIRMED', 'IN_PROGRESS'],
};

router.patch('/:id', canWrite, async (req, res) => {
  const id = idParam(req);
  const body = z.object({
    status: z.enum(Object.keys(MANUAL_TRANSITIONS)).optional(),
    cancellation_reason: text(2000).optional(),
    coordinator_user_id: uuid.nullable().optional(),
  }).refine((b) => b.status !== 'CANCELLED' || b.cancellation_reason, {
    message: 'cancellation_reason is required when cancelling', path: ['cancellation_reason'],
  }).refine((b) => b.status || b.coordinator_user_id !== undefined, { message: 'No fields to update' })
    .parse(req.body);

  const booking = await withTransaction(req.user, async (db) => {
    const current = await db.query('SELECT status, enquiry_id FROM public.bookings WHERE id = $1 FOR UPDATE', [id]);
    if (!current.rows[0]) throw notFound('Booking');
    const { status: from, enquiry_id: enquiryId } = current.rows[0];

    if (body.coordinator_user_id !== undefined) {
      await db.query('UPDATE public.bookings SET coordinator_user_id = $2 WHERE id = $1', [id, body.coordinator_user_id]);
    }
    if (body.status) {
      if (!MANUAL_TRANSITIONS[body.status].includes(from)) throw conflict(`A ${from} booking cannot be moved to ${body.status}`);
      await db.query(
        `UPDATE public.bookings SET status = $2::public.booking_status,
           confirmed_at = CASE WHEN $2::public.booking_status = 'BOOKING_CONFIRMED' THEN now() ELSE confirmed_at END,
           cancelled_at = CASE WHEN $2::public.booking_status = 'CANCELLED' THEN now() ELSE cancelled_at END,
           cancellation_reason = CASE WHEN $2::public.booking_status = 'CANCELLED' THEN $3 ELSE cancellation_reason END
         WHERE id = $1`, [id, body.status, body.cancellation_reason ?? null]);
      // Keep the enquiry pipeline in step with the booking.
      if (body.status === 'BOOKING_CONFIRMED') {
        await advanceEnquiry(db, enquiryId, ['HOLD_CONFIRMED', 'PAYMENT_PENDING'], 'BOOKING_CONFIRMED');
      } else if (body.status === 'COMPLETED') {
        await advanceEnquiry(db, enquiryId, ['BOOKING_CONFIRMED'], 'COMPLETED');
      } else if (body.status === 'CANCELLED') {
        await db.query(
          `UPDATE public.trip_enquiries SET status = 'CANCELLED'
           WHERE id = $1 AND status NOT IN ('COMPLETED', 'CANCELLED', 'LOST')`, [enquiryId]);
      }
    }
    return (await db.query(`SELECT ${COLS} FROM ${FROM} WHERE b.id = $1`, [id])).rows[0];
  });
  res.json(booking);
});

export default router;
