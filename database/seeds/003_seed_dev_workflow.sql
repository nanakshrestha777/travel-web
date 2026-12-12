-- =============================================================================
-- Seed: 003_seed_dev_workflow.sql
-- Description: Sample staff roles, customer enquiry, availability check, and
--              versioned proposal demonstrating end-to-end CRM & quoting.
-- =============================================================================

BEGIN;

-- 1. Staff Users (One per role from PDF 1 Section 3)
INSERT INTO public.users (id, full_name, email, phone, role, mfa_enabled, mfa_method, status)
VALUES
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', 'Aarav Shrestha', 'admin@travelweb.example.np', '+977-9801000001', 'administrator', TRUE, 'totp', 'active'),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', 'Prerana Karki', 'consultant@travelweb.example.np', '+977-9801000002', 'travel_consultant', TRUE, 'totp', 'active'),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', 'Rohan Maharjan', 'reservations@travelweb.example.np', '+977-9801000003', 'reservation_officer', TRUE, 'totp', 'active'),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04', 'Sita Poudel', 'finance@travelweb.example.np', '+977-9801000004', 'finance', TRUE, 'totp', 'active'),
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05', 'Dipendra Basnet', 'manager@travelweb.example.np', '+977-9801000005', 'manager', TRUE, 'totp', 'active')
ON CONFLICT (email) DO NOTHING;

-- 2. Sample Customer (No mandatory account needed)
INSERT INTO public.customers (
    id, full_name, phone, email, preferred_contact, country_code, marketing_consent, consent_at
) VALUES (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
    'Kiran Tamang',
    '+977-9841000999',
    'kiran.tamang@example.com',
    'whatsapp',
    'NP',
    TRUE,
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- 3. Sample Trip Enquiry
INSERT INTO public.trip_enquiries (
    id, reference_code, customer_id, origin, destinations,
    start_date, end_date, adult_count, child_count,
    budget_min_paisa, budget_max_paisa, accommodation_pref, vehicle_pref,
    activities_pref, status, assigned_to, assigned_at
) VALUES (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'ENQ-2026-00001',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
    'Kathmandu',
    ARRAY['Pokhara'],
    '2026-12-20', '2026-12-22',
    2, 0,
    3000000, 4500000,
    '3-star Lakeside hotel with mountain/lake view',
    'Private SUV',
    ARRAY['Boating', 'Sarangkot Sunrise'],
    'QUOTE_SENT',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
    NOW()
)
ON CONFLICT (reference_code) DO NOTHING;

-- 4. Sample Availability Check
INSERT INTO public.availability_requests (
    id, enquiry_id, supplier_id, hotel_id, room_type_id,
    check_in_date, check_out_date, room_count, occupancy,
    status, quoted_net_rate_paisa, response, expires_at,
    requested_by, responded_by, responded_at
) VALUES (
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    '33333333-3333-4333-8333-333333333301',
    '44444444-4444-4444-8444-444444444401',
    '55555555-5555-4555-8555-555555555501',
    '2026-12-20', '2026-12-22',
    1, 2,
    'AVAILABLE',
    550000,
    '1 Deluxe Lake View room available at contracted rate.',
    NOW() + INTERVAL '48 hours',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- 5. Sample Proposal Version 1 + Day-by-Day Plan + Line Items
INSERT INTO public.proposals (
    id, proposal_code, enquiry_id, package_id, version, access_token_hash,
    title, inclusions, exclusions, status, issued_at, expiry_at, created_by
) VALUES (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'PRP-2026-00001',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    '22222222-2222-4222-8222-222222222201',
    1,
    encode(digest('dev-sample-proposal-token-do-not-use-in-prod', 'sha256'), 'hex'),
    'Custom Pokhara 3D/2N Lakeside Escape for Kiran Tamang',
    ARRAY['2 nights Deluxe Lake View (CP)', 'Private Kathmandu-Pokhara-Kathmandu SUV'],
    ARRAY['Meals not listed', 'Personal travel insurance'],
    'QUOTE_SENT',
    NOW(),
    NOW() + INTERVAL '72 hours',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02'
)
ON CONFLICT (proposal_code) DO NOTHING;

INSERT INTO public.proposal_days (
    id, proposal_id, day_number, trip_date, destination_id, title, description, meals_included, overnight_location
) VALUES (
    'f1111111-1111-4111-8111-111111111101',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    1,
    '2026-12-20',
    '11111111-1111-4111-8111-111111111101',
    'Kathmandu to Pokhara Scenic Drive',
    'Private SUV pickup from Kathmandu at 07:30 AM and check-in at Hotel Phewa Heritage.',
    ARRAY['Welcome Drink'],
    'Hotel Phewa Heritage, Pokhara'
)
ON CONFLICT (proposal_id, day_number) DO NOTHING;

INSERT INTO public.proposal_lines (
    id, proposal_id, proposal_day_id, line_order, service_type,
    supplier_id, room_type_id, rate_contract_id, title, description,
    quantity, unit_label, net_cost_paisa, markup_paisa, sell_price_paisa, tax_paisa
) VALUES
    (
        'f2222222-2222-4222-8222-222222222201',
        'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        'f1111111-1111-4111-8111-111111111101',
        1,
        'accommodation',
        '33333333-3333-4333-8333-333333333301',
        '55555555-5555-4555-8555-555555555501',
        '88888888-8888-4888-8888-888888888801',
        'Hotel Phewa Heritage - Deluxe Lake View (2 Nights)',
        'Bed & Breakfast for 2 adults',
        2, 'nights',
        1100000, -- NPR 11,000 net
        200000,  -- NPR 2,000 markup
        1300000, -- NPR 13,000 sell
        169000   -- 13% VAT
    ),
    (
        'f2222222-2222-4222-8222-222222222202',
        'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        'f1111111-1111-4111-8111-111111111101',
        2,
        'transport',
        '33333333-3333-4333-8333-333333333302',
        NULL,
        '88888888-8888-4888-8888-888888888802',
        'Private SUV (Kathmandu <-> Pokhara)',
        'Round-trip AC Mahindra Scorpio with driver',
        2, 'trips',
        2400000, -- NPR 24,000 net
        350000,  -- NPR 3,500 markup
        2750000, -- NPR 27,500 sell
        0
    )
ON CONFLICT (id) DO NOTHING;

COMMIT;
