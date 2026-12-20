-- =============================================================================
-- Migration: 0005_availability_and_proposals.sql
-- Description: Supplier availability checks, versioned customer proposals,
--              day-by-day itineraries, itemised proposal lines (separating
--              internal net_cost/markup from customer sell_price), and revision history.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Availability Requests (Staff <-> Supplier Room/Service Checks)
-- -----------------------------------------------------------------------------
CREATE TABLE public.availability_requests (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enquiry_id              UUID NOT NULL REFERENCES public.trip_enquiries(id) ON DELETE CASCADE,
    supplier_id             UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    hotel_id                UUID REFERENCES public.hotels(id) ON DELETE RESTRICT,
    room_type_id            UUID REFERENCES public.room_types(id) ON DELETE RESTRICT,
    check_in_date           DATE NOT NULL,
    check_out_date          DATE NOT NULL,
    room_count              SMALLINT NOT NULL DEFAULT 1 CHECK (room_count >= 1 AND room_count <= 100),
    occupancy               SMALLINT NOT NULL DEFAULT 2 CHECK (occupancy >= 1 AND occupancy <= 200),
    status                  public.availability_status NOT NULL DEFAULT 'PENDING',
    quoted_net_rate_paisa   BIGINT CHECK (quoted_net_rate_paisa IS NULL OR quoted_net_rate_paisa >= 0),
    currency                CHAR(3) NOT NULL DEFAULT 'NPR',
    response                TEXT,
    hold_reference          TEXT,
    expires_at              TIMESTAMPTZ,
    requested_by            UUID REFERENCES public.users(id) ON DELETE SET NULL,
    responded_by            UUID REFERENCES public.users(id) ON DELETE SET NULL,
    responded_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_availability_dates CHECK (check_out_date >= check_in_date)
);

COMMENT ON TABLE public.availability_requests IS 'Tracks supplier availability checks and hold expiries before quoting.';

-- -----------------------------------------------------------------------------
-- 2. Proposals (Immutable Versioned Quotations with Token-Protected Links)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.proposal_code_seq START 1001;

CREATE TABLE public.proposals (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_code               TEXT NOT NULL UNIQUE,
    enquiry_id                  UUID NOT NULL REFERENCES public.trip_enquiries(id) ON DELETE CASCADE,
    package_id                  UUID REFERENCES public.packages(id) ON DELETE SET NULL,
    version                     SMALLINT NOT NULL CHECK (version >= 1),
    access_token_hash           TEXT UNIQUE,  -- SHA-256 hex digest of customer magic-link token
    title                       TEXT NOT NULL,
    inclusions                  TEXT[] NOT NULL DEFAULT '{}',
    exclusions                  TEXT[] NOT NULL DEFAULT '{}',
    accepted_policy_snapshot    JSONB NOT NULL DEFAULT '{}'::jsonb,
    currency                    CHAR(3) NOT NULL DEFAULT 'NPR',
    subtotal_sell_paisa         BIGINT NOT NULL DEFAULT 0 CHECK (subtotal_sell_paisa >= 0),
    discount_paisa              BIGINT NOT NULL DEFAULT 0 CHECK (discount_paisa >= 0),
    tax_total_paisa             BIGINT NOT NULL DEFAULT 0 CHECK (tax_total_paisa >= 0),
    total_sell_paisa            BIGINT NOT NULL DEFAULT 0 CHECK (total_sell_paisa >= 0),
    status                      public.proposal_status NOT NULL DEFAULT 'DRAFT',
    issued_at                   TIMESTAMPTZ,
    expiry_at                   TIMESTAMPTZ,
    approved_at                 TIMESTAMPTZ,
    approved_by_name            TEXT,
    approval_evidence           JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by                  UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_enquiry_proposal_version UNIQUE (enquiry_id, version),
    CONSTRAINT chk_proposal_expiry_after_issue CHECK (
        expiry_at IS NULL OR issued_at IS NULL OR expiry_at > issued_at
    ),
    CONSTRAINT chk_proposal_discount_bound CHECK (discount_paisa <= subtotal_sell_paisa)
);

COMMENT ON TABLE public.proposals IS 'Versioned customer trip quotations; each revision creates a new version snapshot.';
COMMENT ON COLUMN public.proposals.access_token_hash IS 'SHA-256 hash of the token-protected proposal link shared with the customer.';

-- -----------------------------------------------------------------------------
-- 3. Proposal Days (Editable Day-by-Day Itinerary Builder)
-- -----------------------------------------------------------------------------
CREATE TABLE public.proposal_days (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id         UUID NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
    day_number          SMALLINT NOT NULL CHECK (day_number >= 1),
    trip_date           DATE,
    destination_id      UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
    title               TEXT NOT NULL,
    description         TEXT NOT NULL,
    meals_included      TEXT[] NOT NULL DEFAULT '{}',
    overnight_location  TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_proposal_day_number UNIQUE (proposal_id, day_number)
);

-- -----------------------------------------------------------------------------
-- 4. Proposal Lines (Itemised Cost Engine: Internal Cost vs Customer Sell Price)
-- -----------------------------------------------------------------------------
CREATE TABLE public.proposal_lines (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id             UUID NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
    proposal_day_id         UUID REFERENCES public.proposal_days(id) ON DELETE SET NULL,
    line_order              SMALLINT NOT NULL DEFAULT 1 CHECK (line_order >= 1),
    service_type            public.service_type NOT NULL,
    supplier_id             UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    room_type_id            UUID REFERENCES public.room_types(id) ON DELETE RESTRICT,
    rate_contract_id        UUID REFERENCES public.rate_contracts(id) ON DELETE SET NULL,
    title                   TEXT NOT NULL,
    description             TEXT,
    quantity                NUMERIC(10, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_label              TEXT NOT NULL DEFAULT 'unit',
    -- INTERNAL COLUMNS (Never expose via customer views or public APIs)
    net_cost_paisa          BIGINT NOT NULL CHECK (net_cost_paisa >= 0),
    markup_paisa            BIGINT NOT NULL DEFAULT 0 CHECK (markup_paisa >= 0),
    -- CUSTOMER-VISIBLE PRICING COLUMNS
    sell_price_paisa        BIGINT NOT NULL CHECK (sell_price_paisa >= 0),
    tax_paisa               BIGINT NOT NULL DEFAULT 0 CHECK (tax_paisa >= 0),
    is_customer_visible     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN public.proposal_lines.net_cost_paisa IS 'INTERNAL ONLY: Total supplier net cost for this line in paisa.';
COMMENT ON COLUMN public.proposal_lines.markup_paisa IS 'INTERNAL ONLY: Agency margin/markup in paisa.';
COMMENT ON COLUMN public.proposal_lines.sell_price_paisa IS 'Customer-facing selling price (before tax) in paisa.';

-- -----------------------------------------------------------------------------
-- 5. Proposal Revisions (Customer Change Requests & Revision History)
-- -----------------------------------------------------------------------------
CREATE TABLE public.proposal_revisions (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id                 UUID NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
    requested_by_customer       BOOLEAN NOT NULL DEFAULT TRUE,
    requested_by_user_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,
    change_summary              TEXT NOT NULL,
    requested_changes           JSONB NOT NULL DEFAULT '{}'::jsonb,
    resolution_notes            TEXT,
    resolved_in_proposal_id     UUID REFERENCES public.proposals(id) ON DELETE SET NULL,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
