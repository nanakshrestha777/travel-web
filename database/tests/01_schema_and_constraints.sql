-- =============================================================================
-- Test Suite: 01_schema_and_constraints.sql
-- Description: Verifies data integrity rules & quality gates from PDF 1:
--              1) Reject negative prices
--              2) Reject invalid date ranges (end_date < start_date)
--              3) Reject excessive room occupancy
--              4) Reject SUPPLIER_CONFIRMED reservation without confirmation code
-- All tests run inside a rolled-back transaction so test state never persists.
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_customer_id UUID;
    v_supplier_id UUID;
    v_hotel_id UUID;
    v_enquiry_id UUID;
BEGIN
    -- Create isolated test fixtures
    INSERT INTO public.customers (full_name, phone, email)
    VALUES ('Test Traveler', '+977-9800000000', 'test.traveler@example.com')
    RETURNING id INTO v_customer_id;

    INSERT INTO public.suppliers (supplier_type, legal_name, display_name)
    VALUES ('hotel', 'Test Hotel Pvt Ltd', 'Test Hotel')
    RETURNING id INTO v_supplier_id;

    INSERT INTO public.hotels (supplier_id, legal_name, display_name, area, location)
    VALUES (v_supplier_id, 'Test Hotel Pvt Ltd', 'Test Hotel', 'Lakeside', 'Pokhara')
    RETURNING id INTO v_hotel_id;

    INSERT INTO public.trip_enquiries (
        customer_id, origin, destinations, start_date, end_date, adult_count
    ) VALUES (
        v_customer_id, 'Kathmandu', ARRAY['Pokhara'], '2026-12-25', '2026-12-28', 2
    ) RETURNING id INTO v_enquiry_id;

    -- Test 1: Reject negative net rate on rate_contracts
    BEGIN
        INSERT INTO public.rate_contracts (
            contract_code, supplier_id, net_rate_paisa, valid_from, valid_to, cancellation_policy
        ) VALUES (
            'RC-NEG-TEST', v_supplier_id, -100, '2026-01-01', '2026-12-31', 'Standard'
        );
        RAISE EXCEPTION 'FAIL: Negative rate_contracts.net_rate_paisa was allowed!';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: Negative net_rate_paisa rejected.';
    END;

    -- Test 2: Reject invalid enquiry date range
    BEGIN
        INSERT INTO public.trip_enquiries (
            customer_id, origin, destinations, start_date, end_date, adult_count
        ) VALUES (
            v_customer_id, 'Kathmandu', ARRAY['Pokhara'], '2026-12-28', '2026-12-25', 2
        );
        RAISE EXCEPTION 'FAIL: Invalid enquiry date range was allowed!';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: Invalid enquiry date range rejected.';
    END;

    -- Test 3: Reject room occupancy exceeding max_adults + max_children
    BEGIN
        INSERT INTO public.room_types (
            hotel_id, room_type, bed_config, max_occupancy, max_adults, max_children
        ) VALUES (
            v_hotel_id, 'Invalid Room', '1 Bed', 5, 2, 1
        );
        RAISE EXCEPTION 'FAIL: Excessive room max_occupancy was allowed!';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: Excessive room occupancy rejected.';
    END;

    -- Test 4: Reject SUPPLIER_CONFIRMED reservation without supplier_confirmation code
    BEGIN
        INSERT INTO public.reservations (
            enquiry_id, supplier_id, service_type, start_date, end_date,
            agreed_net_total_paisa, status, supplier_confirmation
        ) VALUES (
            v_enquiry_id, v_supplier_id, 'accommodation', '2026-12-25', '2026-12-28',
            100000, 'SUPPLIER_CONFIRMED', NULL
        );
        RAISE EXCEPTION 'FAIL: SUPPLIER_CONFIRMED without confirmation code was allowed!';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: SUPPLIER_CONFIRMED without confirmation code rejected.';
    END;
END $$;

ROLLBACK;
