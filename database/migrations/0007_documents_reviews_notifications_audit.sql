-- =============================================================================
-- Migration: 0007_documents_reviews_notifications_audit.sql
-- Description: Document metadata (links to Supabase Storage / R2 / S3),
--              verified traveler reviews, saved trips, consent-checked
--              notifications, and append-only audit_events.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Documents (Metadata & Visibility Controls for Object Storage Files)
-- -----------------------------------------------------------------------------
CREATE TABLE public.documents (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type         TEXT NOT NULL CHECK (entity_type IN (
        'supplier', 'hotel', 'rate_contract', 'proposal', 'booking', 'reservation', 'payment', 'review'
    )),
    entity_id           UUID NOT NULL,
    document_type       public.document_type NOT NULL,
    file_name           TEXT NOT NULL,
    mime_type           TEXT,
    file_size_bytes     BIGINT CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
    storage_bucket      TEXT NOT NULL,
    storage_path        TEXT NOT NULL,
    file_link           TEXT NOT NULL,
    visibility          public.document_visibility NOT NULL DEFAULT 'staff',
    uploaded_by         UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Wire rate_contracts.contract_document_id to documents
ALTER TABLE public.rate_contracts
    DROP CONSTRAINT IF EXISTS fk_rate_contracts_document;

ALTER TABLE public.rate_contracts
    ADD CONSTRAINT fk_rate_contracts_document
    FOREIGN KEY (contract_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;

-- -----------------------------------------------------------------------------
-- 2. Traveler Reviews (Verified Post-Trip Reviews with Photos)
-- -----------------------------------------------------------------------------
CREATE TABLE public.reviews (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id          UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    package_id          UUID REFERENCES public.packages(id) ON DELETE SET NULL,
    customer_id         UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    rating              SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    title               TEXT,
    comment             TEXT NOT NULL,
    photo_urls          TEXT[] NOT NULL DEFAULT '{}',
    is_verified_booking BOOLEAN NOT NULL DEFAULT FALSE,
    status              public.content_status NOT NULL DEFAULT 'draft',
    published_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. Saved Trips (Traveler Bookmarks)
-- -----------------------------------------------------------------------------
CREATE TABLE public.saved_trips (
    user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    package_id          UUID NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, package_id)
);

-- -----------------------------------------------------------------------------
-- 4. Notifications (Email / SMS / WhatsApp / In-App Outbox)
-- -----------------------------------------------------------------------------
CREATE TABLE public.notifications (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id       UUID REFERENCES public.users(id) ON DELETE CASCADE,
    recipient_customer_id   UUID REFERENCES public.customers(id) ON DELETE CASCADE,
    channel                 public.notification_channel NOT NULL,
    template_key            TEXT NOT NULL,
    recipient_address       TEXT NOT NULL,
    payload                 JSONB NOT NULL DEFAULT '{}'::jsonb,
    consent_verified        BOOLEAN NOT NULL DEFAULT FALSE,
    status                  public.notification_status NOT NULL DEFAULT 'queued',
    provider_message_id     TEXT,
    error_message           TEXT,
    sent_at                 TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_notification_recipient CHECK (
        recipient_user_id IS NOT NULL OR recipient_customer_id IS NOT NULL
    )
);

-- -----------------------------------------------------------------------------
-- 5. Audit Events (Immutable Append-Only Compliance & Security Log)
-- -----------------------------------------------------------------------------
CREATE TABLE public.audit_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_uuid      UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    user_id         UUID REFERENCES public.users(id) ON DELETE SET NULL,
    actor_role      public.user_role,
    entity_type     TEXT NOT NULL,
    entity_id       UUID,
    action          TEXT NOT NULL CHECK (action IN (
        'INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'EXPORT', 'APPROVE', 'VERIFY_PAYMENT', 'STATE_CHANGE'
    )),
    old_values      JSONB,
    new_values      JSONB,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.audit_events IS 'Append-only audit trail for financial, rate contract, booking, and permission changes.';

COMMIT;
