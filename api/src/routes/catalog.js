// Public, unauthenticated catalogue: only published content, never internal columns.
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { notFound } from '../lib/errors.js';
import { Where, likeTerm, pageQuery, paged, queryBool, slug } from '../lib/validate.js';

const router = Router();
const search = z.string().trim().min(1).max(100).optional();

const DESTINATION_COLS = `id, slug, name, region, country_code, best_season, summary, cover_image_url,
  latitude, longitude, is_featured`;

router.get('/destinations', async (req, res) => {
  const q = pageQuery.extend({ region: z.string().max(100).optional(), featured: queryBool.optional(), q: search }).parse(req.query);
  const where = new Where().raw("status = 'published'")
    .add('region ILIKE ?', q.region)
    .add('is_featured = ?', q.featured)
    .add('(name ILIKE ? OR summary ILIKE ?)', q.q && likeTerm(q.q));
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT ${DESTINATION_COLS} FROM public.destinations ${where.sql}
           ORDER BY is_featured DESC, name ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM public.destinations ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/destinations/:slug', async (req, res) => {
  const s = slug.parse(req.params.slug);
  const { rows } = await query(
    `SELECT ${DESTINATION_COLS}, safety_info, practical_info
     FROM public.destinations WHERE slug = $1 AND status = 'published'`, [s]);
  if (!rows[0]) throw notFound('Destination');
  const packages = await query(
    'SELECT * FROM public.v_public_packages WHERE destination_id = $1 ORDER BY is_featured DESC, base_price_paisa', [rows[0].id]);
  res.json({ ...rows[0], packages: packages.rows });
});

const PACKAGE_SORT = {
  featured: 'is_featured DESC, avg_rating DESC, title',
  price_asc: 'base_price_paisa ASC, title',
  price_desc: 'base_price_paisa DESC, title',
  rating: 'avg_rating DESC, review_count DESC, title',
  duration: 'duration_days ASC, title',
};

router.get('/packages', async (req, res) => {
  const q = pageQuery.extend({
    destination: slug.optional(),
    theme: z.string().max(60).optional(),
    difficulty: z.enum(['easy', 'moderate', 'challenging', 'strenuous']).optional(),
    min_price_paisa: z.coerce.number().int().min(0).optional(),
    max_price_paisa: z.coerce.number().int().min(0).optional(),
    min_days: z.coerce.number().int().min(1).optional(),
    max_days: z.coerce.number().int().min(1).optional(),
    featured: queryBool.optional(),
    q: search,
    sort: z.enum(Object.keys(PACKAGE_SORT)).default('featured'),
  }).parse(req.query);
  const where = new Where()
    .add('destination_slug = ?', q.destination)
    .add('theme ILIKE ?', q.theme)
    .add('difficulty = ?', q.difficulty)
    .add('base_price_paisa >= ?', q.min_price_paisa)
    .add('base_price_paisa <= ?', q.max_price_paisa)
    .add('duration_days >= ?', q.min_days)
    .add('duration_days <= ?', q.max_days)
    .add('is_featured = ?', q.featured)
    .add('(title ILIKE ? OR summary ILIKE ? OR destination_name ILIKE ?)', q.q && likeTerm(q.q));
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT * FROM public.v_public_packages ${where.sql} ORDER BY ${PACKAGE_SORT[q.sort]} ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM public.v_public_packages ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/packages/:slug', async (req, res) => {
  const s = slug.parse(req.params.slug);
  const { rows } = await query('SELECT * FROM public.v_public_packages WHERE slug = $1', [s]);
  const pkg = rows[0];
  if (!pkg) throw notFound('Package');
  const [itinerary, reviews] = await Promise.all([
    query(`SELECT day_number, title, description, meals_included, overnight_location
           FROM public.package_itineraries WHERE package_id = $1 ORDER BY day_number`, [pkg.id]),
    query(`SELECT r.id, r.rating, r.title, r.comment, r.photo_urls, r.is_verified_booking, r.published_at,
                  split_part(c.full_name, ' ', 1) AS reviewer_name
           FROM public.reviews r JOIN public.customers c ON c.id = r.customer_id
           WHERE r.package_id = $1 AND r.status = 'published'
           ORDER BY r.published_at DESC NULLS LAST LIMIT 20`, [pkg.id]),
  ]);
  res.json({ ...pkg, itinerary: itinerary.rows, reviews: reviews.rows });
});

const BLOG_COLS = `b.id, b.slug, b.title, b.excerpt, b.cover_image_url, b.published_at,
  d.slug AS destination_slug, d.name AS destination_name, u.full_name AS author_name`;
const BLOG_FROM = `public.blog_posts b
  LEFT JOIN public.destinations d ON d.id = b.destination_id
  LEFT JOIN public.users u ON u.id = b.author_id`;

router.get('/blog', async (req, res) => {
  const q = pageQuery.extend({ destination: slug.optional(), q: search }).parse(req.query);
  const where = new Where().raw("b.status = 'published'")
    .add('d.slug = ?', q.destination)
    .add('(b.title ILIKE ? OR b.excerpt ILIKE ?)', q.q && likeTerm(q.q));
  const page = where.page(q);
  const [rows, count] = await Promise.all([
    query(`SELECT ${BLOG_COLS} FROM ${BLOG_FROM} ${where.sql}
           ORDER BY b.published_at DESC NULLS LAST ${page.sql}`, page.params),
    query(`SELECT count(*)::int AS total FROM ${BLOG_FROM} ${where.sql}`, where.params),
  ]);
  res.json(paged(rows.rows, count.rows[0].total, q));
});

router.get('/blog/:slug', async (req, res) => {
  const s = slug.parse(req.params.slug);
  const { rows } = await query(
    `SELECT ${BLOG_COLS}, b.body_markdown, b.seo_title, b.seo_description
     FROM ${BLOG_FROM} WHERE b.slug = $1 AND b.status = 'published'`, [s]);
  if (!rows[0]) throw notFound('Post');
  res.json(rows[0]);
});

export default router;
