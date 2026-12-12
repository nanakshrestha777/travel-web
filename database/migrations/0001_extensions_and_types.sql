-- =============================================================================
-- Migration: 0001_extensions_and_types.sql
-- Description: Enable required PostgreSQL extensions, migration tracking table,
--              and all domain ENUM types used across the Travel-Web platform.
-- Compatibility: PostgreSQL 15+ / Supabase PostgreSQL
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Extensions
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;    -- gen_random_uuid() & sha256 helpers
CREATE EXTENSION IF NOT EXISTS citext;      -- Case-insensitive email columns
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- Date-range & exclusion constraints

-- -----------------------------------------------------------------------------
-- 2. Migration Registry Table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.schema_migrations (
    version     TEXT PRIMARY KEY,
    checksum    TEXT,
    applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. Domain ENUM Types
-- -----------------------------------------------------------------------------

-- Staff, partner, and traveler roles (PDF 1 Section 3 + PDF 2 portals)
DO $$ BEGIN
    CREATE TYPE public.user_role AS ENUM (
        'administrator',
        'travel_consultant',
        'reservation_officer',
        'finance',
        'manager',
        'partner',
        'traveler'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.user_status AS ENUM (
        'active',
        'invited',
        'suspended',
        'deactivated'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.contact_channel AS ENUM (
        'email',
        'phone',
        'whatsapp',
        'viber'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Full customer enquiry lifecycle (PDF 1 Section 7)
DO $$ BEGIN
    CREATE TYPE public.enquiry_status AS ENUM (
        'ENQUIRY_NEW',
        'IN_REVIEW',
        'AVAILABILITY_PENDING',
        'PROPOSAL_DRAFT',
        'QUOTE_SENT',
        'CHANGES_REQUESTED',
        'CUSTOMER_APPROVED',
        'HOLD_CONFIRMED',
        'PAYMENT_PENDING',
        'BOOKING_CONFIRMED',
        'COMPLETED',
        'CANCELLED',
        'LOST'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.supplier_type AS ENUM (
        'hotel',
        'homestay',
        'transport',
        'activity',
        'guide'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.agreement_status AS ENUM (
        'draft',
        'pending_verification',
        'active',
        'suspended',
        'expired',
        'terminated'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Standard hospitality meal plans
DO $$ BEGIN
    CREATE TYPE public.meal_plan_type AS ENUM (
        'EP',   -- Room Only
        'CP',   -- Bed & Breakfast
        'MAP',  -- Half Board (Breakfast + Lunch/Dinner)
        'AP',   -- Full Board (All Meals)
        'AI'    -- All Inclusive
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.availability_status AS ENUM (
        'PENDING',
        'AVAILABLE',
        'UNAVAILABLE',
        'HOLD',
        'EXPIRED',
        'CANCELLED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.proposal_status AS ENUM (
        'DRAFT',
        'QUOTE_SENT',
        'CHANGES_REQUESTED',
        'CUSTOMER_APPROVED',
        'EXPIRED',
        'SUPERSEDED',
        'REJECTED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.service_type AS ENUM (
        'accommodation',
        'transport',
        'activity',
        'guide',
        'permit',
        'meal',
        'other'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.reservation_status AS ENUM (
        'PENDING',
        'AVAILABLE',
        'HOLD',
        'SUPPLIER_CONFIRMED',
        'CANCELLED',
        'EXPIRED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.booking_status AS ENUM (
        'AWAITING_DEPOSIT',
        'DEPOSIT_PAID',
        'FULLY_PAID',
        'BOOKING_CONFIRMED',
        'IN_PROGRESS',
        'COMPLETED',
        'CANCELLED',
        'REFUNDED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.payment_gateway AS ENUM (
        'esewa',
        'khalti',
        'stripe',
        'razorpay',
        'paypal',
        'bank_transfer',
        'cash'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.payment_status AS ENUM (
        'PENDING',
        'VERIFIED',
        'FAILED',
        'REFUNDED',
        'PARTIALLY_REFUNDED'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.document_visibility AS ENUM (
        'internal_only',
        'staff',
        'customer_confirmed',
        'public'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.document_type AS ENUM (
        'contract',
        'proposal_pdf',
        'invoice',
        'travel_voucher',
        'hotel_image',
        'review_photo',
        'id_verification',
        'other'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.notification_channel AS ENUM (
        'email',
        'sms',
        'whatsapp',
        'in_app'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.notification_status AS ENUM (
        'queued',
        'sent',
        'delivered',
        'failed',
        'skipped_no_consent'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.difficulty_level AS ENUM (
        'easy',
        'moderate',
        'challenging',
        'strenuous'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.discount_type AS ENUM (
        'percentage',
        'fixed_paisa'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.content_status AS ENUM (
        'draft',
        'published',
        'archived'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMIT;
