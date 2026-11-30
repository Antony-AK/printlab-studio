import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, FileSpreadsheet, Search, SlidersHorizontal, X } from 'lucide-react';
import api from '../services/api';
import PageHero from '../components/PageHero';

const pill = (active) =>
  [
    'h-9 px-4 rounded-full text-sm font-medium border transition-colors',
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2',
    active
      ? 'bg-[#141416] text-white border-[#141416]'
      : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
  ].join(' ');

function Spec({ label, value }) {
  return (
    <div className="rounded-xl bg-zinc-50 border border-zinc-100 px-3 py-2.5">
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div className="text-sm font-medium text-zinc-900 mt-0.5">{value}</div>
    </div>
  );
}

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') || 'all';
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/products/categories'),
      api.get('/products', { params: activeCategory !== 'all' ? { categorySlug: activeCategory } : {} })
    ])
      .then(([catRes, prodRes]) => {
        setCategories(catRes.data.data || []);
        setProducts(prodRes.data.data || []);
      })
      .finally(() => setLoading(false));
  }, [activeCategory]);

  // Quick search inside the current category
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.short_description || ''} ${p.category?.name || ''}`.toLowerCase().includes(q)
    );
  }, [products, query]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <style>{`
        @keyframes pp-card-in {
          from { opacity: 0; transform: translateY(18px) scale(.98); }
          to   { opacity: 1; transform: none; }
        }
        @keyframes pp-shimmer {
          from { background-position: -400px 0; }
          to   { background-position: 400px 0; }
        }
        .pp-card-in { animation: pp-card-in .6s cubic-bezier(.2,.8,.2,1) both; }
        .pp-shimmer {
          background-color: #ECEDEF;
          background-image: linear-gradient(90deg, transparent, rgba(255,255,255,.65), transparent);
          background-size: 400px 100%;
          background-repeat: no-repeat;
          animation: pp-shimmer 1.4s infinite linear;
        }
        @media (prefers-reduced-motion: reduce) {
          .pp-card-in, .pp-shimmer { animation: none; }
        }
      `}</style>

      <PageHero
        title="Print & fabrication products"
        description="Pick a size, material and quantity. The price updates as you configure."
        chip="Custom sizes, materials and tier pricing"
        ChipIcon={SlidersHorizontal}
      />

      {/* Filter bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mt-8 mb-8">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Product categories">
          <button onClick={() => setSearchParams({})} className={pill(activeCategory === 'all')}>
            All divisions
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSearchParams({ category: cat.slug })}
              className={pill(activeCategory === cat.slug)}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {!loading && (
            <span className="text-sm text-zinc-500 whitespace-nowrap">
              {visible.length} {visible.length === 1 ? 'product' : 'products'}
            </span>
          )}
          <div className="relative w-full lg:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="w-full h-10 pl-9 pr-9 rounded-full border border-zinc-200 bg-white text-sm focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="rounded-3xl border border-zinc-200 bg-white overflow-hidden">
              <div className="pp-shimmer h-56" />
              <div className="p-6 space-y-3">
                <div className="pp-shimmer h-4 w-24 rounded-full" />
                <div className="pp-shimmer h-6 w-3/4 rounded-lg" />
                <div className="pp-shimmer h-4 w-full rounded-lg" />
                <div className="pp-shimmer h-20 w-full rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 py-16 px-6 text-center">
          <p className="text-lg font-semibold text-zinc-900">No products match yet</p>
          <p className="text-sm text-zinc-500 mt-1">
            Try another word, or switch back to all divisions.
          </p>
          {(query || activeCategory !== 'all') && (
            <button
              onClick={() => {
                setQuery('');
                setSearchParams({});
              }}
              className="mt-5 h-10 px-5 rounded-full bg-[#141416] text-white text-sm font-medium hover:bg-zinc-800 transition-colors"
            >
              Show all products
            </button>
          )}
        </div>
      ) : (
        <div key={activeCategory} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visible.map((product, i) => (
            <article
              key={product.id}
              style={{ animationDelay: `${Math.min(i, 8) * 70}ms` }}
              className="pp-card-in group flex flex-col rounded-3xl border border-zinc-200 bg-white overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-zinc-900/10"
            >
              <Link
                to={`/products/${product.slug}`}
                tabIndex={-1}
                aria-hidden="true"
                className="relative block h-56 bg-[#141416] overflow-hidden"
              >
                {product.image_url ? (
                  <img
                    src={product.image_url}
                    alt={product.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full grid place-items-center text-7xl font-display font-bold text-zinc-700">
                    {product.name?.[0]}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                {product.category?.name && (
                  <span className="absolute left-4 bottom-4 inline-flex items-center h-7 px-3 rounded-full bg-white/90 backdrop-blur text-xs font-medium text-zinc-900">
                    {product.category.name}
                  </span>
                )}
                {product.supports_csv && (
                  <span className="absolute top-4 right-4 inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-amber-500 text-[#141416] text-xs font-semibold">
                    <FileSpreadsheet className="w-3.5 h-3.5" /> CSV variable data
                  </span>
                )}
              </Link>

              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h2 className="text-xl font-display font-bold text-zinc-900">{product.name}</h2>
                  <p className="text-sm text-zinc-600 leading-relaxed mt-2 mb-5">{product.short_description}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Spec label="Default size" value={`${product.default_width_mm}×${product.default_height_mm} mm`} />
                    <Spec label="Minimum order" value={`${product.min_order_qty} units`} />
                    <Spec label="Print resolution" value={`${product.output_dpi} DPI`} />
                    <Spec label="Bleed" value={`${product.bleed_mm} mm`} />
                  </div>
                </div>
                <Link
                  to={`/products/${product.slug}`}
                  className="mt-6 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-[#141416] text-white text-sm font-medium transition-colors hover:bg-amber-500 hover:text-[#141416] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                >
                  Configure &amp; price
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}