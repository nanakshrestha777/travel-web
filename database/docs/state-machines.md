# Workflow State Machines

## 1. Trip Enquiry Lifecycle (`public.trip_enquiries.status`)
Enforced at the database layer by `public.guard_enquiry_status_transition()`.

```mermaid
stateDiagram-v2
    [*] --> ENQUIRY_NEW
    ENQUIRY_NEW --> IN_REVIEW
    IN_REVIEW --> AVAILABILITY_PENDING
    IN_REVIEW --> PROPOSAL_DRAFT
    AVAILABILITY_PENDING --> PROPOSAL_DRAFT
    PROPOSAL_DRAFT --> QUOTE_SENT
    QUOTE_SENT --> CUSTOMER_APPROVED
    QUOTE_SENT --> CHANGES_REQUESTED
    CHANGES_REQUESTED --> PROPOSAL_DRAFT
    CHANGES_REQUESTED --> AVAILABILITY_PENDING
    CUSTOMER_APPROVED --> HOLD_CONFIRMED
    CUSTOMER_APPROVED --> PAYMENT_PENDING
    HOLD_CONFIRMED --> PAYMENT_PENDING
    HOLD_CONFIRMED --> BOOKING_CONFIRMED
    PAYMENT_PENDING --> BOOKING_CONFIRMED
    BOOKING_CONFIRMED --> COMPLETED
    COMPLETED --> [*]
```

Any active state may also transition to `CANCELLED` or `LOST`.

## 2. Supplier Availability & Reservation States
- **Availability Check (`availability_requests.status`)**: `PENDING` -> `AVAILABLE` / `UNAVAILABLE` / `HOLD` -> `EXPIRED` / `CANCELLED`.
- **Reservation (`reservations.status`)**: `PENDING` -> `AVAILABLE` -> `HOLD` (with `hold_expires_at`) -> `SUPPLIER_CONFIRMED` (database constraint requires non-empty `supplier_confirmation` code).

## 3. Payment Verification Gate (`public.payments`)
- Payments start as `status = 'PENDING'` and `verified_status = FALSE`.
- Server-to-server gateway verification (eSewa / Khalti / Stripe) updates `status = 'VERIFIED'`, `verified_status = TRUE`, `verified_at = NOW()`, and records `gateway_reference` (enforced unique per gateway).
- Only `verified_status = TRUE` rows are summed into `bookings.paid_amount_paisa` by `public.sync_booking_payment_totals()`.
