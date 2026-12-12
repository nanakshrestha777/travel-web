-- =============================================================================
-- Seed: 001_seed_destinations_and_packages.sql
-- Description: Initial Nepal domestic destinations (Pokhara, Chitwan, Lumbini,
--              Ilam, Mustang) and sample packages with day-by-day itineraries.
-- Safe to re-run (idempotent via ON CONFLICT).
-- =============================================================================

BEGIN;

INSERT INTO public.destinations (
    id, slug, name, region, country_code, best_season, safety_info, practical_info,
    latitude, longitude, summary, is_featured, status
) VALUES
    (
        '11111111-1111-4111-8111-111111111101',
        'pokhara',
        'Pokhara',
        'Gandaki Province',
        'NP',
        'September–November, March–May',
        'Verify weather conditions before paragliding or boating on Phewa Lake.',
        '{"altitude_m": 822, "flight_from_ktm_min": 25, "drive_from_ktm_hours": 7}'::jsonb,
        28.209600, 83.985600,
        'Lakeside city gateway to the Annapurna range with boating, viewpoints, and soft adventure.',
        TRUE,
        'published'
    ),
    (
        '11111111-1111-4111-8111-111111111102',
        'chitwan',
        'Chitwan',
        'Bagmati Province',
        'NP',
        'October–March',
        'Follow licensed naturalist guidance during jungle walks and jeep safaris.',
        '{"altitude_m": 415, "flight_from_ktm_min": 20, "drive_from_ktm_hours": 5}'::jsonb,
        27.529100, 84.354200,
        'Subtropical wildlife sanctuary famous for Chitwan National Park and Tharu cultural stays.',
        TRUE,
        'published'
    ),
    (
        '11111111-1111-4111-8111-111111111103',
        'lumbini',
        'Lumbini',
        'Lumbini Province',
        'NP',
        'October–March',
        'Carry sun protection and hydration when walking the Sacred Garden.',
        '{"altitude_m": 150, "flight_to_bhairahawa_min": 35}'::jsonb,
        27.469800, 83.275700,
        'UNESCO World Heritage birthplace of Lord Buddha with peaceful monastic zones.',
        TRUE,
        'published'
    ),
    (
        '11111111-1111-4111-8111-111111111104',
        'ilam',
        'Ilam',
        'Koshi Province',
        'NP',
        'March–May, September–December',
        'Pack warm layers for early morning sunrise views at Shree Antu.',
        '{"altitude_m": 1677, "nearest_airport": "Bhadrapur (BDP)"}'::jsonb,
        26.909400, 87.928200,
        'Rolling emerald tea gardens, misty ridges, and authentic eastern Nepali homestays.',
        FALSE,
        'published'
    ),
    (
        '11111111-1111-4111-8111-111111111105',
        'mustang',
        'Mustang',
        'Gandaki Province',
        'NP',
        'April–June, September–November',
        'Monitor altitude acclimatisation and road weather advisories along Kali Gandaki.',
        '{"altitude_m": 3840, "permit_required": "ACAP / Restricted Area Permit for Upper Mustang"}'::jsonb,
        28.998500, 83.847300,
        'Trans-Himalayan desert valleys, Muktinath shrine, and ancient walled Tibetan heritage.',
        TRUE,
        'published'
    )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.packages (
    id, destination_id, slug, title, theme, difficulty,
    duration_days, duration_nights, base_price_paisa, currency,
    min_group_size, max_group_size, inclusions, exclusions, highlights,
    summary, is_featured, status
) VALUES
    (
        '22222222-2222-4222-8222-222222222201',
        '11111111-1111-4111-8111-111111111101',
        'pokhara-lakeside-relax-3d2n',
        'Pokhara Lakeside & Sarangkot Escape (3D/2N)',
        'family',
        'easy',
        3, 2,
        1850000, -- NPR 18,500.00 in paisa
        'NPR',
        2, 12,
        ARRAY['2 nights boutique hotel in Lakeside (CP)', 'Private AC vehicle transfers', 'Sarangkot sunrise tour', '1-hour Phewa Lake boat ride'],
        ARRAY['Domestic flights (optional add-on)', 'Lunch and dinner', 'Paragliding & personal expenses'],
        ARRAY['Annapurna sunrise from Sarangkot', 'Phewa Lake & Tal Barahi', 'Davis Falls & Gupteshwor Cave'],
        'A relaxed 3-day customisable Pokhara getaway ideal for families and couples.',
        TRUE,
        'published'
    ),
    (
        '22222222-2222-4222-8222-222222222202',
        '11111111-1111-4111-8111-111111111102',
        'chitwan-wildlife-safari-3d2n',
        'Chitwan National Park Wildlife Safari (3D/2N)',
        'wildlife',
        'easy',
        3, 2,
        2150000, -- NPR 21,500.00 in paisa
        'NPR',
        2, 10,
        ARRAY['2 nights jungle resort (AP - All Meals)', 'Jeep safari & canoe ride', 'Licensed naturalist guide', 'National park entry permits'],
        ARRAY['Alcoholic beverages', 'Private highway transfer (available on request)'],
        ARRAY['One-horned rhino spotting', 'Rapti River canoe excursion', 'Tharu cultural evening'],
        'All-inclusive Sauraha jungle experience with licensed local naturalists.',
        TRUE,
        'published'
    )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.package_itineraries (
    package_id, day_number, title, description, meals_included, overnight_location
) VALUES
    (
        '22222222-2222-4222-8222-222222222201', 1,
        'Arrival in Pokhara & Evening Lakeside Walk',
        'Meet driver at Pokhara Airport or tourist bus park, transfer to Lakeside hotel, and enjoy an evening Phewa Lake boat ride.',
        ARRAY['Welcome Drink'], 'Pokhara Lakeside'
    ),
    (
        '22222222-2222-4222-8222-222222222201', 2,
        'Sarangkot Sunrise & Pokhara Valley Sightseeing',
        'Early morning drive to Sarangkot viewpoint, breakfast at hotel, followed by Davis Falls, World Peace Pagoda, and International Mountain Museum.',
        ARRAY['Breakfast'], 'Pokhara Lakeside'
    ),
    (
        '22222222-2222-4222-8222-222222222201', 3,
        'Leisure Morning & Departure',
        'Free morning for café hopping or optional paragliding before transfer for onward journey to Kathmandu.',
        ARRAY['Breakfast'], 'Departure'
    )
ON CONFLICT (package_id, day_number) DO NOTHING;

COMMIT;
