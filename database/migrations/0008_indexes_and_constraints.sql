-- =============================================================================
-- Migration: 0008_indexes_and_constraints.sql
-- Description: Performance indexes (B-tree, composite, partial, GIN) and
--              business-critical uniqueness constraints.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Auth & CRM Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_role_status
    ON public.users (role, status);

CREATE INDEX IF NOT EXISTS idx_customers_email
    ON public.customers (email)
    WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_phone
    ON public.customers (phone)
    WHERE phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trip_enquiries_customer
    ON public.trip_enquiries (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trip_enquiries_staff_queue
    ON public.trip_enquiries (status, assigned_to, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trip_enquiries_dates
    ON public.trip_enquiries (start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_trip_enquiries_destinations_gin
    ON public.trip_enquiries USING GIN (destinations);

-- -----------------------------------------------------------------------------
-- 2. Destinations, Packages & Content Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_destinations_published
    ON public.destinations (status, is_featured)
    WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_packages_filter
    ON public.packages (status, destination_id, difficulty, duration_days, base_price_paisa)
    WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_packages_search_fts
    ON public.packages USING GIN (
        to_tsvector('english', coalesce(title, '') || ' ' || coalesce(theme, '') || ' ' || coalesce(summary, ''))
    );

CREATE INDEX IF NOT EXISTS idx_blog_posts_published
    ON public.blog_posts (status, published_at DESC)
    WHERE status = 'published';

-- -----------------------------------------------------------------------------
-- 3. Suppliers, Hotels & Rate Contract Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_suppliers_type_status
    ON public.suppliers (supplier_type, agreement_status, destination_id);

CREATE INDEX IF NOT EXISTS idx_hotels_area
    ON public.hotels (area, agreement_status);

CREATE INDEX IF NOT EXISTS idx_hotels_amenities_gin
    ON public.hotels USING GIN (amenities);

CREATE INDEX IF NOT EXISTS idx_room_types_hotel
    ON public.room_types (hotel_id)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_rate_contracts_lookup
    ON public.rate_contracts (supplier_id, room_type_id, valid_from, valid_to)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_partner_blocks_dates
    ON public.partner_availability_blocks (supplier_id, room_type_id, start_date, end_date);

-- -----------------------------------------------------------------------------
-- 4. Availability, Proposals & Revisions Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_availability_requests_enquiry
    ON public.availability_requests (enquiry_id, status, expires_at);

CREATE INDEX IF NOT EXISTS idx_availability_requests_supplier
    ON public.availability_requests (supplier_id, check_in_date, check_out_date);

CREATE INDEX IF NOT EXISTS idx_proposals_enquiry_version
    ON public.proposals (enquiry_id, version DESC);

CREATE INDEX IF NOT EXISTS idx_proposals_status_expiry
    ON public.proposals (status, expiry_at)
    WHERE status IN ('QUOTE_SENT', 'CHANGES_REQUESTED');

-- Ensure at most one CUSTOMER_APPROVED proposal exists per enquiry
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_approved_proposal_per_enquiry
    ON public.proposals (enquiry_id)
    WHERE status = 'CUSTOMER_APPROVED';

CREATE INDEX IF NOT EXISTS idx_proposal_lines_proposal
    ON public.proposal_lines (proposal_id, line_order);

CREATE INDEX IF NOT EXISTS idx_proposal_lines_supplier
    ON public.proposal_lines (supplier_id);

-- -----------------------------------------------------------------------------
-- 5. Bookings, Reservations & Payments Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_bookings_customer
    ON public.bookings (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_status_dates
    ON public.bookings (status, travel_start_date, travel_end_date);

CREATE INDEX IF NOT EXISTS idx_reservations_enquiry_booking
    ON public.reservations (enquiry_id, booking_id, status);

CREATE INDEX IF NOT EXISTS idx_reservations_holds_expiring
    ON public.reservations (hold_expires_at)
    WHERE status = 'HOLD' AND hold_expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_booking
    ON public.payments (booking_id, status, created_at DESC);

-- Guarantee gateway reference uniqueness per provider for idempotent webhook handling
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_gateway_ref
    ON public.payments (gateway, gateway_reference)
    WHERE gateway_reference IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 6. Documents, Reviews, Notifications & Audit Indexes
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_documents_entity
    ON public.documents (entity_type, entity_id, visibility);

CREATE INDEX IF NOT EXISTS idx_reviews_package_published
    ON public.reviews (package_id, rating, created_at DESC)
    WHERE status = 'published';

CREATE INDEX IF NOT EXISTS idx_notifications_queue
    ON public.notifications (status, created_at)
    WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS idx_audit_events_entity
    ON public.audit_events (entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_actor
    ON public.audit_events (user_id, created_at DESC);

COMMIT;
