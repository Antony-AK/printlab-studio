import { Router } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';

const router = Router();

router.get('/categories', asyncHandler(async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('product_categories')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data });
}));

router.get('/', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { categorySlug, includeInactive } = req.query;

  let query = supabase
    .from('products')
    .select(`
      *,
      category:product_categories(id, name, slug, description),
      pricing_rules(*),
      product_options(*),
      design_templates(id, name, description, preview_url, placeholders, canvas_json)
    `)
    .order('created_at', { ascending: true });

  if (includeInactive !== 'true') {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw new AppError(error.message, 500, 'DB_ERROR');

  let filtered = data || [];
  if (categorySlug) {
    filtered = filtered.filter((p) => p.category?.slug === categorySlug);
  }

  res.json({ success: true, data: filtered });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { id } = req.params;

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const column = isUuid ? 'id' : 'slug';

  const { data: product, error } = await supabase
    .from('products')
    .select(`
      *,
      category:product_categories(id, name, slug, description),
      pricing_rules(*),
      product_options(*),
      design_templates(id, name, description, preview_url, placeholders, canvas_json)
    `)
    .eq(column, id)
    .single();

  if (error || !product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }

  const { data: discountTiers } = await supabase
    .from('discount_tiers')
    .select('*')
    .or(`product_id.eq.${product.id},product_id.is.null`)
    .order('min_qty', { ascending: true });

  res.json({
    success: true,
    data: {
      ...product,
      discount_tiers: discountTiers || []
    }
  });
}));

// Admin: Create Product
router.post('/', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const {
    category_id,
    name,
    slug,
    short_description,
    description,
    image_url,
    specifications,
    default_width_mm,
    default_height_mm,
    min_width_mm,
    max_width_mm,
    min_height_mm,
    max_height_mm,
    bleed_mm,
    safe_margin_mm,
    output_dpi,
    min_order_qty,
    supports_csv,
    base_rate_paise,
    setup_fee_paise,
    tax_rate_bps
  } = req.body;

  const { data: product, error } = await supabase
    .from('products')
    .insert({
      category_id,
      name,
      slug,
      short_description,
      description,
      image_url,
      specifications: specifications || {},
      default_width_mm: default_width_mm || 100,
      default_height_mm: default_height_mm || 100,
      min_width_mm: min_width_mm || 20,
      max_width_mm: max_width_mm || 1000,
      min_height_mm: min_height_mm || 20,
      max_height_mm: max_height_mm || 1000,
      bleed_mm: bleed_mm ?? 3,
      safe_margin_mm: safe_margin_mm ?? 5,
      output_dpi: output_dpi || 300,
      min_order_qty: min_order_qty || 1,
      supports_csv: Boolean(supports_csv)
    })
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'PRODUCT_CREATE_FAILED');

  if (base_rate_paise !== undefined) {
    await supabase.from('pricing_rules').insert({
      product_id: product.id,
      formula_type: 'area_plus_setup',
      base_rate_paise: Number(base_rate_paise),
      setup_fee_paise: Number(setup_fee_paise || 0),
      tax_rate_bps: Number(tax_rate_bps || 1800)
    });
  }

  res.status(201).json({ success: true, data: product });
}));

// Admin: Update Product
router.put('/:id', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { id } = req.params;
  const allowedFields = [
    'name', 'short_description', 'description', 'image_url', 'specifications',
    'default_width_mm', 'default_height_mm', 'min_width_mm', 'max_width_mm',
    'min_height_mm', 'max_height_mm', 'bleed_mm', 'safe_margin_mm',
    'output_dpi', 'min_order_qty', 'supports_csv', 'is_active'
  ];

  const updates = {};
  for (const key of allowedFields) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }

  const { data, error } = await supabase
    .from('products')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'PRODUCT_UPDATE_FAILED');
  res.json({ success: true, data });
}));

// Admin: Soft-delete / archive Product
router.delete('/:id', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('products')
    .update({ is_active: false })
    .eq('id', req.params.id);

  if (error) throw new AppError(error.message, 400, 'PRODUCT_ARCHIVE_FAILED');
  res.json({ success: true, message: 'Product archived' });
}));

export default router;
