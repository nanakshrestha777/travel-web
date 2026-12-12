-- =============================================================================
-- Migration: 0002_auth_and_crm.sql
-- Description: Staff/user accounts, customer profiles (optional auth for initial
--              enquiries), and trip_enquiries CRM pipeline.
-- Monetary Rule: All monetary amounts are stored as BIGINT in integer paisa
--                (100 paisa = 1 NPR).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Users (Staff, Partners, and Optional Traveler Accounts)
-- -----------------------------------------------------------------------------
CREATE TABLE public.users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_provider_id    UUID UNIQUE,  -- Optional link to auth.users(id) in Supabase / external IDP
    full_name           TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    email               CITEXT NOT NULL UNIQUE,
    phone               TEXT,
    password_hash       TEXT,         -- Null when using external OAuth/Supabase Auth
    role                public.user_role NOT NULL DEFAULT 'traveler',
    mfa_enabled         BOOLEAN NOT NULL DEFAULT FALSE,
    mfa_method          TEXT CHECK (mfa_method IS NULL OR mfa_method IN ('totp', 'sms', 'email')),
    status              public.user_status NOT NULL DEFAULT 'active',
    last_login_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.users IS 'Internal staff (admin, consultant, reservation officer, finance, manager), partners, and registered travelers.';
COMMENT ON COLUMN public.users.mfa_enabled IS 'Required for staff roles handling supplier rates, payments, and customer PII.';

-- -----------------------------------------------------------------------------
-- 2. Customers (No mandatory account required for initial trip enquiries)
-- -----------------------------------------------------------------------------
CREATE TABLE public.customers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
    full_name           TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    phone               TEXT,
    email               CITEXT,
    preferred_contact   public.contact_channel NOT NULL DEFAULT 'whatsapp',
    country_code        CHAR(2) NOT NULL DEFAULT 'NP',
    marketing_consent   BOOLEAN NOT NULL DEFAULT FALSE,
    consent_at          TIMESTAMPTZ,
    notes               TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_customer_contact_present CHECK (
        (phone IS NOT NULL AND trim(phone) <> '')
        OR (email IS NOT NULL AND trim(email::TEXT) <> '')
    )
);

COMMENT ON TABLE public.customers IS 'Customer contact records created from Plan My Trip enquiries or traveler sign-ups.';

-- -----------------------------------------------------------------------------
-- 3. Trip Enquiries (Core CRM Funnel)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.trip_enquiry_ref_seq START 1001;

CREATE TABLE public.trip_enquiries (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code      TEXT NOT NULL UNIQUE,
    customer_id         UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    origin              TEXT NOT NULL,
    destinations        TEXT[] NOT NULL CHECK (cardinality(destinations) >= 1),
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    adult_count         SMALLINT NOT NULL DEFAULT 1 CHECK (adult_count >= 1 AND adult_count <= 200),
    child_count         SMALLINT NOT NULL DEFAULT 0 CHECK (child_count >= 0 AND child_count <= 200),
    travellers_summary  JSONB NOT NULL DEFAULT '{}'::jsonb,
    budget_min_paisa    BIGINT CHECK (budget_min_paisa IS NULL OR budget_min_paisa >= 0),
    budget_max_paisa    BIGINT CHECK (budget_max_paisa IS NULL OR budget_max_paisa >= 0),
    currency            CHAR(3) NOT NULL DEFAULT 'NPR',
    accommodation_pref  TEXT,
    vehicle_pref        TEXT,
    activities_pref     TEXT[] NOT NULL DEFAULT '{}',
    special_needs       TEXT,
    source_channel      TEXT NOT NULL DEFAULT 'website_plan_my_trip',
    status              public.enquiry_status NOT NULL DEFAULT 'ENQUIRY_NEW',
    assigned_to         UUID REFERENCES public.users(id) ON DELETE SET NULL,
    assigned_at         TIMESTAMPTZ,
    first_response_at   TIMESTAMPTZ,
    lost_reason         TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_enquiry_dates CHECK (end_date >= start_date),
    CONSTRAINT chk_enquiry_budget_range CHECK (
        budget_min_paisa IS NULL
        OR budget_max_paisa IS NULL
        OR budget_max_paisa >= budget_min_paisa
    )
);

COMMENT ON TABLE public.trip_enquiries IS 'Customer trip requests entering the CRM queue through to booking completion.';
COMMENT ON COLUMN public.trip_enquiries.budget_max_paisa IS 'Budget ceiling in integer paisa (100 paisa = 1 NPR).';

COMMIT;
