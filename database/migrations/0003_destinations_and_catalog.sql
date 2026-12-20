-- =============================================================================
-- Migration: 0003_destinations_and_catalog.sql
-- Description: Public destination guides, tour packages, day-by-day sample
--              itineraries, and SEO blog posts.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Destinations
-- -----------------------------------------------------------------------------
CREATE TABLE public.destinations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    name                TEXT NOT NULL,
    region              TEXT NOT NULL,
    country_code        CHAR(2) NOT NULL DEFAULT 'NP',
    best_season         TEXT,
    safety_info         TEXT,
    practical_info      JSONB NOT NULL DEFAULT '{}'::jsonb,
    latitude            NUMERIC(9, 6) CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
    longitude           NUMERIC(9, 6) CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
    summary             TEXT,
    cover_image_url     TEXT,
    is_featured         BOOLEAN NOT NULL DEFAULT FALSE,
    status              public.content_status NOT NULL DEFAULT 'draft',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.destinations IS 'Domestic Nepal destinations (e.g., Pokhara, Chitwan, Lumbini, Ilam, Mustang).';

-- -----------------------------------------------------------------------------
-- 2. Tour Packages (Sample Trips & Filterable Catalogue)
-- -----------------------------------------------------------------------------
CREATE TABLE public.packages (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destination_id      UUID NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
    slug                TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    title               TEXT NOT NULL,
    theme               TEXT NOT NULL,  -- e.g., wildlife, trekking, heritage, honeymoon, family
    difficulty          public.difficulty_level NOT NULL DEFAULT 'moderate',
    duration_days       SMALLINT NOT NULL CHECK (duration_days >= 1 AND duration_days <= 90),
    duration_nights     SMALLINT NOT NULL CHECK (duration_nights >= 0 AND duration_nights <= 90),
    base_price_paisa    BIGINT NOT NULL CHECK (base_price_paisa >= 0),
    currency            CHAR(3) NOT NULL DEFAULT 'NPR',
    min_group_size      SMALLINT NOT NULL DEFAULT 1 CHECK (min_group_size >= 1),
    max_group_size      SMALLINT,
    inclusions          TEXT[] NOT NULL DEFAULT '{}',
    exclusions          TEXT[] NOT NULL DEFAULT '{}',
    highlights          TEXT[] NOT NULL DEFAULT '{}',
    summary             TEXT,
    cover_image_url     TEXT,
    is_featured         BOOLEAN NOT NULL DEFAULT FALSE,
    status              public.content_status NOT NULL DEFAULT 'draft',
    created_by          UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_package_group_size CHECK (
        max_group_size IS NULL OR max_group_size >= min_group_size
    )
);

COMMENT ON COLUMN public.packages.base_price_paisa IS 'Starting per-person or package guide price in integer paisa.';

-- -----------------------------------------------------------------------------
-- 3. Package Itineraries (Day-by-Day Sample Schedule)
-- -----------------------------------------------------------------------------
CREATE TABLE public.package_itineraries (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    package_id          UUID NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
    day_number          SMALLINT NOT NULL CHECK (day_number >= 1),
    title               TEXT NOT NULL,
    description         TEXT NOT NULL,
    meals_included      TEXT[] NOT NULL DEFAULT '{}',
    overnight_location  TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_package_day UNIQUE (package_id, day_number)
);

-- -----------------------------------------------------------------------------
-- 4. Blog Posts & Travel Guides (SEO Content)
-- -----------------------------------------------------------------------------
CREATE TABLE public.blog_posts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    destination_id      UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
    author_id           UUID REFERENCES public.users(id) ON DELETE SET NULL,
    slug                TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    title               TEXT NOT NULL,
    excerpt             TEXT,
    body_markdown       TEXT NOT NULL,
    seo_title           TEXT,
    seo_description     TEXT,
    cover_image_url     TEXT,
    status              public.content_status NOT NULL DEFAULT 'draft',
    published_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
