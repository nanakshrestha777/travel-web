-- =============================================================================
-- Migration: 0011_fix_reference_code_trigger.sql
-- Description: Fixes public.assign_reference_code(). The original combined the
--              table-name test and the NEW.<column> test in one expression, so
--              PL/pgSQL resolved NEW.reference_code for every table and raised
--              'record "new" has no field "reference_code"' on any INSERT into
--              suppliers, proposals, or bookings. The column is now only
--              referenced inside the branch for its own table.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.assign_reference_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    yr TEXT := to_char(CURRENT_DATE, 'YYYY');
BEGIN
    IF TG_TABLE_NAME = 'trip_enquiries' THEN
        IF NEW.reference_code IS NULL OR trim(NEW.reference_code) = '' THEN
            NEW.reference_code := 'ENQ-' || yr || '-' || lpad(nextval('public.trip_enquiry_ref_seq')::TEXT, 5, '0');
        END IF;
    ELSIF TG_TABLE_NAME = 'suppliers' THEN
        IF NEW.supplier_code IS NULL OR trim(NEW.supplier_code) = '' THEN
            NEW.supplier_code := 'SUP-' || lpad(nextval('public.supplier_code_seq')::TEXT, 5, '0');
        END IF;
    ELSIF TG_TABLE_NAME = 'proposals' THEN
        IF NEW.proposal_code IS NULL OR trim(NEW.proposal_code) = '' THEN
            NEW.proposal_code := 'PRP-' || yr || '-' || lpad(nextval('public.proposal_code_seq')::TEXT, 5, '0');
        END IF;
    ELSIF TG_TABLE_NAME = 'bookings' THEN
        IF NEW.booking_reference IS NULL OR trim(NEW.booking_reference) = '' THEN
            NEW.booking_reference := 'BKG-' || yr || '-' || lpad(nextval('public.booking_ref_seq')::TEXT, 5, '0');
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

COMMIT;
