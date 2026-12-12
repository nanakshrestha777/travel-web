-- =============================================================================
-- Migration: 0006_bookings_reservations_payments.sql
-- Description: Promotional coupons, confirmed customer bookings, supplier
--              reservations/holds, and idempotent payment transactions.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Coupons (Phase 2 Discounts & Promo Codes)
-- -----------------------------------------------------------------------------
CREATE TABLE public.coupons (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                CITEXT NOT NULL UNIQUE,
    description         TEXT,
    discount_type       public.discount_type NOT NULL,
    discount_value      BIGINT NOT NULL CHECK (discount_value > 0),
    max_discount_paisa  BIGINT CHECK (max_discount_paisa IS NULL OR max_discount_paisa >= 0),
    min_booking_paisa   BIGINT NOT NULL DEFAULT 0 CHECK (min_booking_paisa >= 0),
    valid_from          TIMESTAMPTZ NOT NULL,
    valid_to            TIMESTAMPTZ NOT NULL,
    usage_limit         INTEGER CHECK (usage_limit IS NULL OR usage_limit >= 1),
    times_used          INTEGER NOT NULL DEFAULT 0 CHECK (times_used >= 0),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_coupon_validity CHECK (valid_to > valid_from),
    CONSTRAINT chk_coupon_percent_bound CHECK (
        discount_type <> 'percentage' OR (discount_value BETWEEN 1 AND 100)
    ),
    CONSTRAINT chk_coupon_usage_bound CHECK (
        usage_limit IS NULL OR times_used <= usage_limit
    )
);

-- -----------------------------------------------------------------------------
-- 2. Bookings (Customer-Facing Confirmed Trip Record)
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.booking_ref_seq START 1001;

CREATE TABLE public.bookings (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_reference       TEXT NOT NULL UNIQUE,
    enquiry_id              UUID NOT NULL REFERENCES public.trip_enquiries(id) ON DELETE RESTRICT,
    customer_id             UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    accepted_proposal_id    UUID NOT NULL UNIQUE REFERENCES public.proposals(id) ON DELETE RESTRICT,
    coupon_id               UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
    travel_start_date       DATE NOT NULL,
    travel_end_date         DATE NOT NULL,
    currency                CHAR(3) NOT NULL DEFAULT 'NPR',
    total_amount_paisa      BIGINT NOT NULL CHECK (total_amount_paisa >= 0),
    discount_amount_paisa   BIGINT NOT NULL DEFAULT 0 CHECK (discount_amount_paisa >= 0),
    deposit_required_paisa  BIGINT NOT NULL DEFAULT 0 CHECK (deposit_required_paisa >= 0),
    paid_amount_paisa       BIGINT NOT NULL DEFAULT 0 CHECK (paid_amount_paisa >= 0),
    refunded_amount_paisa   BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount_paisa >= 0),
    status                  public.booking_status NOT NULL DEFAULT 'AWAITING_DEPOSIT',
    policy_snapshot         JSONB NOT NULL DEFAULT '{}'::jsonb,
    coordinator_user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
    confirmed_at            TIMESTAMPTZ,
    cancelled_at            TIMESTAMPTZ,
    cancellation_reason     TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_booking_dates CHECK (travel_end_date >= travel_start_date),
    CONSTRAINT chk_booking_deposit_bound CHECK (deposit_required_paisa <= total_amount_paisa),
    CONSTRAINT chk_booking_refund_bound CHECK (refunded_amount_paisa <= paid_amount_paisa)
);

COMMENT ON TABLE public.bookings IS 'Confirmed customer trip bookings reproduced from an accepted proposal snapshot.';

-- -----------------------------------------------------------------------------
-- 3. Reservations (Supplier Holds & Confirmation Codes)
-- -----------------------------------------------------------------------------
CREATE TABLE public.reservations (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enquiry_id              UUID NOT NULL REFERENCES public.trip_enquiries(id) ON DELETE RESTRICT,
    booking_id              UUID REFERENCES public.bookings(id) ON DELETE RESTRICT,
    supplier_id             UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
    room_type_id            UUID REFERENCES public.room_types(id) ON DELETE RESTRICT,
    availability_request_id UUID REFERENCES public.availability_requests(id) ON DELETE SET NULL,
    service_type            public.service_type NOT NULL,
    supplier_confirmation   TEXT,
    hold_reference          TEXT,
    hold_expires_at         TIMESTAMPTZ,
    start_date              DATE NOT NULL,
    end_date                DATE NOT NULL,
    quantity                SMALLINT NOT NULL DEFAULT 1 CHECK (quantity >= 1),
    agreed_net_total_paisa  BIGINT NOT NULL CHECK (agreed_net_total_paisa >= 0),
    currency                CHAR(3) NOT NULL DEFAULT 'NPR',
    financial_terms         TEXT,
    status                  public.reservation_status NOT NULL DEFAULT 'PENDING',
    confirmed_at            TIMESTAMPTZ,
    confirmed_by            UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_reservation_dates CHECK (end_date >= start_date),
    CONSTRAINT chk_confirmed_has_reference CHECK (
        status <> 'SUPPLIER_CONFIRMED'
        OR (supplier_confirmation IS NOT NULL AND trim(supplier_confirmation) <> '')
    )
);

COMMENT ON TABLE public.reservations IS 'Individual supplier holds and confirmed reservation references per enquiry/booking.';

-- -----------------------------------------------------------------------------
-- 4. Payments (Idempotent Server-Verified Gateway Transactions)
-- -----------------------------------------------------------------------------
CREATE TABLE public.payments (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id              UUID NOT NULL REFERENCES public.bookings(id) ON DELETE RESTRICT,
    customer_id             UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    amount_paisa            BIGINT NOT NULL CHECK (amount_paisa > 0),
    currency                CHAR(3) NOT NULL DEFAULT 'NPR',
    gateway                 public.payment_gateway NOT NULL,
    idempotency_key         TEXT NOT NULL UNIQUE,
    gateway_reference       TEXT,
    status                  public.payment_status NOT NULL DEFAULT 'PENDING',
    verified_status         BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at             TIMESTAMPTZ,
    verified_by             UUID REFERENCES public.users(id) ON DELETE SET NULL,
    gateway_payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
    refunded_amount_paisa   BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount_paisa >= 0),
    refund_reference        TEXT,
    refunded_at             TIMESTAMPTZ,
    notes                   TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_payment_refund_bound CHECK (refunded_amount_paisa <= amount_paisa),
    CONSTRAINT chk_verified_not_pending CHECK (NOT (verified_status = TRUE AND status = 'PENDING'))
);

COMMENT ON TABLE public.payments IS 'Customer payments reconciled server-to-server against eSewa, Khalti, or international gateways.';

COMMIT;
