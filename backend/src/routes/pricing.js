import { Router } from 'express';
import { getSupabaseAdmin } from '../config/supabase.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { pricingCalculateSchema } from '../validators/schemas.js';
import { calculateItemPricing } from '../services/pricingEngine.js';

const router = Router();

router.post('/calculate', asyncHandler(async (req, res) => {
  const input = pricingCalculateSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data: product, error: prodErr } = await supabase
    .from('products')
    .select('*')
    .eq('id', input.productId)
    .eq('is_active', true)
    .single();

  if (prodErr || !product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }

  const { data: pricingRule } = await supabase
    .from('pricing_rules')
    .select('*')
    .eq('product_id', product.id)
    .eq('is_active', true)
    .single();

  let selectedOptions = [];
  if (input.selectedOptionIds.length > 0) {
    const { data: opts } = await supabase
      .from('product_options')
      .select('*')
      .eq('product_id', product.id)
      .in('id', input.selectedOptionIds);
    selectedOptions = opts || [];
  }

  const { data: discountTiers } = await supabase
    .from('discount_tiers')
    .select('*')
    .or(`product_id.eq.${product.id},product_id.is.null`);

  const breakdown = calculateItemPricing({
    product,
    pricingRule,
    selectedOptions,
    discountTiers: discountTiers || [],
    widthMm: input.widthMm,
    heightMm: input.heightMm,
    quantity: input.quantity
  });

  res.json({ success: true, data: breakdown });
}));

export default router;
