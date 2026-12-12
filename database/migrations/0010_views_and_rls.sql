-- =============================================================================
-- Migration: 0010_views_and_rls.sql
-- Description: Customer-safe views (strictly isolating supplier net costs and
--              markup from customer-visible proposal lines), staff margin views,
--              and Row-Level Security (RLS) policies compatible with both
--              standard PostgreSQL and Supabase Auth.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Context Helper Functions (Standard PostgreSQL + Supabase Compatible)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_current_user_id()
RETURNS UUID
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_uid TEXT;
    v_claims JSONB;
BEGIN
    v_uid := NULLIF(current_setting('app.current_user_id', TRUE), '');
    IF v_uid IS NOT NULL THEN
        RETURN v_uid::UUID;
    END IF;

    -- Fallback to Supabase JWT claims if running inside PostgREST/Supabase
    BEGIN
        v_claims := NULLIF(current_setting('request.jwt.claims', TRUE), '')::JSONB;
        IF v_claims IS NOT NULL AND v_claims ? 'sub' THEN
            RETURN (v_claims ->> 'sub')::UUID;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        RETURN NULL;
    END;

    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.app_current_user_role()
RETURNS public.user_role
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_role TEXT;
    v_uid UUID;
    v_db_role public.user_role;
BEGIN
    v_role := NULLIF(current_setting('app.current_user_role', TRUE), '');
    IF v_role IS NOT NULL THEN
        RETURN v_role::public.user_role;
    END IF;

    v_uid := public.app_current_user_id();
    IF v_uid IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT role INTO v_db_role
    FROM public.users
    WHERE id = v_uid AND status = 'active';

    RETURN v_db_role;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_internal_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    SELECT public.app_current_user_role() IN (
        'administrator', 'travel_consultant', 'reservation_officer', 'finance', 'manager'
    );
$$;

-- -----------------------------------------------------------------------------
-- 2. Customer-Safe & Operational Views
-- -----------------------------------------------------------------------------

-- Public package catalog with destination & verified review stats
CREATE OR REPLACE VIEW public.v_public_packages AS
SELECT
    p.id,
    p.slug,
    p.title,
    p.theme,
    p.difficulty,
    p.duration_days,
    p.duration_nights,
    p.base_price_paisa,
    p.currency,
    p.min_group_size,
    p.max_group_size,
    p.inclusions,
    p.exclusions,
    p.highlights,
    p.summary,
    p.cover_image_url,
    p.is_featured,
    d.id AS destination_id,
    d.slug AS destination_slug,
    d.name AS destination_name,
    d.region AS destination_region,
    d.best_season,
    COALESCE(ROUND(AVG(r.rating)::NUMERIC, 2), 0) AS avg_rating,
    COUNT(r.id) AS review_count
FROM public.packages p
JOIN public.destinations d ON d.id = p.destination_id
LEFT JOIN public.reviews r ON r.package_id = p.id AND r.status = 'published'
WHERE p.status = 'published' AND d.status = 'published'
GROUP BY p.id, d.id;

-- Customer-safe proposal lines: EXPLICITLY excludes net_cost_paisa, markup_paisa, supplier_id, rate_contract_id
CREATE OR REPLACE VIEW public.v_customer_proposal_lines AS
SELECT
    pl.id,
    pl.proposal_id,
    pl.proposal_day_id,
    pl.line_order,
    pl.service_type,
    pl.title,
    pl.description,
    pl.quantity,
    pl.unit_label,
    pl.sell_price_paisa,
    pl.tax_paisa
FROM public.proposal_lines pl
WHERE pl.is_customer_visible = TRUE;

-- Customer-safe proposal summary
CREATE OR REPLACE VIEW public.v_customer_proposals AS
SELECT
    pr.id,
    pr.proposal_code,
    pr.enquiry_id,
    te.reference_code AS enquiry_reference,
    pr.version,
    pr.title,
    pr.inclusions,
    pr.exclusions,
    pr.accepted_policy_snapshot,
    pr.currency,
    pr.subtotal_sell_paisa,
    pr.discount_paisa,
    pr.tax_total_paisa,
    pr.total_sell_paisa,
    pr.status,
    pr.issued_at,
    pr.expiry_at,
    pr.approved_at
FROM public.proposals pr
JOIN public.trip_enquiries te ON te.id = pr.enquiry_id;

-- Internal staff margin view (strictly for management/finance/consultants)
CREATE OR REPLACE VIEW public.v_staff_proposal_margins AS
SELECT
    pr.id AS proposal_id,
    pr.proposal_code,
    pr.enquiry_id,
    pr.version,
    pr.status,
    COALESCE(SUM(pl.net_cost_paisa), 0) AS total_net_cost_paisa,
    COALESCE(SUM(pl.markup_paisa), 0) AS total_markup_paisa,
    pr.subtotal_sell_paisa,
    pr.discount_paisa,
    pr.tax_total_paisa,
    pr.total_sell_paisa,
    (COALESCE(SUM(pl.sell_price_paisa), 0) - pr.discount_paisa - COALESCE(SUM(pl.net_cost_paisa), 0)) AS gross_profit_paisa
FROM public.proposals pr
LEFT JOIN public.proposal_lines pl ON pl.proposal_id = pr.id
GROUP BY pr.id;

-- -----------------------------------------------------------------------------
-- 3. Row-Level Security (RLS) Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- Customers: staff see all; travelers see only their own linked profile
DROP POLICY IF EXISTS customers_staff_all ON public.customers;
CREATE POLICY customers_staff_all ON public.customers
    FOR ALL
    USING (public.is_internal_staff())
    WITH CHECK (public.is_internal_staff());

DROP POLICY IF EXISTS customers_self_select ON public.customers;
CREATE POLICY customers_self_select ON public.customers
    FOR SELECT
    USING (user_id = public.app_current_user_id());

-- Trip Enquiries: staff manage all; travelers see enquiries belonging to their customer record
DROP POLICY IF EXISTS enquiries_staff_all ON public.trip_enquiries;
CREATE POLICY enquiries_staff_all ON public.trip_enquiries
    FOR ALL
    USING (public.is_internal_staff())
    WITH CHECK (public.is_internal_staff());

DROP POLICY IF EXISTS enquiries_traveler_select ON public.trip_enquiries;
CREATE POLICY enquiries_traveler_select ON public.trip_enquiries
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.customers c
            WHERE c.id = trip_enquiries.customer_id
              AND c.user_id = public.app_current_user_id()
        )
    );

-- Rate Contracts: STRICTLY internal staff only (never travelers or partners of other suppliers)
DROP POLICY IF EXISTS rate_contracts_staff_only ON public.rate_contracts;
CREATE POLICY rate_contracts_staff_only ON public.rate_contracts
    FOR ALL
    USING (public.is_internal_staff())
    WITH CHECK (public.app_current_user_role() IN ('administrator', 'manager'));

-- Proposal Lines (contains internal net_cost_paisa & markup_paisa): internal staff only
DROP POLICY IF EXISTS proposal_lines_staff_only ON public.proposal_lines;
CREATE POLICY proposal_lines_staff_only ON public.proposal_lines
    FOR ALL
    USING (public.is_internal_staff())
    WITH CHECK (public.app_current_user_role() IN ('administrator', 'manager', 'travel_consultant'));

-- Bookings: staff see all; travelers see their own bookings
DROP POLICY IF EXISTS bookings_staff_all ON public.bookings;
CREATE POLICY bookings_staff_all ON public.bookings
    FOR ALL
    USING (public.is_internal_staff())
    WITH CHECK (public.is_internal_staff());

DROP POLICY IF EXISTS bookings_traveler_select ON public.bookings;
CREATE POLICY bookings_traveler_select ON public.bookings
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.customers c
            WHERE c.id = bookings.customer_id
              AND c.user_id = public.app_current_user_id()
        )
    );

-- Payments: staff read; finance/admin/manager write; travelers read own payments
DROP POLICY IF EXISTS payments_staff_select ON public.payments;
CREATE POLICY payments_staff_select ON public.payments
    FOR SELECT
    USING (public.is_internal_staff());

DROP POLICY IF EXISTS payments_finance_write ON public.payments;
CREATE POLICY payments_finance_write ON public.payments
    FOR ALL
    USING (public.app_current_user_role() IN ('administrator', 'finance', 'manager'))
    WITH CHECK (public.app_current_user_role() IN ('administrator', 'finance', 'manager'));

DROP POLICY IF EXISTS payments_traveler_select ON public.payments;
CREATE POLICY payments_traveler_select ON public.payments
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.customers c
            WHERE c.id = payments.customer_id
              AND c.user_id = public.app_current_user_id()
        )
    );

-- Audit Events: read-only for administrators & managers
DROP POLICY IF EXISTS audit_events_admin_select ON public.audit_events;
CREATE POLICY audit_events_admin_select ON public.audit_events
    FOR SELECT
    USING (public.app_current_user_role() IN ('administrator', 'manager', 'finance'));

COMMIT;
