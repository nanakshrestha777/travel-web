-- =============================================================================
-- Migration: 0009_functions_and_triggers.sql
-- Description: Automated timestamps, human-readable reference code generators,
--              proposal total engine, enquiry state machine guard, payment
--              reconciliation trigger, and immutable audit trail triggers.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Generic updated_at Trigger Function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl TEXT;
    tables_with_updated_at TEXT[] := ARRAY[
        'users', 'customers', 'trip_enquiries',
        'destinations', 'packages', 'package_itineraries', 'blog_posts',
        'suppliers', 'hotels', 'room_types', 'transport_services', 'activities',
        'rate_contracts', 'partner_availability_blocks',
        'availability_requests', 'proposals', 'proposal_days', 'proposal_lines',
        'coupons', 'bookings', 'reservations', 'payments', 'reviews'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables_with_updated_at LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
            tbl, tbl
        );
    END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 2. Human-Readable Reference Code Generators
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assign_reference_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    yr TEXT := to_char(CURRENT_DATE, 'YYYY');
BEGIN
    IF TG_TABLE_NAME = 'trip_enquiries' AND (NEW.reference_code IS NULL OR trim(NEW.reference_code) = '') THEN
        NEW.reference_code := 'ENQ-' || yr || '-' || lpad(nextval('public.trip_enquiry_ref_seq')::TEXT, 5, '0');
    ELSIF TG_TABLE_NAME = 'suppliers' AND (NEW.supplier_code IS NULL OR trim(NEW.supplier_code) = '') THEN
        NEW.supplier_code := 'SUP-' || lpad(nextval('public.supplier_code_seq')::TEXT, 5, '0');
    ELSIF TG_TABLE_NAME = 'proposals' AND (NEW.proposal_code IS NULL OR trim(NEW.proposal_code) = '') THEN
        NEW.proposal_code := 'PRP-' || yr || '-' || lpad(nextval('public.proposal_code_seq')::TEXT, 5, '0');
    ELSIF TG_TABLE_NAME = 'bookings' AND (NEW.booking_reference IS NULL OR trim(NEW.booking_reference) = '') THEN
        NEW.booking_reference := 'BKG-' || yr || '-' || lpad(nextval('public.booking_ref_seq')::TEXT, 5, '0');
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_trip_enquiries_ref ON public.trip_enquiries;
CREATE TRIGGER trg_trip_enquiries_ref
    BEFORE INSERT ON public.trip_enquiries
    FOR EACH ROW EXECUTE FUNCTION public.assign_reference_code();

DROP TRIGGER IF EXISTS trg_suppliers_ref ON public.suppliers;
CREATE TRIGGER trg_suppliers_ref
    BEFORE INSERT ON public.suppliers
    FOR EACH ROW EXECUTE FUNCTION public.assign_reference_code();

DROP TRIGGER IF EXISTS trg_proposals_ref ON public.proposals;
CREATE TRIGGER trg_proposals_ref
    BEFORE INSERT ON public.proposals
    FOR EACH ROW EXECUTE FUNCTION public.assign_reference_code();

DROP TRIGGER IF EXISTS trg_bookings_ref ON public.bookings;
CREATE TRIGGER trg_bookings_ref
    BEFORE INSERT ON public.bookings
    FOR EACH ROW EXECUTE FUNCTION public.assign_reference_code();

-- -----------------------------------------------------------------------------
-- 3. Proposal Totals Engine (Recomputes totals from proposal_lines)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recalculate_proposal_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    target_proposal_id UUID;
    v_subtotal BIGINT;
    v_tax BIGINT;
BEGIN
    target_proposal_id := COALESCE(NEW.proposal_id, OLD.proposal_id);

    SELECT
        COALESCE(SUM(sell_price_paisa), 0),
        COALESCE(SUM(tax_paisa), 0)
    INTO v_subtotal, v_tax
    FROM public.proposal_lines
    WHERE proposal_id = target_proposal_id;

    UPDATE public.proposals
    SET
        subtotal_sell_paisa = v_subtotal,
        tax_total_paisa = v_tax,
        total_sell_paisa = GREATEST(v_subtotal - discount_paisa, 0) + v_tax
    WHERE id = target_proposal_id;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_proposal_lines_recalc ON public.proposal_lines;
CREATE TRIGGER trg_proposal_lines_recalc
    AFTER INSERT OR UPDATE OR DELETE ON public.proposal_lines
    FOR EACH ROW EXECUTE FUNCTION public.recalculate_proposal_totals();

-- -----------------------------------------------------------------------------
-- 4. Enquiry State Machine Transition Guard (PDF 1 Section 7)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_enquiry_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    allowed BOOLEAN := FALSE;
BEGIN
    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;

    -- Terminal states cannot transition further except administrator override via explicit session flag
    IF OLD.status IN ('COMPLETED', 'CANCELLED', 'LOST') THEN
        RAISE EXCEPTION 'Cannot transition enquiry % out of terminal state %', OLD.id, OLD.status
            USING ERRCODE = 'check_violation';
    END IF;

    -- Any active state may move to CANCELLED or LOST
    IF NEW.status IN ('CANCELLED', 'LOST') THEN
        RETURN NEW;
    END IF;

    allowed := CASE OLD.status
        WHEN 'ENQUIRY_NEW' THEN NEW.status IN ('IN_REVIEW')
        WHEN 'IN_REVIEW' THEN NEW.status IN ('AVAILABILITY_PENDING', 'PROPOSAL_DRAFT')
        WHEN 'AVAILABILITY_PENDING' THEN NEW.status IN ('PROPOSAL_DRAFT', 'IN_REVIEW')
        WHEN 'PROPOSAL_DRAFT' THEN NEW.status IN ('QUOTE_SENT', 'AVAILABILITY_PENDING')
        WHEN 'QUOTE_SENT' THEN NEW.status IN ('CUSTOMER_APPROVED', 'CHANGES_REQUESTED', 'PROPOSAL_DRAFT')
        WHEN 'CHANGES_REQUESTED' THEN NEW.status IN ('AVAILABILITY_PENDING', 'PROPOSAL_DRAFT', 'QUOTE_SENT')
        WHEN 'CUSTOMER_APPROVED' THEN NEW.status IN ('HOLD_CONFIRMED', 'PAYMENT_PENDING', 'CHANGES_REQUESTED')
        WHEN 'HOLD_CONFIRMED' THEN NEW.status IN ('PAYMENT_PENDING', 'BOOKING_CONFIRMED')
        WHEN 'PAYMENT_PENDING' THEN NEW.status IN ('BOOKING_CONFIRMED')
        WHEN 'BOOKING_CONFIRMED' THEN NEW.status IN ('COMPLETED')
        ELSE FALSE
    END;

    IF NOT allowed THEN
        RAISE EXCEPTION 'Invalid enquiry status transition from % to %', OLD.status, NEW.status
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_trip_enquiries_state_guard ON public.trip_enquiries;
CREATE TRIGGER trg_trip_enquiries_state_guard
    BEFORE UPDATE OF status ON public.trip_enquiries
    FOR EACH ROW EXECUTE FUNCTION public.guard_enquiry_status_transition();

-- -----------------------------------------------------------------------------
-- 5. Booking Payment Reconciliation Trigger (Verified Payments Only)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_booking_payment_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    target_booking_id UUID;
    v_paid BIGINT;
    v_refunded BIGINT;
    v_total BIGINT;
    v_deposit BIGINT;
    v_current_status public.booking_status;
    v_next_status public.booking_status;
BEGIN
    target_booking_id := COALESCE(NEW.booking_id, OLD.booking_id);

    -- Only count payments that passed server-to-server verification
    SELECT
        COALESCE(SUM(amount_paisa), 0),
        COALESCE(SUM(refunded_amount_paisa), 0)
    INTO v_paid, v_refunded
    FROM public.payments
    WHERE booking_id = target_booking_id
      AND verified_status = TRUE
      AND status IN ('VERIFIED', 'PARTIALLY_REFUNDED', 'REFUNDED');

    SELECT total_amount_paisa, deposit_required_paisa, status
    INTO v_total, v_deposit, v_current_status
    FROM public.bookings
    WHERE id = target_booking_id;

    v_next_status := v_current_status;
    IF v_current_status NOT IN ('CANCELLED', 'COMPLETED', 'IN_PROGRESS') THEN
        IF v_paid > 0 AND v_refunded >= v_paid THEN
            v_next_status := 'REFUNDED';
        ELSIF (v_paid - v_refunded) >= v_total AND v_total > 0 THEN
            v_next_status := 'FULLY_PAID';
        ELSIF (v_paid - v_refunded) >= v_deposit AND (v_paid - v_refunded) > 0 THEN
            v_next_status := 'DEPOSIT_PAID';
        ELSE
            v_next_status := 'AWAITING_DEPOSIT';
        END IF;
    END IF;

    UPDATE public.bookings
    SET
        paid_amount_paisa = v_paid,
        refunded_amount_paisa = v_refunded,
        status = v_next_status
    WHERE id = target_booking_id;

    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_sync_booking ON public.payments;
CREATE TRIGGER trg_payments_sync_booking
    AFTER INSERT OR UPDATE OR DELETE ON public.payments
    FOR EACH ROW EXECUTE FUNCTION public.sync_booking_payment_totals();

-- -----------------------------------------------------------------------------
-- 6. Immutable Audit Log Protection & Automatic Row Auditing
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'audit_events is append-only; UPDATE and DELETE are forbidden.'
        USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON public.audit_events;
CREATE TRIGGER trg_audit_events_immutable
    BEFORE UPDATE OR DELETE ON public.audit_events
    FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

CREATE OR REPLACE FUNCTION public.record_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_role public.user_role;
    v_entity_id UUID;
    v_old JSONB := NULL;
    v_new JSONB := NULL;
    v_raw_uid TEXT;
    v_raw_role TEXT;
BEGIN
    v_raw_uid := NULLIF(current_setting('app.current_user_id', TRUE), '');
    v_raw_role := NULLIF(current_setting('app.current_user_role', TRUE), '');

    IF v_raw_uid IS NOT NULL THEN
        v_user_id := v_raw_uid::UUID;
    END IF;
    IF v_raw_role IS NOT NULL THEN
        v_role := v_raw_role::public.user_role;
    END IF;

    IF TG_OP = 'INSERT' THEN
        v_entity_id := NEW.id;
        v_new := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
        v_entity_id := NEW.id;
        v_old := to_jsonb(OLD);
        v_new := to_jsonb(NEW);
    ELSIF TG_OP = 'DELETE' THEN
        v_entity_id := OLD.id;
        v_old := to_jsonb(OLD);
    END IF;

    INSERT INTO public.audit_events (
        user_id, actor_role, entity_type, entity_id, action, old_values, new_values
    ) VALUES (
        v_user_id, v_role, TG_TABLE_NAME, v_entity_id, TG_OP, v_old, v_new
    );

    RETURN NULL;
END;
$$;

DO $$
DECLARE
    tbl TEXT;
    audited_tables TEXT[] := ARRAY[
        'users', 'rate_contracts', 'proposals', 'bookings', 'reservations', 'payments'
    ];
BEGIN
    FOREACH tbl IN ARRAY audited_tables LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_audit ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_audit AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.record_audit_event();',
            tbl, tbl
        );
    END LOOP;
END $$;

COMMIT;
