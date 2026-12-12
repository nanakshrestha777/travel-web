-- =============================================================================
-- Migration: 0004_suppliers_and_rates.sql
-- Description: Suppliers, hotels, room types, transport services, activities,
--              negotiated rate contracts (INTERNAL COST DATA), and partner
--              availability blocks.
-- Rule: NEVER use hotel names as foreign keys. Always reference UUID keys.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Suppliers Master Directory (Hotels, Homestays, Transport, Activities, Guides)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.supplier_code_seq START 101;

CREATE TABLE public.suppliers (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_code           TEXT NOT NULL UNIQUE,
    supplier_type           public.supplier_type NOT NULL,
    legal_name              TEXT NOT NULL,
    display_name            TEXT NOT NULL,
    owner_user_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
    destination_id          UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
    area                    TEXT,
    address                 TEXT,
    latitude                NUMERIC(9, 6) CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
    longitude               NUMERIC(9, 6) CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
    primary_contact_name    TEXT,
    primary_phone           TEXT,
    primary_email           CITEXT,
    contacts                JSONB NOT NULL DEFAULT '[]'::jsonb,
    agreement_status        public.agreement_status NOT NULL DEFAULT 'draft',
    pan_vat_number          TEXT,
    payout_details          JSONB NOT NULL DEFAULT '{}'::jsonb,  -- Internal settlement info only
    is_verified             BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at             TIMESTAMPTZ,
    verified_by             UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.suppliers IS 'Master supplier registry across accommodation, transport, activity, and guide partners.';

-- -----------------------------------------------------------------------------
-- 2. Hotels (1-to-1 extension of supplier for hotel-specific attributes)
-- -----------------------------------------------------------------------------
CREATE TABLE public.hotels (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id         UUID NOT NULL UNIQUE REFERENCES public.suppliers(id) ON DELETE CASCADE,
    legal_name          TEXT NOT NULL,
    display_name        TEXT NOT NULL,
    star_rating         NUMERIC(2, 1) CHECK (star_rating IS NULL OR (star_rating >= 1.0 AND star_rating <= 5.0)),
    area                TEXT NOT NULL,
    location            TEXT NOT NULL,
    contacts            JSONB NOT NULL DEFAULT '[]'::jsonb,
    amenities           TEXT[] NOT NULL DEFAULT '{}',
    check_in_time       TIME NOT NULL DEFAULT '14:00:00',
    check_out_time      TIME NOT NULL DEFAULT '12:00:00',
    agreement_status    public.agreement_status NOT NULL DEFAULT 'draft',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. Room Types
-- -----------------------------------------------------------------------------
CREATE TABLE public.room_types (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hotel_id            UUID NOT NULL REFERENCES public.hotels(id) ON DELETE CASCADE,
    room_type           TEXT NOT NULL,
    bed_config          TEXT NOT NULL,
    max_occupancy       SMALLINT NOT NULL CHECK (max_occupancy BETWEEN 1 AND 20),
    max_adults          SMALLINT NOT NULL CHECK (max_adults >= 1 AND max_adults <= 20),
    max_children        SMALLINT NOT NULL DEFAULT 0 CHECK (max_children >= 0 AND max_children <= 20),
    meal_plan           public.meal_plan_type NOT NULL DEFAULT 'CP',
    amenities           TEXT[] NOT NULL DEFAULT '{}',
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_room_occupancy_split CHECK (max_occupancy <= max_adults + max_children),
    CONSTRAINT uq_hotel_room_meal UNIQUE (hotel_id, room_type, meal_plan)
);

-- -----------------------------------------------------------------------------
-- 4. Transport Services
-- -----------------------------------------------------------------------------
CREATE TABLE public.transport_services (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id         UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    vehicle_type        TEXT NOT NULL,  -- e.g., Sedan, Scorpio 4WD, HiAce, Tourist Coach
    vehicle_model       TEXT,
    seat_capacity       SMALLINT NOT NULL CHECK (seat_capacity BETWEEN 1 AND 60),
    ac_available        BOOLEAN NOT NULL DEFAULT TRUE,
    route_coverage      TEXT[] NOT NULL DEFAULT '{}',
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. Activity Catalogue
-- -----------------------------------------------------------------------------
CREATE TABLE public.activities (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id         UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    destination_id      UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
    title               TEXT NOT NULL,
    category            TEXT NOT NULL,  -- e.g., Paragliding, Jungle Safari, Boating, Cultural Tour
    duration_hours      NUMERIC(4, 1) CHECK (duration_hours IS NULL OR duration_hours > 0),
    min_participants    SMALLINT NOT NULL DEFAULT 1 CHECK (min_participants >= 1),
    max_participants    SMALLINT,
    difficulty          public.difficulty_level NOT NULL DEFAULT 'easy',
    safety_requirements TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_activity_participants CHECK (
        max_participants IS NULL OR max_participants >= min_participants
    )
);

-- -----------------------------------------------------------------------------
-- 6. Rate Contracts (INTERNAL SUPPLIER NET RATES - Never expose to customers)
-- -----------------------------------------------------------------------------
CREATE TABLE public.rate_contracts (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_code           TEXT NOT NULL UNIQUE,
    supplier_id             UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    room_type_id            UUID REFERENCES public.room_types(id) ON DELETE RESTRICT,
    transport_service_id    UUID REFERENCES public.transport_services(id) ON DELETE RESTRICT,
    activity_id             UUID REFERENCES public.activities(id) ON DELETE RESTRICT,
    season_label            TEXT,
    net_rate_paisa          BIGINT NOT NULL CHECK (net_rate_paisa >= 0),
    tax_rate_bps            INTEGER NOT NULL DEFAULT 1300 CHECK (tax_rate_bps BETWEEN 0 AND 10000),
    service_charge_bps      INTEGER NOT NULL DEFAULT 0 CHECK (service_charge_bps BETWEEN 0 AND 10000),
    currency                CHAR(3) NOT NULL DEFAULT 'NPR',
    valid_from              DATE NOT NULL,
    valid_to                DATE NOT NULL,
    blackout_dates          DATERANGE[] NOT NULL DEFAULT '{}',
    cancellation_policy     TEXT NOT NULL,
    policies                JSONB NOT NULL DEFAULT '{}'::jsonb,
    contract_document_id    UUID,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_by              UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_contract_validity_dates CHECK (valid_to >= valid_from),
    CONSTRAINT chk_contract_single_target CHECK (
        (
            (room_type_id IS NOT NULL)::INT +
            (transport_service_id IS NOT NULL)::INT +
            (activity_id IS NOT NULL)::INT
        ) <= 1
    )
);

COMMENT ON TABLE public.rate_contracts IS 'Confidential negotiated net rates with suppliers. Strictly internal.';
COMMENT ON COLUMN public.rate_contracts.net_rate_paisa IS 'Negotiated supplier net cost in integer paisa.';
COMMENT ON COLUMN public.rate_contracts.tax_rate_bps IS 'Tax in basis points (1300 = 13.00% VAT).';

-- -----------------------------------------------------------------------------
-- 7. Partner Availability Blocks (Phase 2 Partner Portal Calendar)
-- -----------------------------------------------------------------------------
CREATE TABLE public.partner_availability_blocks (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id         UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
    room_type_id        UUID REFERENCES public.room_types(id) ON DELETE CASCADE,
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    available_units     INTEGER NOT NULL DEFAULT 0 CHECK (available_units >= 0),
    is_blocked          BOOLEAN NOT NULL DEFAULT FALSE,
    notes               TEXT,
    updated_by          UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_partner_block_dates CHECK (end_date >= start_date)
);

COMMIT;
