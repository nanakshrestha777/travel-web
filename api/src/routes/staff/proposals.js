import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config.js';
import { pool, query, withTransaction } from '../../db.js';
import { STAFF_ROLES, requireRole } from '../../lib/auth.js';
import { HttpError, conflict, notFound } from '../../lib/errors.js';
import { advanceEnquiry, hashToken, newToken } from '../../lib/proposals.js';
import { Where, idParam, isoDate, pageQuery, paged, paisa, text, textList, uuid } from '../../lib/validate.js';

const router = Router();
router.use(requireRole(...STAFF_ROLES));
// Same roles the proposal_lines RLS policy allows to write.
const canWrite = requireRole('administrator', 'manager', 'travel_consultant');

const dayInput = z.object({
  day_number: z.number().int().min(1).max(90),
  trip_date: isoDate.nullable().optional(),
  destination_id: uuid.nullable().optional(),
  title: text(200),
  description: text(4000),
  meals_included: textList.optional(),
  overnight_location: text(200).nullable().optional(),
});

const lineInput = z.object({
  day_number: z.number().int().min(1).max(90).optional(),
  line_order: z.number().int().min(1).max(1000).optional(),
  service_type: z.enum(['accommodation', 'transport', 'activity', 'guide', 'permit', 'meal', 'other']),
  supplier_id: uuid,
  room_type_id: uuid.nullable().optional(),
  rate_contract_id: uuid.nullable().optional(),
  title: text(200),
  description: text(2000).nullable().optional(),
  quantity: z.number().positive().max(99999999).optional(),
  unit_label: text(40).optional(),
  net_cost_paisa: paisa,
  markup_paisa: paisa.optional(),
  sell_price_paisa: paisa,
  tax_paisa: paisa.optional(),
  is_customer_visible: z.boolean().optional(),
});

const days = z.array(dayInput).max(90).refine(
  (list) => new Set(list.map((d) => d.day_number)).size === list.length, 'day_number values must be unique');
const lines = z.array(lineInput).max(300);

const header = z.object({
  package_id: uuid.nullable().optional(),
  title: text(200),
  inclusions: textList.optional(),
  exclusions: textList.optional(),
  discount_paisa: paisa.optional(),
});

async function insertDaysAndLines(db, proposalId, dayList = [], lineList = []) {
  const dayIds = new Map();
  for (const d of dayList) {
    const { rows } = await db.query(
      `INSERT INTO public.proposal_days (proposal_id, day_number, trip_date, destination_id, title, description, meals_included, overnight_location)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [proposalId, d.day_number, d.trip_date ?? null, d.destination_id ?? null, d.title, d.description,
        d.meals_included ?? [], d.overnight_location ?? null],
    );
    dayIds.set(d.day_number, rows[0].id);
  }
  for (const [i, l] of lineList.entries()) {
    if (l.day_number !== undefined && !dayIds.has(l.day_number)) {
      throw new HttpError(400, 'validation_error', `Line "${l.title}" refers to day ${l.day_number}, which is not in days`);
    }
    await db.query(
      `INSERT INTO public.proposal_lines (proposal_id, proposal_day_id, line_order, service_type, supplier_id, room_type_id,
         rate_contract_id, title, description, quantity, unit_label, net_cost_paisa, markup_paisa, sell_price_paisa,
         tax_paisa, is_customer_visible)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [proposalId, dayIds.get(l.day_number) ?? null, l.line_order ?? i + 1, l.service_type, l.supplier_id,
        l.room_type_id ?? null, l.rate_contract_id ?? null, l.title, l.description ?? null, l.quantity ?? 1,
        l.unit_label ?? 'unit', l.net_cost_paisa, l.markup_paisa ?? 0, l.sell_price_paisa, l.tax_paisa ?? 0,
        l.is_customer_visible ?? true],
    );
  }
}

// The line trigger recomputes totals only when lines change, so a discount edit recomputes the total here.
function setDiscount(db, proposalId, discountPaisa) {
  return db.query(
    `UPDATE public.proposals
     SET discount_paisa = $2, total_sell_paisa = GREATEST(subtotal_sell_paisa - $2, 0) + tax_total_paisa
     WHERE id = $1`,
    [proposalId, discountPaisa],
  );
}

/** Full internal view: includes net cost, markup and margin. Staff only. */
async function loadStaffProposal(db, id) {
  const { rows } = await db.query(
    `SELECT p.*, te.reference_code AS enquiry_reference, te.customer_id, c.full_name AS customer_name
     FROM public.proposals p
     JOIN public.trip_enquiries te ON te.id = p.enquiry_id
     JOIN public.customers c ON c.id = te.customer_id
     WHERE p.id = $1`, [id]);
  if (!rows[0]) return null;
  // Sequential on purpose: `db` may be a single transaction client, which cannot run queries concurrently.
  const dayRows = await db.query('SELECT * FROM public.proposal_days WHERE proposal_id = $1 ORDER BY day_number', [id]);
  const lineRows = await db.query(
    `SELECT pl.*, s.display_name AS supplier_name FROM public.proposal_lines pl
     JOIN public.suppliers s ON s.id = pl.supplier_id
     WHERE pl.proposal_id = $1 ORDER BY pl.line_order, pl.id`, [id]);
  const margins = await db.query(
    `SELECT total_net_cost_paisa, total_markup_paisa, gross_profit_paisa
     FROM public.v_staff_proposal_margins WHERE proposal_id = $1`, [id]);
  const revisions = await db.query('SELECT * FROM public.proposal_revisions WHERE proposal_id = $1 ORDER BY created_at', [id]);
  // The token hash is a credential; it never leaves the API.
  const { access_token_hash: hash, ...proposal } = rows[0];
  return {
    ...proposal,
    has_share_link: hash !== null,
    margins: margins.rows[0],
    days: dayRows.rows,
    lines: lineRows.rows,
    revisions: revisions.rows,
  };
}

router.get('/', async (req, res) => {
  const q = pageQuery.extend({
    enquiry_id: uuid.optional(),
    status: z.enum(['DRAFT', 'QUOTE_SENT', 'CHANGES_REQUESTED', 'CUSTOMER_APPROVED', 'EXPIRED', 'SUPERSEDED', 'REJECTED']).optional(),
  }).parse(req.query);
  const where = new Where().add('p.enquiry_id = ?', q.enquiry_id).add('p.status = ?', q.status);
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT p.id, p.proposal_code, p.enquiry_id, te.reference_code AS enquiry_reference, p.version, p.title,
                  p.status, p.currency, p.total_sell_paisa, p.issued_at, p.expiry_at, p.approved_at, p.created_at
           FROM public.proposals p JOIN public.trip_enquiries te ON te.id = p.enquiry_id
           ${where.sql} ORDER BY p.created_at DESC ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM public.proposals p ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/:id', async (req, res) => {
  const proposal = await loadStaffProposal(pool, idParam(req));
  if (!proposal) throw notFound('Proposal');
  res.json(proposal);
});

// Creates the next draft version for an enquiry.
router.post('/', canWrite, async (req, res) => {
  const body = header.extend({ enquiry_id: uuid, days: days.optional(), lines: lines.optional() }).parse(req.body);
  const proposal = await withTransaction(req.user, async (db) => {
    // Locking the enquiry serialises version numbering.
    const enquiry = await db.query('SELECT id, status FROM public.trip_enquiries WHERE id = $1 FOR UPDATE', [body.enquiry_id]);
    if (!enquiry.rows[0]) throw notFound('Enquiry');
    const { rows } = await db.query(
      `INSERT INTO public.proposals (enquiry_id, package_id, version, title, inclusions, exclusions, created_by)
       VALUES ($1, $2, (SELECT COALESCE(MAX(version), 0) + 1 FROM public.proposals WHERE enquiry_id = $1), $3, $4, $5, $6)
       RETURNING id`,
      [body.enquiry_id, body.package_id ?? null, body.title, body.inclusions ?? [], body.exclusions ?? [], req.user.id],
    );
    await insertDaysAndLines(db, rows[0].id, body.days, body.lines);
    if (body.discount_paisa) await setDiscount(db, rows[0].id, body.discount_paisa);
    // Drafting a quote implies the enquiry has been picked up.
    await db.query(
      `UPDATE public.trip_enquiries SET status = 'IN_REVIEW', first_response_at = COALESCE(first_response_at, now())
       WHERE id = $1 AND status = 'ENQUIRY_NEW'`, [body.enquiry_id]);
    await advanceEnquiry(db, body.enquiry_id, ['IN_REVIEW', 'AVAILABILITY_PENDING', 'CHANGES_REQUESTED'], 'PROPOSAL_DRAFT');
    return loadStaffProposal(db, rows[0].id);
  });
  res.status(201).json(proposal);
});

// Drafts are editable; once sent, a proposal is an immutable snapshot (use /revise for a new version).
router.patch('/:id', canWrite, async (req, res) => {
  const id = idParam(req);
  const body = header.partial().extend({ days: days.optional(), lines: lines.optional() }).parse(req.body);
  const proposal = await withTransaction(req.user, async (db) => {
    const current = await db.query('SELECT status, discount_paisa FROM public.proposals WHERE id = $1 FOR UPDATE', [id]);
    if (!current.rows[0]) throw notFound('Proposal');
    if (current.rows[0].status !== 'DRAFT') throw conflict('Only DRAFT proposals can be edited; create a revision instead');

    const fields = ['package_id', 'title', 'inclusions', 'exclusions'].filter((k) => body[k] !== undefined);
    if (fields.length) {
      await db.query(
        `UPDATE public.proposals SET ${fields.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`,
        [id, ...fields.map((k) => body[k])]);
    }
    if (body.days || body.lines) {
      // Days and lines are replaced together: lines point at days by day_number.
      if (!body.days || !body.lines) throw new HttpError(400, 'validation_error', 'Send days and lines together; both are replaced');
      await setDiscount(db, id, 0);
      await db.query('DELETE FROM public.proposal_lines WHERE proposal_id = $1', [id]);
      await db.query('DELETE FROM public.proposal_days WHERE proposal_id = $1', [id]);
      await insertDaysAndLines(db, id, body.days, body.lines);
    }
    await setDiscount(db, id, body.discount_paisa ?? current.rows[0].discount_paisa);
    return loadStaffProposal(db, id);
  });
  res.json(proposal);
});

// Issues the quote. The share token is returned once and only its SHA-256 hash is stored.
router.post('/:id/send', canWrite, async (req, res) => {
  const id = idParam(req);
  const body = z.object({
    expires_in_hours: z.number().int().min(1).max(24 * 90).default(config.proposalExpiryHours),
  }).parse(req.body ?? {});
  const token = newToken();
  const proposal = await withTransaction(req.user, async (db) => {
    const current = await db.query('SELECT enquiry_id, status FROM public.proposals WHERE id = $1 FOR UPDATE', [id]);
    if (!current.rows[0]) throw notFound('Proposal');
    if (current.rows[0].status !== 'DRAFT') throw conflict(`Proposal is already ${current.rows[0].status}`);
    const lineCount = await db.query('SELECT count(*)::int AS n FROM public.proposal_lines WHERE proposal_id = $1', [id]);
    if (!lineCount.rows[0].n) throw conflict('A proposal needs at least one line before it can be sent');

    const enquiryId = current.rows[0].enquiry_id;
    await db.query(
      `UPDATE public.proposals SET status = 'SUPERSEDED'
       WHERE enquiry_id = $1 AND id <> $2 AND status IN ('QUOTE_SENT', 'CHANGES_REQUESTED')`, [enquiryId, id]);
    await db.query(
      `UPDATE public.proposals
       SET status = 'QUOTE_SENT', access_token_hash = $2, issued_at = now(), expiry_at = now() + make_interval(hours => $3)
       WHERE id = $1`, [id, hashToken(token), body.expires_in_hours]);
    // Raises (422) through the state machine if the enquiry is not at a stage where a quote can go out.
    await db.query("UPDATE public.trip_enquiries SET status = 'QUOTE_SENT' WHERE id = $1", [enquiryId]);
    return loadStaffProposal(db, id);
  });
  res.json({ proposal, share_token: token, share_path: `/api/v1/proposals/shared/${token}` });
});

// Clones a sent proposal into the next DRAFT version and closes its open change requests.
router.post('/:id/revise', canWrite, async (req, res) => {
  const id = idParam(req);
  const body = z.object({ resolution_notes: text(2000).optional() }).parse(req.body ?? {});
  const proposal = await withTransaction(req.user, async (db) => {
    const source = await db.query('SELECT * FROM public.proposals WHERE id = $1', [id]);
    const src = source.rows[0];
    if (!src) throw notFound('Proposal');
    if (src.status === 'DRAFT') throw conflict('This proposal is still a draft; edit it directly');
    if (src.status === 'CUSTOMER_APPROVED') throw conflict('An approved proposal cannot be revised');
    await db.query('SELECT id FROM public.trip_enquiries WHERE id = $1 FOR UPDATE', [src.enquiry_id]);

    const { rows } = await db.query(
      `INSERT INTO public.proposals (enquiry_id, package_id, version, title, inclusions, exclusions, created_by)
       VALUES ($1, $2, (SELECT MAX(version) + 1 FROM public.proposals WHERE enquiry_id = $1), $3, $4, $5, $6)
       RETURNING id`,
      [src.enquiry_id, src.package_id, src.title, src.inclusions, src.exclusions, req.user.id]);
    const newId = rows[0].id;
    await db.query(
      `INSERT INTO public.proposal_days (proposal_id, day_number, trip_date, destination_id, title, description, meals_included, overnight_location)
       SELECT $2, day_number, trip_date, destination_id, title, description, meals_included, overnight_location
       FROM public.proposal_days WHERE proposal_id = $1`, [id, newId]);
    await db.query(
      `INSERT INTO public.proposal_lines (proposal_id, proposal_day_id, line_order, service_type, supplier_id, room_type_id,
         rate_contract_id, title, description, quantity, unit_label, net_cost_paisa, markup_paisa, sell_price_paisa,
         tax_paisa, is_customer_visible)
       SELECT $2, nd.id, l.line_order, l.service_type, l.supplier_id, l.room_type_id, l.rate_contract_id, l.title,
              l.description, l.quantity, l.unit_label, l.net_cost_paisa, l.markup_paisa, l.sell_price_paisa,
              l.tax_paisa, l.is_customer_visible
       FROM public.proposal_lines l
       LEFT JOIN public.proposal_days od ON od.id = l.proposal_day_id
       LEFT JOIN public.proposal_days nd ON nd.proposal_id = $2 AND nd.day_number = od.day_number
       WHERE l.proposal_id = $1`, [id, newId]);
    if (src.discount_paisa) await setDiscount(db, newId, src.discount_paisa);
    await db.query(
      `UPDATE public.proposal_revisions SET resolved_in_proposal_id = $2, resolution_notes = COALESCE($3, resolution_notes)
       WHERE proposal_id = $1 AND resolved_in_proposal_id IS NULL`, [id, newId, body.resolution_notes ?? null]);
    await advanceEnquiry(db, src.enquiry_id, ['QUOTE_SENT', 'CHANGES_REQUESTED'], 'PROPOSAL_DRAFT');
    return loadStaffProposal(db, newId);
  });
  res.status(201).json(proposal);
});

// Internal change request logged by staff (customers use the shared link).
router.post('/:id/revisions', canWrite, async (req, res) => {
  const id = idParam(req);
  const body = z.object({ change_summary: text(2000), requested_changes: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
  const { rows } = await query(
    `INSERT INTO public.proposal_revisions (proposal_id, requested_by_customer, requested_by_user_id, change_summary, requested_changes)
     VALUES ($1, FALSE, $2, $3, $4) RETURNING *`,
    [id, req.user.id, body.change_summary, JSON.stringify(body.requested_changes ?? {})]);
  res.status(201).json(rows[0]);
});

export default router;
