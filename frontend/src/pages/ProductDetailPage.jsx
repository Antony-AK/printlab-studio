import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, PenTool, ShoppingBag, Sparkles } from 'lucide-react';
import api from '../services/api';
import { formatPaise } from '../utils/currency';
import { useCart } from '../contexts/CartContext';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { addItem } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [widthMm, setWidthMm] = useState(100);
  const [heightMm, setHeightMm] = useState(100);
  const [quantity, setQuantity] = useState(50);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [pricing, setPricing] = useState(null);
  const [pricingError, setPricingError] = useState('');
  const [addedBanner, setAddedBanner] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.get(`/products/${slug}`)
      .then((res) => {
        const p = res.data.data;
        setProduct(p);
        setWidthMm(Number(p.default_width_mm));
        setHeightMm(Number(p.default_height_mm));
        setQuantity(Math.max(Number(p.min_order_qty), 50));

        // Preselect default options per group
        const defaults = {};
        for (const opt of p.product_options || []) {
          if (opt.is_default || !defaults[opt.option_group]) {
            defaults[opt.option_group] = opt.id;
          }
        }
        setSelectedOptions(defaults);
      })
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!product) return;
    const optionIds = Object.values(selectedOptions).filter(Boolean);
    setPricingError('');
    api.post('/pricing/calculate', {
      productId: product.id,
      widthMm: Number(widthMm),
      heightMm: Number(heightMm),
      quantity: Number(quantity),
      selectedOptionIds: optionIds
    })
      .then((res) => setPricing(res.data.data))
      .catch((err) => {
        setPricing(null);
        setPricingError(err.response?.data?.error?.message || 'Invalid configuration');
      });
  }, [product, widthMm, heightMm, quantity, selectedOptions]);

  if (loading) {
    return <div className="max-w-7xl mx-auto px-4 py-16 font-mono text-sm text-zinc-500">Loading configurator...</div>;
  }

  if (!product) {
    return <div className="max-w-7xl mx-auto px-4 py-16">Product not found.</div>;
  }

  // Group options by option_group
  const optionGroups = (product.product_options || []).reduce((acc, opt) => {
    if (!acc[opt.option_group]) acc[opt.option_group] = [];
    acc[opt.option_group].push(opt);
    return acc;
  }, {});

  const handleAddToCart = () => {
    if (!pricing) return;
    const selectedOptionIds = Object.values(selectedOptions).filter(Boolean);
    const selectedOptionLabels = (product.product_options || [])
      .filter((o) => selectedOptionIds.includes(o.id))
      .map((o) => `${o.option_group}: ${o.label}`);

    addItem({
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      imageUrl: product.image_url,
      widthMm: Number(widthMm),
      heightMm: Number(heightMm),
      quantity: Number(quantity),
      selectedOptionIds,
      selectedOptionLabels,
      pricing
    });
    setAddedBanner(true);
    setTimeout(() => setAddedBanner(false), 3000);
  };

  const handleCustomizeInStudio = () => {
    const selectedOptionIds = Object.values(selectedOptions).filter(Boolean);
    const params = new URLSearchParams({
      productId: product.id,
      widthMm: String(widthMm),
      heightMm: String(heightMm),
      quantity: String(quantity),
      ...(selectedOptionIds.length > 0 ? { options: selectedOptionIds.join(',') } : {})
    });
    navigate(`/studio?${params.toString()}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <Link to="/products" className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-600 hover:text-ink mb-6">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Catalog
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Product Visual & Specs */}
        <div className="lg:col-span-6 space-y-6">
          <div className="card-industrial overflow-hidden bg-charcoal-800 h-80 sm:h-96">
            {product.image_url && (
              <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
            )}
          </div>

          <div className="card-industrial p-6">
            <h3 className="font-mono text-xs uppercase tracking-widest text-amber-600 mb-3">
              Technical Specifications
            </h3>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-stone-warm p-3 rounded-sm border border-border">
                <dt className="text-xs font-mono text-zinc-500">Allowed Width</dt>
                <dd className="font-medium">{product.min_width_mm}–{product.max_width_mm} mm</dd>
              </div>
              <div className="bg-stone-warm p-3 rounded-sm border border-border">
                <dt className="text-xs font-mono text-zinc-500">Allowed Height</dt>
                <dd className="font-medium">{product.min_height_mm}–{product.max_height_mm} mm</dd>
              </div>
              <div className="bg-stone-warm p-3 rounded-sm border border-border">
                <dt className="text-xs font-mono text-zinc-500">Output Resolution</dt>
                <dd className="font-medium">{product.output_dpi} DPI</dd>
              </div>
              <div className="bg-stone-warm p-3 rounded-sm border border-border">
                <dt className="text-xs font-mono text-zinc-500">Bleed / Safe Zone</dt>
                <dd className="font-medium">{product.bleed_mm}mm / {product.safe_margin_mm}mm</dd>
              </div>
              {Object.entries(product.specifications || {}).map(([k, v]) => (
                <div key={k} className="bg-stone-warm p-3 rounded-sm border border-border col-span-2 sm:col-span-1">
                  <dt className="text-xs font-mono text-zinc-500 capitalize">{k.replace(/_/g, ' ')}</dt>
                  <dd className="font-medium">{String(v)}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Volume Discount Tiers */}
          {product.discount_tiers?.length > 0 && (
            <div className="card-industrial p-6">
              <h3 className="font-mono text-xs uppercase tracking-widest text-amber-600 mb-3">
                Volume Discount Tiers
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {product.discount_tiers.map((tier) => (
                  <div key={tier.id} className="p-3 bg-stone-warm border border-border rounded-sm text-center">
                    <div className="font-mono text-xs text-zinc-500">
                      {tier.min_qty}{tier.max_qty ? `–${tier.max_qty}` : '+'} units
                    </div>
                    <div className="font-display font-bold text-base text-ink mt-1">
                      {(tier.discount_bps / 100).toFixed(0)}% OFF
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Dynamic Configurator & Real-Time Pricing */}
        <div className="lg:col-span-6">
          <div className="card-industrial p-6 sm:p-8">
            <span className="font-mono text-xs uppercase tracking-widest text-amber-600">
              {product.category?.name}
            </span>
            <h1 className="text-3xl font-display font-bold mt-1 mb-3">{product.name}</h1>
            <p className="text-sm text-zinc-600 mb-6">{product.description}</p>

            {/* Dimensions & Quantity */}
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div>
                <label className="label-industrial">Width (mm)</label>
                <input
                  type="number"
                  min={product.min_width_mm}
                  max={product.max_width_mm}
                  value={widthMm}
                  onChange={(e) => setWidthMm(e.target.value)}
                  className="input-industrial font-mono"
                />
              </div>
              <div>
                <label className="label-industrial">Height (mm)</label>
                <input
                  type="number"
                  min={product.min_height_mm}
                  max={product.max_height_mm}
                  value={heightMm}
                  onChange={(e) => setHeightMm(e.target.value)}
                  className="input-industrial font-mono"
                />
              </div>
              <div>
                <label className="label-industrial">Quantity</label>
                <input
                  type="number"
                  min={product.min_order_qty}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="input-industrial font-mono"
                />
              </div>
            </div>

            {/* Dynamic Option Groups */}
            <div className="space-y-5 mb-8">
              {Object.entries(optionGroups).map(([groupName, opts]) => (
                <div key={groupName}>
                  <label className="label-industrial">{groupName.replace(/_/g, ' ')}</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {opts.map((opt) => {
                      const isSelected = selectedOptions[groupName] === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedOptions((prev) => ({ ...prev, [groupName]: opt.id }))}
                          className={`text-left px-3.5 py-2.5 rounded-sm border text-sm transition-colors flex items-center justify-between ${
                            isSelected ? 'border-ink bg-ink text-stone-warm' : 'border-border bg-white text-ink hover:border-ink'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {opt.rate_multiplier_bps !== 10000 && (
                            <span className={`font-mono text-xs ${isSelected ? 'text-amber-400' : 'text-zinc-500'}`}>
                              {((opt.rate_multiplier_bps - 10000) / 100).toFixed(0)}%
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Live Server-Calculated Price Breakdown */}
            <div className="bg-ink text-stone-warm p-6 rounded-sm mb-6">
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono text-xs uppercase tracking-widest text-amber-500">
                  Live Server Pricing
                </span>
                {pricing?.discountLabel && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-600 text-white font-mono text-[10px] uppercase rounded-sm">
                    <Sparkles className="w-3 h-3" /> {pricing.discountLabel}
                  </span>
                )}
              </div>

              {pricingError ? (
                <div className="text-sm text-amber-400 font-mono">{pricingError}</div>
              ) : pricing ? (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-zinc-300">
                    <span>Unit Price ({pricing.areaSqCm} cm²)</span>
                    <span className="font-mono">{formatPaise(pricing.unitPricePaise)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Quantity</span>
                    <span className="font-mono">{pricing.quantity} units</span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Prepress Setup Fee</span>
                    <span className="font-mono">{formatPaise(pricing.setupFeePaise)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Subtotal</span>
                    <span className="font-mono">{formatPaise(pricing.subtotalPaise)}</span>
                  </div>
                  {pricing.discountPaise > 0 && (
                    <div className="flex justify-between text-amber-400">
                      <span>Volume Discount ({(pricing.discountBps / 100).toFixed(0)}%)</span>
                      <span className="font-mono">-{formatPaise(pricing.discountPaise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-300">
                    <span>GST ({(pricing.taxRateBps / 100).toFixed(0)}%)</span>
                    <span className="font-mono">{formatPaise(pricing.taxPaise)}</span>
                  </div>
                  <div className="pt-3 mt-3 border-t border-charcoal-600 flex justify-between items-baseline">
                    <span className="font-display font-bold text-base">Final Total</span>
                    <span className="font-mono text-2xl font-bold text-amber-500">
                      {formatPaise(pricing.totalPaise)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-sm font-mono text-zinc-400">Calculating...</div>
              )}
            </div>

            {addedBanner && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm rounded-sm flex items-center justify-between">
                <span className="flex items-center gap-2"><Check className="w-4 h-4" /> Added to cart!</span>
                <Link to="/cart" className="font-mono text-xs underline">View Cart</Link>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCustomizeInStudio}
                className="btn-secondary w-full"
              >
                <PenTool className="w-4 h-4 text-amber-600" />
                Customize in Studio
              </button>
              <button
                type="button"
                disabled={!pricing}
                onClick={handleAddToCart}
                className="btn-accent w-full"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
