-- =============================================================================
-- Test Suite: 02_workflow_and_security.sql
-- Description: Verifies business logic & security controls:
--              1) Enquiry state machine blocks skipping workflow stages
--              2) Proposal totals automatically recompute from proposal_lines
--              3) Unverified payments do NOT mark booking as paid
--              4) v_customer_proposal_lines hides net_cost_paisa & markup_paisa
--              5) audit_events rejects UPDATE/DELETE
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_customer_id UUID;
    v_supplier_id UUID;
    v_enquiry_id UUID;
    v_proposal_id UUID;
    v_booking_id UUID;
    v_total BIGINT;
    v_paid BIGINT;
    v_col_count INT;
    v_audit_id BIGINT;
BEGIN
    INSERT INTO public.customers (full_name, phone, email)
    VALUES ('Workflow Tester', '+977-9800000001', 'workflow@example.com')
    RETURNING id INTO v_customer_id;

    INSERT INTO public.suppliers (supplier_type, legal_name, display_name)
    VALUES ('transport', 'Test Transport Pvt Ltd', 'Test Transport')
    RETURNING id INTO v_supplier_id;

    INSERT INTO public.trip_enquiries (
        customer_id, origin, destinations, start_date, end_date, adult_count
    ) VALUES (
        v_customer_id, 'Kathmandu', ARRAY['Chitwan'], '2026-12-25', '2026-12-27', 2
    ) RETURNING id INTO v_enquiry_id;

    -- Test 1: State machine blocks invalid transition ENQUIRY_NEW -> BOOKING_CONFIRMED
    BEGIN
        UPDATE public.trip_enquiries SET status = 'BOOKING_CONFIRMED' WHERE id = v_enquiry_id;
        RAISE EXCEPTION 'FAIL: Invalid transition ENQUIRY_NEW -> BOOKING_CONFIRMED was allowed!';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'PASS: Invalid enquiry state transition blocked.';
    END;

    -- Test 2: Proposal totals auto-recompute from proposal_lines
    INSERT INTO public.proposals (enquiry_id, version, title)
    VALUES (v_enquiry_id, 1, 'Test Proposal')
    RETURNING id INTO v_proposal_id;

    INSERT INTO public.proposal_lines (
        proposal_id, line_order, service_type, supplier_id, title,
        quantity, net_cost_paisa, markup_paisa, sell_price_paisa, tax_paisa
    ) VALUES (
        v_proposal_id, 1, 'transport', v_supplier_id, 'SUV Transfer',
        1, 1000000, 200000, 1200000, 156000
    );

    SELECT total_sell_paisa INTO v_total FROM public.proposals WHERE id = v_proposal_id;
    IF v_total <> 1356000 THEN
        RAISE EXCEPTION 'FAIL: Expected proposal total 1356000, got %', v_total;
    END IF;
    RAISE NOTICE 'PASS: Proposal totals auto-recomputed (%).', v_total;

    -- Test 3: Unverified payment does not credit booking; verified payment does
    UPDATE public.proposals SET status = 'CUSTOMER_APPROVED', approved_at = NOW() WHERE id = v_proposal_id;

    INSERT INTO public.bookings (
        enquiry_id, customer_id, accepted_proposal_id, travel_start_date, travel_end_date,
        total_amount_paisa, deposit_required_paisa
    ) VALUES (
        v_enquiry_id, v_customer_id, v_proposal_id, '2026-12-25', '2026-12-27',
        1356000, 500000
    ) RETURNING id INTO v_booking_id;

    INSERT INTO public.payments (
        booking_id, customer_id, amount_paisa, gateway, idempotency_key, status, verified_status
    ) VALUES (
        v_booking_id, v_customer_id, 500000, 'esewa', 'idem-test-001', 'PENDING', FALSE
    );

    SELECT paid_amount_paisa INTO v_paid FROM public.bookings WHERE id = v_booking_id;
    IF v_paid <> 0 THEN
        RAISE EXCEPTION 'FAIL: Unverified payment credited paid_amount_paisa (%)', v_paid;
    END IF;

    UPDATE public.payments
    SET status = 'VERIFIED', verified_status = TRUE, verified_at = NOW(), gateway_reference = 'ESEWA-REF-999'
    WHERE idempotency_key = 'idem-test-001';

    SELECT paid_amount_paisa INTO v_paid FROM public.bookings WHERE id = v_booking_id;
    IF v_paid <> 500000 THEN
        RAISE EXCEPTION 'FAIL: Verified payment did not credit paid_amount_paisa (got %)', v_paid;
    END IF;
    RAISE NOTICE 'PASS: Payment verification gating works properly.';

    -- Test 4: Customer proposal view does NOT expose net_cost_paisa or markup_paisa
    SELECT COUNT(*) INTO v_col_count
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'v_customer_proposal_lines'
      AND column_name IN ('net_cost_paisa', 'markup_paisa', 'supplier_id', 'rate_contract_id');

    IF v_col_count <> 0 THEN
        RAISE EXCEPTION 'FAIL: v_customer_proposal_lines exposes internal columns!';
    END IF;
    RAISE NOTICE 'PASS: Customer proposal view isolates internal supplier cost columns.';

    -- Test 5: audit_events blocks mutation
    SELECT id INTO v_audit_id FROM public.audit_events ORDER BY id DESC LIMIT 1;
    BEGIN
        UPDATE public.audit_events SET action = 'DELETE' WHERE id = v_audit_id;
        RAISE EXCEPTION 'FAIL: audit_events allowed UPDATE!';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASS: audit_events immutability enforced.';
    END;
END $$;

ROLLBACK;
