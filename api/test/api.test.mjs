// End-to-end tests against a real PostgreSQL database.
// Point TEST_DATABASE_URL at a DISPOSABLE database that has been migrated and seeded:
//   NODE_ENV=test node scripts/migrate.mjs --seed && npm test
// The tests insert rows and do not clean up.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { pool } from '../src/db.js';
import { hashPassword } from '../src/lib/auth.js';

const run = randomUUID().slice(0, 8);
const PASSWORD = 'correct-horse-battery';
const SEED_TOKEN = 'dev-sample-proposal-token-do-not-use-in-prod';
const HOTEL_SUPPLIER = '33333333-3333-4333-8333-333333333301';
let server;
let base;
const tokens = {};

async function api(method, path, { body, token, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function ok(method, path, opts, expected = 200) {
  const res = await api(method, path, opts);
  assert.equal(res.status, expected, `${method} ${path} -> ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

before(async () => {
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const hash = await hashPassword(PASSWORD);
  for (const role of ['administrator', 'travel_consultant', 'reservation_officer', 'finance']) {
    const email = `${role}-${run}@test.example`;
    await pool.query(
      'INSERT INTO public.users (full_name, email, role, password_hash) VALUES ($1, $2, $3, $4)',
      [`Test ${role}`, email, role, hash]);
    tokens[role] = (await ok('POST', '/auth/login', { body: { email, password: PASSWORD } })).token;
  }
});

after(async () => {
  server.close();
  await pool.end();
});

test('public catalogue lists published packages without internal data', async () => {
  const list = await ok('GET', '/packages?limit=5&sort=price_asc');
  assert.ok(list.total >= 1);
  assert.equal(typeof list.data[0].base_price_paisa, 'number');
  const detail = await ok('GET', `/packages/${list.data[0].slug}`);
  assert.ok(Array.isArray(detail.itinerary));
  assert.equal(detail.created_by, undefined);

  const destinations = await ok('GET', '/destinations');
  await ok('GET', `/destinations/${destinations.data[0].slug}`);
  assert.equal((await api('GET', '/packages/no-such-package')).status, 404);
  assert.equal((await api('GET', '/packages?limit=9999')).status, 400);
});

test('authentication: bad credentials, missing token, role enforcement', async () => {
  const email = `administrator-${run}@test.example`;
  assert.equal((await api('POST', '/auth/login', { body: { email, password: 'wrong-password' } })).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email: 'nobody@test.example', password: PASSWORD } })).status, 401);
  assert.equal((await api('GET', '/staff/enquiries')).status, 401);
  assert.equal((await api('GET', '/staff/enquiries', { token: 'not-a-jwt' })).status, 401);
  // Seed staff have no password and must not be able to log in with an empty one.
  assert.equal((await api('POST', '/auth/login', { body: { email: 'admin@travelweb.example.np', password: ' ' } })).status, 401);

  // A consultant cannot write rate contracts or payments, or read the audit trail.
  assert.equal((await api('POST', '/staff/rate-contracts', { token: tokens.travel_consultant, body: {} })).status, 403);
  assert.equal((await api('POST', '/staff/payments', { token: tokens.travel_consultant, body: {} })).status, 403);
  assert.equal((await api('GET', '/staff/audit-events', { token: tokens.travel_consultant })).status, 403);
  assert.equal((await api('POST', '/staff/users', { token: tokens.finance, body: {} })).status, 403);

  const users = await ok('GET', '/staff/users?limit=100', { token: tokens.administrator });
  assert.ok(users.data.every((u) => !('password_hash' in u)));
});

test('supplier settlement details are hidden from non-financial roles', async () => {
  const supplier = await ok('POST', '/staff/suppliers', {
    token: tokens.reservation_officer,
    body: {
      supplier_type: 'transport', legal_name: `Test Cabs ${run} Pvt Ltd`, display_name: `Test Cabs ${run}`,
      contacts: [{ name: 'Ram', phone: '+977-9800000000' }], payout_details: { bank: 'NIC', account: '0012' },
    },
  }, 201);
  assert.match(supplier.supplier_code, /^SUP-\d{5}$/);
  assert.equal(supplier.payout_details, undefined);
  assert.deepEqual(supplier.contacts, [{ name: 'Ram', phone: '+977-9800000000' }]);
  const asFinance = await ok('GET', `/staff/suppliers/${supplier.id}`, { token: tokens.finance });
  assert.deepEqual(asFinance.payout_details, { bank: 'NIC', account: '0012' });

  const contract = await ok('POST', '/staff/rate-contracts', {
    token: tokens.administrator,
    body: {
      contract_code: `RC-${run}`, supplier_id: supplier.id, net_rate_paisa: 900000,
      valid_from: '2027-01-01', valid_to: '2027-12-31', blackout_dates: ['[2027-10-01,2027-10-05]'],
      cancellation_policy: 'Free cancellation up to 24 hours before pickup.',
    },
  }, 201);
  assert.deepEqual(contract.blackout_dates, ['[2027-10-01,2027-10-06)']);
  assert.equal(contract.valid_from, '2027-01-01');
  // Duplicate code -> 409, bad dates -> 422 from the CHECK constraint.
  const dup = { ...contract, id: undefined };
  assert.equal((await api('POST', '/staff/rate-contracts', {
    token: tokens.administrator,
    body: { contract_code: `RC-${run}`, supplier_id: supplier.id, net_rate_paisa: 1, valid_from: '2027-01-01', valid_to: '2027-01-02', cancellation_policy: 'x' },
  })).status, 409, JSON.stringify(dup));
  assert.equal((await api('POST', '/staff/rate-contracts', {
    token: tokens.administrator,
    body: { contract_code: `RC2-${run}`, supplier_id: supplier.id, net_rate_paisa: 1, valid_from: '2027-02-01', valid_to: '2027-01-02', cancellation_policy: 'x' },
  })).status, 422);
});

test('seeded shared proposal link exposes no cost or supplier data', async () => {
  const proposal = await ok('GET', `/proposals/shared/${SEED_TOKEN}`);
  assert.equal(proposal.proposal_code, 'PRP-2026-00001');
  assert.equal(proposal.total_sell_paisa, 1300000 + 2750000 + 169000);
  const json = JSON.stringify(proposal);
  for (const secret of ['net_cost_paisa', 'markup_paisa', 'supplier_id', 'rate_contract_id', 'access_token_hash']) {
    assert.ok(!json.includes(secret), `customer proposal leaks ${secret}`);
  }
  assert.equal((await api('GET', '/proposals/shared/this-token-does-not-exist-anywhere')).status, 404);
});

test('full workflow: enquiry -> proposal -> approval -> booking -> verified payment', async () => {
  // Traveler signs up and submits an enquiry as themselves.
  const email = `traveler-${run}@test.example`;
  const traveler = await ok('POST', '/auth/register', { body: { full_name: 'Maya Gurung', email, password: PASSWORD } }, 201);
  assert.equal(traveler.user.role, 'traveler');
  assert.equal((await api('POST', '/auth/register', { body: { full_name: 'Maya Gurung', email, password: PASSWORD } })).status, 409);
  assert.equal((await api('GET', '/staff/enquiries', { token: traveler.token })).status, 403);

  const trip = {
    origin: 'Kathmandu', destinations: ['Pokhara'], start_date: '2027-03-10', end_date: '2027-03-13',
    adult_count: 2, budget_min_paisa: 3000000, budget_max_paisa: 6000000, activities_pref: ['Boating'],
  };
  assert.equal((await api('POST', '/enquiries', { body: trip })).status, 400, 'anonymous enquiry needs customer details');
  assert.equal((await api('POST', '/enquiries', { body: { ...trip, end_date: '2027-03-01' }, token: traveler.token })).status, 422);
  const submitted = await ok('POST', '/enquiries', { body: trip, token: traveler.token }, 201);
  assert.match(submitted.reference_code, /^ENQ-\d{4}-\d{5}$/);

  // Anonymous enquiry creates its own customer and is invisible to the traveler.
  const guest = await ok('POST', '/enquiries', {
    body: { ...trip, customer: { full_name: 'Guest Person', email: `guest-${run}@test.example`, marketing_consent: true } },
  }, 201);
  const mine = await ok('GET', '/me/enquiries', { token: traveler.token });
  assert.deepEqual(mine.data.map((e) => e.reference_code), [submitted.reference_code]);
  const enquiryId = mine.data[0].id;
  assert.equal(mine.data[0].assigned_to, undefined);

  // Staff triage. The database state machine rejects skipping stages.
  const staff = tokens.travel_consultant;
  const found = await ok('GET', `/staff/enquiries?q=${guest.reference_code}`, { token: staff });
  assert.equal(found.total, 1);
  assert.equal(found.data[0].customer_name, 'Guest Person');
  const skip = await api('PATCH', `/staff/enquiries/${enquiryId}`, { token: staff, body: { status: 'BOOKING_CONFIRMED' } });
  assert.equal(skip.status, 422);
  assert.match(skip.body.error.message, /Invalid enquiry status transition/);
  const me = await ok('GET', '/auth/me', { token: staff });
  const assigned = await ok('PATCH', `/staff/enquiries/${enquiryId}`, { token: staff, body: { status: 'IN_REVIEW', assigned_to: me.user.id } });
  assert.ok(assigned.assigned_at && assigned.first_response_at);

  // Draft proposal with a discount; totals come from the database trigger.
  const line = {
    day_number: 1, service_type: 'accommodation', supplier_id: HOTEL_SUPPLIER, title: 'Lakeside hotel, 3 nights',
    quantity: 3, unit_label: 'nights', net_cost_paisa: 1500000, markup_paisa: 300000, sell_price_paisa: 1800000, tax_paisa: 234000,
  };
  const draftBody = {
    enquiry_id: enquiryId, title: 'Pokhara 4D/3N', inclusions: ['Breakfast'], discount_paisa: 100000,
    days: [{ day_number: 1, trip_date: '2027-03-10', title: 'Arrive Pokhara', description: 'Drive and check in.' }],
    lines: [line, { ...line, day_number: undefined, service_type: 'other', title: 'Internal handling fee', sell_price_paisa: 0, net_cost_paisa: 5000, markup_paisa: 0, tax_paisa: 0, is_customer_visible: false }],
  };
  assert.equal((await api('POST', '/staff/proposals', { token: tokens.finance, body: draftBody })).status, 403);
  const draft = await ok('POST', '/staff/proposals', { token: staff, body: draftBody }, 201);
  assert.equal(draft.version, 1);
  assert.equal(draft.subtotal_sell_paisa, 1800000);
  assert.equal(draft.total_sell_paisa, 1800000 - 100000 + 234000);
  assert.equal(draft.margins.total_net_cost_paisa, 1505000);
  assert.equal(draft.lines[0].proposal_day_id, draft.days[0].id);
  assert.equal(draft.access_token_hash, undefined);

  const edited = await ok('PATCH', `/staff/proposals/${draft.id}`, { token: staff, body: { discount_paisa: 50000, title: 'Pokhara Lakeside 4D/3N' } });
  assert.equal(edited.total_sell_paisa, 1800000 - 50000 + 234000);
  assert.equal(edited.lines.length, 2);
  assert.equal((await api('PATCH', `/staff/proposals/${draft.id}`, { token: staff, body: { discount_paisa: 99999999 } })).status, 422);

  // Draft is not reachable by the traveler; sending issues a one-time token.
  assert.equal((await api('GET', `/me/proposals/${draft.id}`, { token: traveler.token })).status, 404);
  const sent = await ok('POST', `/staff/proposals/${draft.id}/send`, { token: staff, body: { expires_in_hours: 48 } });
  assert.equal(sent.proposal.status, 'QUOTE_SENT');
  assert.equal((await api('PATCH', `/staff/proposals/${draft.id}`, { token: staff, body: { title: 'Changed after sending' } })).status, 409);
  assert.equal((await api('POST', `/staff/proposals/${draft.id}/send`, { token: staff })).status, 409);

  const shared = await ok('GET', `/proposals/shared/${sent.share_token}`);
  assert.equal(shared.lines.length, 1, 'hidden internal line must not be shown');
  assert.ok(!JSON.stringify(shared).includes('net_cost'));
  const viaAccount = await ok('GET', `/me/proposals/${draft.id}`, { token: traveler.token });
  assert.equal(viaAccount.total_sell_paisa, shared.total_sell_paisa);

  // Customer asks for changes -> staff revise -> v2 sent -> v1 superseded -> customer approves v2.
  await ok('POST', `/proposals/shared/${sent.share_token}/request-changes`, { body: { change_summary: 'Please add a boat ride.' } });
  const v2 = await ok('POST', `/staff/proposals/${draft.id}/revise`, { token: staff, body: { resolution_notes: 'Added.' } }, 201);
  assert.equal(v2.version, 2);
  assert.equal(v2.status, 'DRAFT');
  assert.equal(v2.total_sell_paisa, edited.total_sell_paisa);
  assert.equal(v2.lines.find((l) => l.title === line.title).proposal_day_id, v2.days[0].id);
  const sent2 = await ok('POST', `/staff/proposals/${v2.id}/send`, { token: staff });
  assert.equal((await ok('GET', `/staff/proposals/${draft.id}`, { token: staff })).status, 'SUPERSEDED');
  assert.equal((await api('POST', `/proposals/shared/${sent.share_token}/approve`, { body: { approved_by_name: 'Maya Gurung', accept_terms: true } })).status, 409);

  assert.equal((await api('POST', '/staff/bookings', { token: staff, body: { proposal_id: v2.id, deposit_required_paisa: 500000 } })).status, 409, 'unapproved proposal cannot be booked');
  assert.equal((await api('POST', `/proposals/shared/${sent2.share_token}/approve`, { body: { approved_by_name: 'Maya Gurung' } })).status, 400);
  const approved = await ok('POST', `/proposals/shared/${sent2.share_token}/approve`, { body: { approved_by_name: 'Maya Gurung', accept_terms: true } });
  assert.equal(approved.status, 'CUSTOMER_APPROVED');
  assert.equal((await api('POST', `/proposals/shared/${sent2.share_token}/approve`, { body: { approved_by_name: 'Maya Gurung', accept_terms: true } })).status, 409);

  // Booking with a 10% coupon capped at NPR 1,000.
  const code = `SAVE${run}`.toUpperCase();
  await ok('POST', '/staff/coupons', {
    token: tokens.administrator,
    body: { code, discount_type: 'percentage', discount_value: 10, max_discount_paisa: 100000, valid_from: '2026-01-01T00:00:00Z', valid_to: '2030-01-01T00:00:00Z', usage_limit: 1 },
  }, 201);
  const total = approved.total_sell_paisa - 100000;
  const booking = await ok('POST', '/staff/bookings', { token: staff, body: { proposal_id: v2.id, deposit_required_paisa: 500000, coupon_code: code.toLowerCase() } }, 201);
  assert.match(booking.booking_reference, /^BKG-\d{4}-\d{5}$/);
  assert.equal(booking.total_amount_paisa, total);
  assert.equal(booking.discount_amount_paisa, 100000);
  assert.equal(booking.travel_start_date, '2027-03-10');
  assert.equal((await api('POST', '/staff/bookings', { token: staff, body: { proposal_id: v2.id, deposit_required_paisa: 0 } })).status, 409, 'one booking per proposal');
  assert.equal((await ok('GET', `/staff/enquiries/${enquiryId}`, { token: staff })).status, 'PAYMENT_PENDING');
  assert.equal((await api('PATCH', `/staff/bookings/${booking.id}`, { token: staff, body: { status: 'BOOKING_CONFIRMED' } })).status, 409, 'cannot confirm before deposit');

  // Payments: idempotent create, unverified money does not count, verification updates the booking.
  const fin = tokens.finance;
  const payBody = { booking_id: booking.id, amount_paisa: 500000, gateway: 'esewa' };
  const key = { 'idempotency-key': `pay-${run}-deposit` };
  const payment = await ok('POST', '/staff/payments', { token: fin, body: payBody, headers: key }, 201);
  const replay = await ok('POST', '/staff/payments', { token: fin, body: payBody, headers: key }, 200);
  assert.equal(replay.id, payment.id);
  assert.equal((await api('POST', '/staff/payments', { token: fin, body: { ...payBody, amount_paisa: 1 }, headers: key })).status, 409);
  assert.equal((await api('POST', '/staff/payments', { token: fin, body: payBody })).status, 400, 'idempotency key is required');
  assert.equal((await ok('GET', `/staff/bookings/${booking.id}`, { token: staff })).paid_amount_paisa, 0);
  assert.equal((await api('POST', `/staff/payments/${payment.id}/verify`, { token: fin })).status, 409, 'gateway reference required');
  assert.equal((await api('POST', `/staff/payments/${payment.id}/verify`, { token: staff, body: { gateway_reference: 'X' } })).status, 403);
  const verified = await ok('POST', `/staff/payments/${payment.id}/verify`, { token: fin, body: { gateway_reference: `ESEWA-${run}`, gateway_payload: { status: 'COMPLETE' } } });
  assert.equal(verified.verified_status, true);
  assert.equal((await api('POST', `/staff/payments/${payment.id}/verify`, { token: fin, body: { gateway_reference: 'again' } })).status, 409);

  let state = await ok('GET', `/staff/bookings/${booking.id}`, { token: staff });
  assert.equal(state.paid_amount_paisa, 500000);
  assert.equal(state.status, 'DEPOSIT_PAID');
  assert.equal(state.payments.length, 1);

  const confirmed = await ok('PATCH', `/staff/bookings/${booking.id}`, { token: staff, body: { status: 'BOOKING_CONFIRMED' } });
  assert.ok(confirmed.confirmed_at);
  assert.equal((await ok('GET', `/staff/enquiries/${enquiryId}`, { token: staff })).status, 'BOOKING_CONFIRMED');

  // Partial refund, then over-refund is refused.
  const refunded = await ok('POST', `/staff/payments/${payment.id}/refund`, { token: fin, body: { amount_paisa: 200000, refund_reference: `RF-${run}` } });
  assert.equal(refunded.status, 'PARTIALLY_REFUNDED');
  assert.equal((await api('POST', `/staff/payments/${payment.id}/refund`, { token: fin, body: { amount_paisa: 400000, refund_reference: 'RF2' } })).status, 409);
  state = await ok('GET', `/staff/bookings/${booking.id}`, { token: staff });
  assert.equal(state.refunded_amount_paisa, 200000);

  // Traveler sees their booking and payments, but never another customer's or internal fields.
  const myBooking = await ok('GET', `/me/bookings/${booking.id}`, { token: traveler.token });
  assert.equal(myBooking.payments.length, 1);
  assert.equal(myBooking.payments[0].gateway_payload, undefined);
  assert.equal(myBooking.coordinator_user_id, undefined);
  const other = await ok('POST', '/auth/register', { body: { full_name: 'Other Person', email: `other-${run}@test.example`, password: PASSWORD } }, 201);
  assert.equal((await api('GET', `/me/bookings/${booking.id}`, { token: other.token })).status, 404);
  assert.equal((await api('GET', `/me/enquiries/${enquiryId}`, { token: other.token })).status, 404);
  assert.equal((await api('GET', `/me/proposals/${v2.id}`, { token: other.token })).status, 404);

  // Reservation needs a supplier confirmation code to be confirmed (database CHECK).
  const resBody = { enquiry_id: enquiryId, booking_id: booking.id, supplier_id: HOTEL_SUPPLIER, service_type: 'accommodation', start_date: '2027-03-10', end_date: '2027-03-13', agreed_net_total_paisa: 1500000 };
  const reservation = await ok('POST', '/staff/reservations', { token: tokens.reservation_officer, body: resBody }, 201);
  assert.equal((await api('PATCH', `/staff/reservations/${reservation.id}`, { token: tokens.reservation_officer, body: { status: 'SUPPLIER_CONFIRMED' } })).status, 422);
  const held = await ok('PATCH', `/staff/reservations/${reservation.id}`, { token: tokens.reservation_officer, body: { status: 'SUPPLIER_CONFIRMED', supplier_confirmation: 'HPH-778' } });
  assert.ok(held.confirmed_at && held.confirmed_by);

  // Saved trips and a review (held as draft until staff publish it).
  const pkg = (await ok('GET', '/packages?limit=1')).data[0];
  await ok('PUT', `/me/saved-trips/${pkg.id}`, { token: traveler.token }, 204);
  await ok('PUT', `/me/saved-trips/${pkg.id}`, { token: traveler.token }, 204);
  assert.equal((await ok('GET', '/me/saved-trips', { token: traveler.token })).data.length, 1);
  await ok('DELETE', `/me/saved-trips/${pkg.id}`, { token: traveler.token }, 204);
  const review = await ok('POST', '/me/reviews', { token: traveler.token, body: { package_id: pkg.id, rating: 5, comment: 'Wonderful trip.' } }, 201);
  assert.equal(review.status, 'draft');
  const before = (await ok('GET', `/packages/${pkg.slug}`)).review_count;
  await ok('PATCH', `/staff/reviews/${review.id}`, { token: staff, body: { status: 'published' } });
  assert.equal((await ok('GET', `/packages/${pkg.slug}`)).review_count, before + 1);

  // Profile update.
  const profile = await ok('PATCH', '/me', { token: traveler.token, body: { phone: '+977-9812345678', marketing_consent: true } });
  assert.equal(profile.customer.phone, '+977-9812345678');
  assert.equal(profile.customer.marketing_consent, true);

  // Audit trail attributes changes to the acting user and never returns password hashes.
  const audit = await ok('GET', `/staff/audit-events?entity_type=payments&entity_id=${payment.id}`, { token: tokens.administrator });
  assert.ok(audit.total >= 3);
  assert.ok(audit.data.every((e) => e.user_id && e.actor_role === 'finance'));
  const userAudit = await ok('GET', '/staff/audit-events?entity_type=users&limit=100', { token: tokens.administrator });
  assert.ok(!JSON.stringify(userAudit).includes('password_hash'));
});

test('suspended accounts lose access immediately', async () => {
  const created = await ok('POST', '/staff/users', {
    token: tokens.administrator,
    body: { full_name: 'Temp Staff', email: `temp-${run}@test.example`, role: 'manager', password: PASSWORD },
  }, 201);
  const login = await ok('POST', '/auth/login', { body: { email: `temp-${run}@test.example`, password: PASSWORD } });
  await ok('GET', '/staff/enquiries', { token: login.token });
  await ok('PATCH', `/staff/users/${created.id}`, { token: tokens.administrator, body: { status: 'suspended' } });
  assert.equal((await api('GET', '/staff/enquiries', { token: login.token })).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: { email: `temp-${run}@test.example`, password: PASSWORD } })).status, 401);
});

test('malformed input is rejected cleanly', async () => {
  const t = tokens.administrator;
  assert.equal((await api('GET', '/staff/enquiries/not-a-uuid', { token: t })).status, 400);
  assert.equal((await api('GET', `/staff/enquiries/${randomUUID()}`, { token: t })).status, 404);
  assert.equal((await api('PATCH', `/staff/customers/${randomUUID()}`, { token: t, body: {} })).status, 400);
  assert.equal((await api('POST', '/staff/customers', { token: t, body: { full_name: 'No Contact' } })).status, 422);
  assert.equal((await api('POST', '/staff/hotels', { token: t, body: { supplier_id: randomUUID(), legal_name: 'x', display_name: 'x', area: 'x', location: 'x' } })).status, 409);
  const raw = await fetch(`${base}/enquiries`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad json' });
  assert.equal(raw.status, 400);
  assert.equal((await api('GET', '/no/such/route')).status, 404);
  assert.equal((await api('GET', "/packages?q=%25'%3B--")).status, 200);
});
