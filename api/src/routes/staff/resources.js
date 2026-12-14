// Table-backed staff resources. Write roles mirror the database RLS policies and the data dictionary.
import { Router } from 'express';
import { z } from 'zod';
import { crud } from '../../lib/crud.js';
import { STAFF_ROLES } from '../../lib/auth.js';
import { isoDate, jsonObject, paisa, queryBool, slug, text, textList, uuid } from '../../lib/validate.js';

const router = Router();

const CONTENT = ['administrator', 'manager', 'travel_consultant'];
const SUPPLY = ['administrator', 'manager', 'reservation_officer'];
const OPERATIONS = ['administrator', 'manager', 'travel_consultant', 'reservation_officer'];
const MANAGEMENT = ['administrator', 'manager'];
const FINANCIAL = ['administrator', 'manager', 'finance'];

const contentStatus = z.enum(['draft', 'published', 'archived']);
const difficulty = z.enum(['easy', 'moderate', 'challenging', 'strenuous']);
const agreement = z.enum(['draft', 'pending_verification', 'active', 'suspended', 'expired', 'terminated']);
const serviceType = z.enum(['accommodation', 'transport', 'activity', 'guide', 'permit', 'meal', 'other']);
const url = z.url().max(1000);
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const small = (min, max) => z.number().int().min(min).max(max);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'must be HH:MM');
const contacts = z.array(jsonObject).max(20);

router.use('/customers', crud({
  table: 'customers',
  read: STAFF_ROLES,
  write: STAFF_ROLES,
  search: ['full_name', 'email', 'phone'],
  create: z.object({
    full_name: text(120).min(2),
    phone: text(30).nullable().optional(),
    email: z.email().max(254).nullable().optional(),
    preferred_contact: z.enum(['email', 'phone', 'whatsapp', 'viber']).optional(),
    country_code: z.string().regex(/^[A-Z]{2}$/).optional(),
    marketing_consent: z.boolean().optional(),
    notes: text(4000).nullable().optional(),
  }),
}));

router.use('/destinations', crud({
  table: 'destinations',
  read: STAFF_ROLES,
  write: CONTENT,
  remove: MANAGEMENT,
  filters: { status: contentStatus, region: z.string().max(100) },
  search: ['name', 'slug'],
  json: ['practical_info'],
  order: 'name',
  create: z.object({
    slug,
    name: text(120),
    region: text(120),
    country_code: z.string().regex(/^[A-Z]{2}$/).optional(),
    best_season: text(300).nullable().optional(),
    safety_info: text(4000).nullable().optional(),
    practical_info: jsonObject.optional(),
    latitude: latitude.nullable().optional(),
    longitude: longitude.nullable().optional(),
    summary: text(2000).nullable().optional(),
    cover_image_url: url.nullable().optional(),
    is_featured: z.boolean().optional(),
    status: contentStatus.optional(),
  }),
}));

router.use('/packages', crud({
  table: 'packages',
  read: STAFF_ROLES,
  write: CONTENT,
  remove: MANAGEMENT,
  filters: { status: contentStatus, destination_id: uuid },
  search: ['title', 'slug', 'theme'],
  stamp: (data, req, isCreate) => (isCreate ? { created_by: req.user.id } : {}),
  create: z.object({
    destination_id: uuid,
    slug,
    title: text(200),
    theme: text(60),
    difficulty: difficulty.optional(),
    duration_days: small(1, 90),
    duration_nights: small(0, 90),
    base_price_paisa: paisa,
    min_group_size: small(1, 500).optional(),
    max_group_size: small(1, 500).nullable().optional(),
    inclusions: textList.optional(),
    exclusions: textList.optional(),
    highlights: textList.optional(),
    summary: text(2000).nullable().optional(),
    cover_image_url: url.nullable().optional(),
    is_featured: z.boolean().optional(),
    status: contentStatus.optional(),
  }),
}));

router.use('/package-itineraries', crud({
  table: 'package_itineraries',
  read: STAFF_ROLES,
  write: CONTENT,
  remove: CONTENT,
  filters: { package_id: uuid },
  order: 'package_id, day_number',
  create: z.object({
    package_id: uuid,
    day_number: small(1, 90),
    title: text(200),
    description: text(4000),
    meals_included: textList.optional(),
    overnight_location: text(200).nullable().optional(),
  }),
}));

router.use('/blog-posts', crud({
  table: 'blog_posts',
  read: STAFF_ROLES,
  write: CONTENT,
  remove: MANAGEMENT,
  filters: { status: contentStatus, destination_id: uuid },
  search: ['title', 'slug'],
  stamp: (data, req, isCreate) => ({
    ...(isCreate ? { author_id: req.user.id } : {}),
    ...(data.status === 'published' && !data.published_at ? { published_at: new Date() } : {}),
  }),
  create: z.object({
    destination_id: uuid.nullable().optional(),
    slug,
    title: text(200),
    excerpt: text(500).nullable().optional(),
    body_markdown: text(200000),
    seo_title: text(200).nullable().optional(),
    seo_description: text(500).nullable().optional(),
    cover_image_url: url.nullable().optional(),
    status: contentStatus.optional(),
    published_at: z.iso.datetime({ offset: true }).optional(),
  }),
}));

// Reviews are written by travelers; staff only moderate them.
router.use('/reviews', crud({
  table: 'reviews',
  read: STAFF_ROLES,
  write: CONTENT,
  remove: MANAGEMENT,
  filters: { status: contentStatus, package_id: uuid, customer_id: uuid },
  stamp: (data) => (data.status === 'published' ? { published_at: new Date() } : {}),
  update: z.object({ status: contentStatus }),
}));

const SUPPLIER_PRIVATE = ['payout_details', 'pan_vat_number'];
router.use('/suppliers', crud({
  table: 'suppliers',
  read: STAFF_ROLES,
  write: SUPPLY,
  filters: {
    supplier_type: z.enum(['hotel', 'homestay', 'transport', 'activity', 'guide']),
    destination_id: uuid,
    agreement_status: agreement,
    is_verified: queryBool,
  },
  search: ['display_name', 'legal_name', 'supplier_code'],
  json: ['contacts', 'payout_details'],
  order: 'display_name',
  // Settlement details are visible to administrator, finance and manager only.
  present: (row, user) => (FINANCIAL.includes(user.role)
    ? row
    : Object.fromEntries(Object.entries(row).filter(([k]) => !SUPPLIER_PRIVATE.includes(k)))),
  stamp: (data, req) => (data.is_verified === undefined ? {} : {
    verified_at: data.is_verified ? new Date() : null,
    verified_by: data.is_verified ? req.user.id : null,
  }),
  create: z.object({
    supplier_type: z.enum(['hotel', 'homestay', 'transport', 'activity', 'guide']),
    legal_name: text(200),
    display_name: text(200),
    owner_user_id: uuid.nullable().optional(),
    destination_id: uuid.nullable().optional(),
    area: text(200).nullable().optional(),
    address: text(500).nullable().optional(),
    latitude: latitude.nullable().optional(),
    longitude: longitude.nullable().optional(),
    primary_contact_name: text(120).nullable().optional(),
    primary_phone: text(30).nullable().optional(),
    primary_email: z.email().max(254).nullable().optional(),
    contacts: contacts.optional(),
    agreement_status: agreement.optional(),
    pan_vat_number: text(40).nullable().optional(),
    payout_details: jsonObject.optional(),
    is_verified: z.boolean().optional(),
  }),
}));

router.use('/hotels', crud({
  table: 'hotels',
  read: STAFF_ROLES,
  write: SUPPLY,
  filters: { supplier_id: uuid, agreement_status: agreement },
  search: ['display_name', 'legal_name', 'area'],
  json: ['contacts'],
  order: 'display_name',
  create: z.object({
    supplier_id: uuid,
    legal_name: text(200),
    display_name: text(200),
    star_rating: z.number().min(1).max(5).multipleOf(0.5).nullable().optional(),
    area: text(200),
    location: text(500),
    contacts: contacts.optional(),
    amenities: textList.optional(),
    check_in_time: time.optional(),
    check_out_time: time.optional(),
    agreement_status: agreement.optional(),
  }),
}));

router.use('/room-types', crud({
  table: 'room_types',
  read: STAFF_ROLES,
  write: SUPPLY,
  filters: { hotel_id: uuid, is_active: queryBool },
  order: 'hotel_id, room_type',
  create: z.object({
    hotel_id: uuid,
    room_type: text(120),
    bed_config: text(120),
    max_occupancy: small(1, 20),
    max_adults: small(1, 20),
    max_children: small(0, 20).optional(),
    meal_plan: z.enum(['EP', 'CP', 'MAP', 'AP', 'AI']).optional(),
    amenities: textList.optional(),
    is_active: z.boolean().optional(),
  }),
}));

router.use('/transport-services', crud({
  table: 'transport_services',
  read: STAFF_ROLES,
  write: SUPPLY,
  filters: { supplier_id: uuid, is_active: queryBool },
  search: ['vehicle_type', 'vehicle_model'],
  create: z.object({
    supplier_id: uuid,
    vehicle_type: text(80),
    vehicle_model: text(120).nullable().optional(),
    seat_capacity: small(1, 60),
    ac_available: z.boolean().optional(),
    route_coverage: textList.optional(),
    is_active: z.boolean().optional(),
  }),
}));

router.use('/activities', crud({
  table: 'activities',
  read: STAFF_ROLES,
  write: SUPPLY,
  filters: { supplier_id: uuid, destination_id: uuid, is_active: queryBool },
  search: ['title', 'category'],
  create: z.object({
    supplier_id: uuid,
    destination_id: uuid.nullable().optional(),
    title: text(200),
    category: text(80),
    duration_hours: z.number().positive().max(999).nullable().optional(),
    min_participants: small(1, 500).optional(),
    max_participants: small(1, 500).nullable().optional(),
    difficulty: difficulty.optional(),
    safety_requirements: text(2000).nullable().optional(),
    is_active: z.boolean().optional(),
  }),
}));

// Confidential negotiated net rates: readable by internal staff, writable by administrator/manager.
router.use('/rate-contracts', crud({
  table: 'rate_contracts',
  read: STAFF_ROLES,
  write: MANAGEMENT,
  filters: { supplier_id: uuid, room_type_id: uuid, transport_service_id: uuid, activity_id: uuid, is_active: queryBool },
  search: ['contract_code', 'season_label'],
  json: ['policies'],
  order: 'valid_from DESC',
  stamp: (data, req, isCreate) => (isCreate ? { created_by: req.user.id } : {}),
  create: z.object({
    contract_code: text(60),
    supplier_id: uuid,
    room_type_id: uuid.nullable().optional(),
    transport_service_id: uuid.nullable().optional(),
    activity_id: uuid.nullable().optional(),
    season_label: text(80).nullable().optional(),
    net_rate_paisa: paisa,
    tax_rate_bps: small(0, 10000).optional(),
    service_charge_bps: small(0, 10000).optional(),
    valid_from: isoDate,
    valid_to: isoDate,
    // PostgreSQL range literals, e.g. "[2026-10-01,2026-10-05]".
    blackout_dates: z.array(z.string().regex(/^[[(]\d{4}-\d{2}-\d{2},\d{4}-\d{2}-\d{2}[\])]$/, 'must be a date range literal')).max(50).optional(),
    cancellation_policy: text(4000),
    policies: jsonObject.optional(),
    contract_document_id: uuid.nullable().optional(),
    is_active: z.boolean().optional(),
  }),
}));

router.use('/partner-availability-blocks', crud({
  table: 'partner_availability_blocks',
  read: STAFF_ROLES,
  write: SUPPLY,
  remove: SUPPLY,
  filters: { supplier_id: uuid, room_type_id: uuid },
  order: 'start_date',
  stamp: (data, req) => ({ updated_by: req.user.id }),
  create: z.object({
    supplier_id: uuid,
    room_type_id: uuid.nullable().optional(),
    start_date: isoDate,
    end_date: isoDate,
    available_units: z.number().int().min(0).max(100000).optional(),
    is_blocked: z.boolean().optional(),
    notes: text(2000).nullable().optional(),
  }),
}));

const availabilityStatus = z.enum(['PENDING', 'AVAILABLE', 'UNAVAILABLE', 'HOLD', 'EXPIRED', 'CANCELLED']);
router.use('/availability-requests', crud({
  table: 'availability_requests',
  read: STAFF_ROLES,
  write: OPERATIONS,
  filters: { enquiry_id: uuid, supplier_id: uuid, status: availabilityStatus },
  stamp: (data, req, isCreate) => ({
    ...(isCreate ? { requested_by: req.user.id } : {}),
    ...(data.status && data.status !== 'PENDING' ? { responded_by: req.user.id, responded_at: new Date() } : {}),
  }),
  create: z.object({
    enquiry_id: uuid,
    supplier_id: uuid,
    hotel_id: uuid.nullable().optional(),
    room_type_id: uuid.nullable().optional(),
    check_in_date: isoDate,
    check_out_date: isoDate,
    room_count: small(1, 100).optional(),
    occupancy: small(1, 200).optional(),
    status: availabilityStatus.optional(),
    quoted_net_rate_paisa: paisa.nullable().optional(),
    response: text(2000).nullable().optional(),
    hold_reference: text(120).nullable().optional(),
    expires_at: z.iso.datetime({ offset: true }).nullable().optional(),
  }),
}));

const reservationStatus = z.enum(['PENDING', 'AVAILABLE', 'HOLD', 'SUPPLIER_CONFIRMED', 'CANCELLED', 'EXPIRED']);
router.use('/reservations', crud({
  table: 'reservations',
  read: STAFF_ROLES,
  write: OPERATIONS,
  filters: { enquiry_id: uuid, booking_id: uuid, supplier_id: uuid, status: reservationStatus },
  stamp: (data, req) => (data.status === 'SUPPLIER_CONFIRMED'
    ? { confirmed_at: new Date(), confirmed_by: req.user.id }
    : {}),
  create: z.object({
    enquiry_id: uuid,
    booking_id: uuid.nullable().optional(),
    supplier_id: uuid,
    room_type_id: uuid.nullable().optional(),
    availability_request_id: uuid.nullable().optional(),
    service_type: serviceType,
    supplier_confirmation: text(120).nullable().optional(),
    hold_reference: text(120).nullable().optional(),
    hold_expires_at: z.iso.datetime({ offset: true }).nullable().optional(),
    start_date: isoDate,
    end_date: isoDate,
    quantity: small(1, 1000).optional(),
    agreed_net_total_paisa: paisa,
    financial_terms: text(2000).nullable().optional(),
    status: reservationStatus.optional(),
  }),
}));

router.use('/coupons', crud({
  table: 'coupons',
  read: STAFF_ROLES,
  write: MANAGEMENT,
  filters: { is_active: queryBool },
  search: ['code', 'description'],
  stamp: (data, req, isCreate) => (isCreate ? { created_by: req.user.id } : {}),
  create: z.object({
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{3,40}$/, 'must be 3-40 letters, digits, - or _'),
    description: text(500).nullable().optional(),
    discount_type: z.enum(['percentage', 'fixed_paisa']),
    discount_value: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
    max_discount_paisa: paisa.nullable().optional(),
    min_booking_paisa: paisa.optional(),
    valid_from: z.iso.datetime({ offset: true }),
    valid_to: z.iso.datetime({ offset: true }),
    usage_limit: z.number().int().min(1).nullable().optional(),
    is_active: z.boolean().optional(),
  }),
}));

// File bytes live in object storage; this stores metadata only. Documents are append-only.
router.use('/documents', crud({
  table: 'documents',
  read: STAFF_ROLES,
  write: STAFF_ROLES,
  remove: MANAGEMENT,
  filters: {
    entity_type: z.enum(['supplier', 'hotel', 'rate_contract', 'proposal', 'booking', 'reservation', 'payment', 'review']),
    entity_id: uuid,
  },
  stamp: (data, req) => ({ uploaded_by: req.user.id }),
  update: null,
  create: z.object({
    entity_type: z.enum(['supplier', 'hotel', 'rate_contract', 'proposal', 'booking', 'reservation', 'payment', 'review']),
    entity_id: uuid,
    document_type: z.enum(['contract', 'proposal_pdf', 'invoice', 'travel_voucher', 'hotel_image', 'review_photo', 'id_verification', 'other']),
    file_name: text(255),
    mime_type: text(120).nullable().optional(),
    file_size_bytes: z.number().int().min(0).nullable().optional(),
    storage_bucket: text(120),
    storage_path: text(1000),
    file_link: url,
    visibility: z.enum(['internal_only', 'staff', 'customer_confirmed', 'public']).optional(),
  }),
}));

export default router;
