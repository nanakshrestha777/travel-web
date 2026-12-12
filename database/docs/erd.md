# Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    users ||--o| customers : "optional account"
    users ||--o{ trip_enquiries : "assigned_to"
    customers ||--o{ trip_enquiries : "submits"

    destinations ||--o{ packages : "hosts"
    packages ||--o{ package_itineraries : "contains"
    destinations ||--o{ blog_posts : "featured_in"

    suppliers ||--o| hotels : "specializes"
    hotels ||--o{ room_types : "offers"
    suppliers ||--o{ transport_services : "operates"
    suppliers ||--o{ activities : "runs"
    suppliers ||--o{ rate_contracts : "contracted_at"
    room_types ||--o{ rate_contracts : "priced_by"

    trip_enquiries ||--o{ availability_requests : "checks"
    hotels ||--o{ availability_requests : "queried_for"

    trip_enquiries ||--o{ proposals : "quotes"
    proposals ||--o{ proposal_days : "schedules"
    proposals ||--o{ proposal_lines : "itemizes"
    proposals ||--o{ proposal_revisions : "revises"
    suppliers ||--o{ proposal_lines : "supplies"

    trip_enquiries ||--o{ bookings : "converts_to"
    proposals ||--o| bookings : "accepted_as"
    coupons ||--o{ bookings : "discounts"

    trip_enquiries ||--o{ reservations : "holds"
    bookings ||--o{ reservations : "confirms"
    suppliers ||--o{ reservations : "issues"

    bookings ||--o{ payments : "settles"
    bookings ||--o{ reviews : "verified_by"
    packages ||--o{ reviews : "rated_on"
    users ||--o{ audit_events : "triggers"
```

## Critical Relationship Rules
1. **No hotel names as foreign keys**: All relationships reference immutable `UUID` primary keys (`hotel_id`, `supplier_id`, `room_type_id`).
2. **Optional traveler login on enquiry**: `customers.user_id` is nullable so initial *Plan My Trip* enquiries require no account.
3. **Immutable proposal snapshots**: Every revision increments `(enquiry_id, version)`, and `bookings.accepted_proposal_id` is `UNIQUE` so each confirmed booking traces back to an exact accepted quote.
4. **Supplier cost isolation**: `rate_contracts.net_rate_paisa`, `proposal_lines.net_cost_paisa`, and `proposal_lines.markup_paisa` are excluded from `v_customer_proposal_lines` and protected by Row-Level Security (RLS).
