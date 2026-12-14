-- =============================================================================
-- Seed: 002_seed_suppliers_and_rates.sql
-- Description: Pilot Pokhara hotel, Kathmandu-Pokhara transport supplier,
--              activity supplier, room types, and negotiated rate contracts
--              (stored in integer paisa).
-- =============================================================================

BEGIN;

INSERT INTO public.suppliers (
    id, supplier_code, supplier_type, legal_name, display_name, destination_id,
    area, address, primary_contact_name, primary_phone, primary_email,
    agreement_status, is_verified
) VALUES
    (
        '33333333-3333-4333-8333-333333333301',
        'SUP-00101',
        'hotel',
        'Phewa Heritage Hospitality Pvt. Ltd.',
        'Hotel Phewa Heritage',
        '11111111-1111-4111-8111-111111111101',
        'Lakeside Street 6',
        'Lakeside, Pokhara-6, Kaski',
        'Suman Adhikari',
        '+977-61-460001',
        'reservations@phewaheritage.example.np',
        'active',
        TRUE
    ),
    (
        '33333333-3333-4333-8333-333333333302',
        'SUP-00102',
        'transport',
        'Annapurna Highway Tours & Transport Pvt. Ltd.',
        'Annapurna Private Fleet',
        '11111111-1111-4111-8111-111111111101',
        'Prithvi Chowk',
        'Pokhara-9, Kaski',
        'Bikram Gurung',
        '+977-9800000102',
        'dispatch@annapurnafleet.example.np',
        'active',
        TRUE
    ),
    (
        '33333333-3333-4333-8333-333333333303',
        'SUP-00103',
        'activity',
        'Sarangkot Sky Adventures Pvt. Ltd.',
        'Sarangkot Sky Paragliding',
        '11111111-1111-4111-8111-111111111101',
        'Sarangkot',
        'Sarangkot, Pokhara-18, Kaski',
        'Nabin Thapa',
        '+977-9800000103',
        'ops@sarangkotsky.example.np',
        'active',
        TRUE
    )
ON CONFLICT (supplier_code) DO NOTHING;

INSERT INTO public.hotels (
    id, supplier_id, legal_name, display_name, star_rating, area, location,
    amenities, agreement_status
) VALUES (
    '44444444-4444-4444-8444-444444444401',
    '33333333-3333-4333-8333-333333333301',
    'Phewa Heritage Hospitality Pvt. Ltd.',
    'Hotel Phewa Heritage',
    3.5,
    'Lakeside',
    'Lakeside Street 6, Pokhara',
    ARRAY['wifi', 'breakfast', 'lake_view', 'parking', 'airport_shuttle'],
    'active'
)
ON CONFLICT (supplier_id) DO NOTHING;

INSERT INTO public.room_types (
    id, hotel_id, room_type, bed_config, max_occupancy, max_adults, max_children, meal_plan
) VALUES
    (
        '55555555-5555-4555-8555-555555555501',
        '44444444-4444-4444-8444-444444444401',
        'Deluxe Lake View',
        '1 Queen Bed',
        3, 2, 1, 'CP'
    ),
    (
        '55555555-5555-4555-8555-555555555502',
        '44444444-4444-4444-8444-444444444401',
        'Family Suite',
        '1 King + 2 Twin Beds',
        4, 4, 2, 'MAP'
    )
ON CONFLICT (hotel_id, room_type, meal_plan) DO NOTHING;

INSERT INTO public.transport_services (
    id, supplier_id, vehicle_type, vehicle_model, seat_capacity, ac_available, route_coverage
) VALUES (
    '66666666-6666-4666-8666-666666666601',
    '33333333-3333-4333-8333-333333333302',
    'SUV 4WD',
    'Mahindra Scorpio',
    6,
    TRUE,
    ARRAY['Kathmandu-Pokhara', 'Pokhara-Sarangkot', 'Pokhara-Chitwan']
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.activities (
    id, supplier_id, destination_id, title, category, duration_hours,
    min_participants, max_participants, difficulty, safety_requirements
) VALUES (
    '77777777-7777-4777-8777-777777777701',
    '33333333-3333-4333-8333-333333333303',
    '11111111-1111-4111-8111-111111111101',
    'Tandem Paragliding Flight (30 min)',
    'Adventure',
    1.5,
    1, 6,
    'easy',
    'Weight between 30kg and 110kg; subject to CAAN and wind clearance.'
)
ON CONFLICT (id) DO NOTHING;

-- Negotiated internal supplier net rate contracts (in integer paisa)
INSERT INTO public.rate_contracts (
    id, contract_code, supplier_id, room_type_id, transport_service_id, activity_id,
    season_label, net_rate_paisa, tax_rate_bps, service_charge_bps, currency,
    valid_from, valid_to, cancellation_policy
) VALUES
    (
        '88888888-8888-4888-8888-888888888801',
        'RC-2026-PHEWA-DLX',
        '33333333-3333-4333-8333-333333333301',
        '55555555-5555-4555-8555-555555555501',
        NULL, NULL,
        'Peak Season 2026-2027',
        550000, -- NPR 5,500.00 net/night
        1300,   -- 13% VAT
        1000,   -- 10% service charge
        'NPR',
        '2026-09-01', '2027-05-31',
        'Free cancellation up to 72 hours prior to check-in.'
    ),
    (
        '88888888-8888-4888-8888-888888888802',
        'RC-2026-KTM-PKR-SUV',
        '33333333-3333-4333-8333-333333333302',
        NULL,
        '66666666-6666-4666-8666-666666666601',
        NULL,
        'Annual 2026-2027',
        1200000, -- NPR 12,000.00 net one-way KTM-PKR
        1300,
        0,
        'NPR',
        '2026-01-01', '2027-12-31',
        'Free cancellation up to 24 hours prior to pickup.'
    )
ON CONFLICT (contract_code) DO NOTHING;

-- Seeded suppliers use fixed codes SUP-00101..SUP-00103; move the sequence past them so
-- trigger-generated codes for new suppliers do not collide.
SELECT setval(
    'public.supplier_code_seq',
    GREATEST((SELECT last_value FROM public.supplier_code_seq), 103)
);

COMMIT;
