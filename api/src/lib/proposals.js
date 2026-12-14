import { createHash, randomBytes } from 'node:crypto';

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

/**
 * Customer-safe proposal: built only from v_customer_proposals and
 * v_customer_proposal_lines, which exclude net cost, markup and supplier ids.
 */
export async function loadCustomerProposal(db, proposalId) {
  const { rows } = await db.query('SELECT * FROM public.v_customer_proposals WHERE id = $1', [proposalId]);
  if (!rows[0]) return null;
  // Sequential on purpose: `db` may be a single transaction client, which cannot run queries concurrently.
  const days = await db.query(
    `SELECT id, day_number, trip_date, destination_id, title, description, meals_included, overnight_location
     FROM public.proposal_days WHERE proposal_id = $1 ORDER BY day_number`, [proposalId]);
  const lines = await db.query(
    'SELECT * FROM public.v_customer_proposal_lines WHERE proposal_id = $1 ORDER BY line_order, id', [proposalId]);
  const p = rows[0];
  return {
    ...p,
    is_expired: p.status === 'QUOTE_SENT' && p.expiry_at !== null && p.expiry_at <= new Date(),
    days: days.rows,
    lines: lines.rows,
  };
}

/** Moves an enquiry to `to` only when its current status is one of `from`; never throws on a no-op. */
export function advanceEnquiry(db, enquiryId, from, to) {
  return db.query(
    'UPDATE public.trip_enquiries SET status = $2 WHERE id = $1 AND status = ANY($3::public.enquiry_status[])',
    [enquiryId, to, from],
  );
}
