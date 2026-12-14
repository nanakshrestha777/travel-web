// Public "Plan My Trip" enquiry submission and the token-protected proposal link sent to customers.
import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { optionalAuth } from '../lib/auth.js';
import { HttpError, conflict, notFound } from '../lib/errors.js';
import { advanceEnquiry, hashToken, loadCustomerProposal } from '../lib/proposals.js';
import { isoDate, jsonObject, paisa, text, textList } from '../lib/validate.js';

const router = Router();

/** Trip fields shared by public submission and staff-entered enquiries. */
export const tripFields = z.object({
  origin: text(120),
  destinations: z.array(text(120)).min(1).max(20),
  start_date: isoDate,
  end_date: isoDate,
  adult_count: z.number().int().min(1).max(200).optional(),
  child_count: z.number().int().min(0).max(200).optional(),
  travellers_summary: jsonObject.optional(),
  budget_min_paisa: paisa.nullable().optional(),
  budget_max_paisa: paisa.nullable().optional(),
  accommodation_pref: text(500).nullable().optional(),
  vehicle_pref: text(500).nullable().optional(),
  activities_pref: textList.optional(),
  special_needs: text(2000).nullable().optional(),
});

export const customerFields = z.object({
  full_name: text(120).min(2),
  phone: text(30).optional(),
  email: z.email().max(254).optional(),
  preferred_contact: z.enum(['email', 'phone', 'whatsapp', 'viber']).optional(),
  country_code: z.string().regex(/^[A-Z]{2}$/).optional(),
  marketing_consent: z.boolean().optional(),
}).refine((c) => c.phone || c.email, { message: 'Provide a phone number or an email address', path: ['phone'] });

const enquiryBody = tripFields.extend({ customer: customerFields.optional() });

export async function insertEnquiry(db, customerId, trip, extra = {}) {
  const data = { customer_id: customerId, ...trip, ...extra };
  if (data.travellers_summary) data.travellers_summary = JSON.stringify(data.travellers_summary);
  const cols = Object.keys(data).filter((k) => data[k] !== undefined);
  const { rows } = await db.query(
    `INSERT INTO public.trip_enquiries (${cols.join(', ')})
     VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    cols.map((k) => data[k]),
  );
  return rows[0];
}

router.post('/enquiries', optionalAuth, async (req, res) => {
  const { customer, ...trip } = enquiryBody.parse(req.body);
  const enquiry = await withTransaction(null, async (db) => {
    let customerId;
    if (req.user?.role === 'traveler') {
      // Signed-in travelers always enquire as their own customer profile.
      const own = await db.query('SELECT id FROM public.customers WHERE user_id = $1', [req.user.id]);
      customerId = own.rows[0]?.id;
    }
    if (!customerId) {
      if (!customer) throw new HttpError(400, 'validation_error', 'customer details are required');
      // Reuse an account-less customer only on an exact email + phone match, and never
      // overwrite its details from an anonymous request.
      const existing = await db.query(
        `SELECT id FROM public.customers
         WHERE user_id IS NULL AND email IS NOT DISTINCT FROM $1::citext AND phone IS NOT DISTINCT FROM $2
         ORDER BY created_at LIMIT 1`,
        [customer.email ?? null, customer.phone ?? null],
      );
      customerId = existing.rows[0]?.id;
      if (!customerId) {
        const created = await db.query(
          `INSERT INTO public.customers (full_name, phone, email, preferred_contact, country_code, marketing_consent, consent_at)
           VALUES ($1, $2, $3, COALESCE($4::public.contact_channel, 'whatsapp'), COALESCE($5, 'NP'), $6, CASE WHEN $6 THEN now() END)
           RETURNING id`,
          [customer.full_name, customer.phone ?? null, customer.email ?? null,
            customer.preferred_contact ?? null, customer.country_code ?? null, customer.marketing_consent ?? false],
        );
        customerId = created.rows[0].id;
      }
    }
    return insertEnquiry(db, customerId, trip);
  });
  res.status(201).json({
    reference_code: enquiry.reference_code,
    status: enquiry.status,
    created_at: enquiry.created_at,
  });
});

// ---------------------------------------------------------------------------
// Shared proposal link: the token itself is the credential.
// ---------------------------------------------------------------------------
const token = z.string().min(20).max(200);

async function findSharedProposal(db, rawToken) {
  const { rows } = await db.query(
    "SELECT id, enquiry_id, status, expiry_at FROM public.proposals WHERE access_token_hash = $1 AND status <> 'DRAFT'",
    [hashToken(token.parse(rawToken))],
  );
  if (!rows[0]) throw notFound('Proposal');
  return rows[0];
}

function assertOpen(proposal) {
  if (proposal.status !== 'QUOTE_SENT') throw conflict(`Proposal is ${proposal.status} and can no longer be changed`);
  if (proposal.expiry_at && proposal.expiry_at <= new Date()) {
    throw new HttpError(410, 'expired', 'This proposal has expired; please ask for an updated quote');
  }
}

router.get('/proposals/shared/:token', async (req, res) => {
  const found = await findSharedProposal(pool, req.params.token);
  res.json(await loadCustomerProposal(pool, found.id));
});

router.post('/proposals/shared/:token/approve', async (req, res) => {
  const body = z.object({
    approved_by_name: text(120).min(2),
    accept_terms: z.literal(true, { error: 'Terms must be accepted to approve' }),
  }).parse(req.body);
  const result = await withTransaction(null, async (db) => {
    const found = await findSharedProposal(db, req.params.token);
    // Locks the row so concurrent approvals cannot both pass the status check.
    const locked = await db.query('SELECT id, enquiry_id, status, expiry_at FROM public.proposals WHERE id = $1 FOR UPDATE', [found.id]);
    assertOpen(locked.rows[0]);
    await db.query(
      `UPDATE public.proposals
       SET status = 'CUSTOMER_APPROVED', approved_at = now(), approved_by_name = $2, approval_evidence = $3
       WHERE id = $1`,
      [found.id, body.approved_by_name, JSON.stringify({
        method: 'shared_link',
        ip: req.ip,
        user_agent: req.get('user-agent')?.slice(0, 500) ?? null,
        accepted_terms_at: new Date().toISOString(),
      })],
    );
    await db.query("UPDATE public.trip_enquiries SET status = 'CUSTOMER_APPROVED' WHERE id = $1", [found.enquiry_id]);
    return loadCustomerProposal(db, found.id);
  });
  res.json(result);
});

router.post('/proposals/shared/:token/request-changes', async (req, res) => {
  const body = z.object({ change_summary: text(2000), requested_changes: jsonObject.optional() }).parse(req.body);
  const result = await withTransaction(null, async (db) => {
    const found = await findSharedProposal(db, req.params.token);
    const locked = await db.query('SELECT id, status, expiry_at FROM public.proposals WHERE id = $1 FOR UPDATE', [found.id]);
    assertOpen(locked.rows[0]);
    await db.query(
      `INSERT INTO public.proposal_revisions (proposal_id, requested_by_customer, change_summary, requested_changes)
       VALUES ($1, TRUE, $2, $3)`,
      [found.id, body.change_summary, JSON.stringify(body.requested_changes ?? {})],
    );
    await db.query("UPDATE public.proposals SET status = 'CHANGES_REQUESTED' WHERE id = $1", [found.id]);
    await advanceEnquiry(db, found.enquiry_id, ['QUOTE_SENT'], 'CHANGES_REQUESTED');
    return loadCustomerProposal(db, found.id);
  });
  res.json(result);
});

export default router;
