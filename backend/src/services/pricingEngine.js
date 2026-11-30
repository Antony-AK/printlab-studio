import { AppError } from '../utils/errors.js';

/**
 * Pure, deterministic integer-paise pricing calculator.
 * All monetary amounts are in integer paise (100 paise = ₹1.00).
 * Rates/multipliers/discounts/taxes use basis points (10000 bps = 100%, 100 bps = 1%).
 */
export function calculateItemPricing({
  product,
  pricingRule,
  selectedOptions = [],
  discountTiers = [],
  widthMm,
  heightMm,
  quantity
}) {
  if (!product) {
    throw new AppError('Product is required for pricing calculation', 400, 'INVALID_PRODUCT');
  }
  if (!pricingRule) {
    throw new AppError('Active pricing rule not found for product', 400, 'MISSING_PRICING_RULE');
  }

  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    throw new AppError('Quantity must be a positive integer', 400, 'INVALID_QUANTITY');
  }
  if (qty < product.min_order_qty) {
    throw new AppError(
      `Minimum order quantity for ${product.name} is ${product.min_order_qty}`,
      400,
      'BELOW_MIN_QTY'
    );
  }

  const w = Number(widthMm ?? product.default_width_mm);
  const h = Number(heightMm ?? product.default_height_mm);

  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    w < Number(product.min_width_mm) ||
    w > Number(product.max_width_mm) ||
    h < Number(product.min_height_mm) ||
    h > Number(product.max_height_mm)
  ) {
    throw new AppError(
      `Dimensions must be within ${product.min_width_mm}–${product.max_width_mm}mm (W) × ${product.min_height_mm}–${product.max_height_mm}mm (H)`,
      400,
      'INVALID_DIMENSIONS'
    );
  }

  // Combine option multipliers and flat addons using integer arithmetic
  // Combined multiplier starts at 10000 bps (1.00x)
  let combinedMultiplierBps = 10000n;
  let optionFlatAddonPaise = 0n;

  for (const opt of selectedOptions) {
    const mult = BigInt(opt.rate_multiplier_bps ?? 10000);
    // Multiply and divide by 10000 with rounding to nearest
    combinedMultiplierBps = (combinedMultiplierBps * mult + 5000n) / 10000n;
    optionFlatAddonPaise += BigInt(opt.flat_addon_paise ?? 0);
  }

  const baseRatePaise = BigInt(pricingRule.base_rate_paise);
  const setupFeePaise = BigInt(pricingRule.setup_fee_paise ?? 0);
  const minUnitPricePaise = BigInt(pricingRule.min_unit_price_paise ?? 0);

  let rawUnitPaise = 0n;

  if (pricingRule.formula_type === 'area_plus_setup') {
    // Area in mm² = w * h; convert to cm² by dividing by 100.
    // Use integer tenths of mm to avoid float drift: round(w * 10) * round(h * 10) / 10000
    const wTenths = BigInt(Math.round(w * 10));
    const hTenths = BigInt(Math.round(h * 10));
    // area_cm2 = (wTenths * hTenths) / 10000
    // unitPrice = (area_cm2 * baseRatePaise * combinedMultiplierBps) / 10000
    const numerator = wTenths * hTenths * baseRatePaise * combinedMultiplierBps;
    const denominator = 10000n * 10000n;
    rawUnitPaise = (numerator + denominator / 2n) / denominator + optionFlatAddonPaise;
  } else if (pricingRule.formula_type === 'unit_plus_setup' || pricingRule.formula_type === 'tiered_flat') {
    rawUnitPaise =
      (baseRatePaise * combinedMultiplierBps + 5000n) / 10000n + optionFlatAddonPaise;
  } else {
    throw new AppError(`Unsupported pricing formula: ${pricingRule.formula_type}`, 400, 'INVALID_FORMULA');
  }

  const unitPricePaise = rawUnitPaise < minUnitPricePaise ? minUnitPricePaise : rawUnitPaise;
  const qtyBig = BigInt(qty);

  // Subtotal before discount = (unitPrice * qty) + setupFee
  const lineMaterialSubtotalPaise = unitPricePaise * qtyBig;
  const subtotalPaise = lineMaterialSubtotalPaise + setupFeePaise;

  // Find applicable volume discount tier (prefer product-specific, fallback to global)
  const productTiers = discountTiers.filter((t) => t.product_id === product.id);
  const effectiveTiers = productTiers.length > 0 ? productTiers : discountTiers.filter((t) => !t.product_id);

  let matchedTier = null;
  for (const tier of effectiveTiers) {
    const minQ = Number(tier.min_qty);
    const maxQ = tier.max_qty == null ? Infinity : Number(tier.max_qty);
    if (qty >= minQ && qty <= maxQ) {
      if (!matchedTier || tier.discount_bps > matchedTier.discount_bps) {
        matchedTier = tier;
      }
    }
  }

  const discountBps = BigInt(matchedTier?.discount_bps ?? 0);
  // Apply volume discount to line material subtotal (standard industry practice)
  const discountPaise = (lineMaterialSubtotalPaise * discountBps + 5000n) / 10000n;
  const taxablePaise = subtotalPaise - discountPaise;

  const taxRateBps = BigInt(pricingRule.tax_rate_bps ?? 1800);
  const taxPaise = (taxablePaise * taxRateBps + 5000n) / 10000n;
  const totalPaise = taxablePaise + taxPaise;

  return {
    productId: product.id,
    widthMm: w,
    heightMm: h,
    areaSqCm: Number(((w * h) / 100).toFixed(2)),
    quantity: qty,
    unitPricePaise: Number(unitPricePaise),
    setupFeePaise: Number(setupFeePaise),
    subtotalPaise: Number(subtotalPaise),
    discountBps: Number(discountBps),
    discountLabel: matchedTier?.label || null,
    discountPaise: Number(discountPaise),
    taxablePaise: Number(taxablePaise),
    taxRateBps: Number(taxRateBps),
    taxPaise: Number(taxPaise),
    totalPaise: Number(totalPaise)
  };
}
