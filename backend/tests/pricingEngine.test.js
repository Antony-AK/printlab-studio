import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateItemPricing } from '../src/services/pricingEngine.js';

const sampleProduct = {
  id: '22222222-2222-2222-2222-222222222201',
  name: 'Custom Die-Cut Vinyl Stickers',
  default_width_mm: 80,
  default_height_mm: 80,
  min_width_mm: 25,
  max_width_mm: 600,
  min_height_mm: 25,
  max_height_mm: 600,
  min_order_qty: 25
};

const sampleRule = {
  formula_type: 'area_plus_setup',
  base_rate_paise: 25, // ₹0.25 per cm²
  setup_fee_paise: 15000, // ₹150
  min_unit_price_paise: 400, // ₹4.00
  tax_rate_bps: 1800 // 18%
};

const sampleTiers = [
  { product_id: null, min_qty: 1, max_qty: 49, discount_bps: 0, label: 'Standard' },
  { product_id: null, min_qty: 50, max_qty: 99, discount_bps: 500, label: '5% Off' },
  { product_id: null, min_qty: 100, max_qty: 499, discount_bps: 1000, label: '10% Off' },
  { product_id: null, min_qty: 500, max_qty: null, discount_bps: 1500, label: '15% Off' }
];

describe('Pricing Engine (Integer Paise)', () => {
  it('calculates area_plus_setup pricing accurately with no discount for qty 25', () => {
    // 80mm x 80mm = 64 cm² * 25 paise = 1600 paise/unit
    // 25 * 1600 = 40000 + 15000 setup = 55000 subtotal
    // 18% tax of 55000 = 9900 -> total 64900
    const res = calculateItemPricing({
      product: sampleProduct,
      pricingRule: sampleRule,
      discountTiers: sampleTiers,
      widthMm: 80,
      heightMm: 80,
      quantity: 25
    });

    assert.equal(res.unitPricePaise, 1600);
    assert.equal(res.setupFeePaise, 15000);
    assert.equal(res.subtotalPaise, 55000);
    assert.equal(res.discountPaise, 0);
    assert.equal(res.taxPaise, 9900);
    assert.equal(res.totalPaise, 64900);
  });

  it('applies 10% volume discount for qty 100 and material multiplier', () => {
    // 100mm x 100mm = 100 cm² * 25 paise * 1.15x = 2875 paise/unit
    const res = calculateItemPricing({
      product: sampleProduct,
      pricingRule: sampleRule,
      selectedOptions: [{ rate_multiplier_bps: 11500, flat_addon_paise: 0 }],
      discountTiers: sampleTiers,
      widthMm: 100,
      heightMm: 100,
      quantity: 100
    });

    assert.equal(res.unitPricePaise, 2875);
    assert.equal(res.discountBps, 1000);
    // 100 * 2875 = 287500; 10% discount = 28750
    assert.equal(res.discountPaise, 28750);
    // subtotal = 287500 + 15000 = 302500; taxable = 273750; tax 18% = 49275; total = 323025
    assert.equal(res.taxablePaise, 273750);
    assert.equal(res.taxPaise, 49275);
    assert.equal(res.totalPaise, 323025);
  });

  it('rejects quantity below min_order_qty', () => {
    assert.throws(() =>
      calculateItemPricing({
        product: sampleProduct,
        pricingRule: sampleRule,
        discountTiers: sampleTiers,
        widthMm: 80,
        heightMm: 80,
        quantity: 10
      })
    );
  });

  it('rejects out-of-bounds dimensions', () => {
    assert.throws(() =>
      calculateItemPricing({
        product: sampleProduct,
        pricingRule: sampleRule,
        discountTiers: sampleTiers,
        widthMm: 10,
        heightMm: 80,
        quantity: 25
      })
    );
  });
});
