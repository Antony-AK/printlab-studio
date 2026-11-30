import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers } from 'lucide-react';
import api from '../services/api';
import PageHero from '../components/PageHero';

/** Reveals its children once, the first time they scroll into view */
function Reveal({ children }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`dp-reveal ${shown ? 'dp-shown' : ''}`}>
      {children}
    </div>
  );
}

export default function DivisionsPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/products/categories')
      .then((res) => setCategories(res.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <style>{`
        @keyframes dp-shimmer {
          from { background-position: -500px 0; }
          to   { background-position: 500px 0; }
        }
        .dp-shimmer {
          background-color: #ECEDEF;
          background-image: linear-gradient(90deg, transparent, rgba(255,255,255,.65), transparent);
          background-size: 500px 100%;
          background-repeat: no-repeat;
          animation: dp-shimmer 1.4s infinite linear;
        }
        .dp-reveal .dp-img {
          clip-path: inset(0 100% 0 0);
          transition: clip-path .9s cubic-bezier(.7,0,.2,1);
        }
        .dp-reveal .dp-text {
          opacity: 0;
          transform: translateY(16px);
          transition: opacity .6s ease .3s, transform .6s cubic-bezier(.2,.8,.2,1) .3s;
        }
        .dp-shown .dp-img  { clip-path: inset(0 0 0 0); }
        .dp-shown .dp-text { opacity: 1; transform: none; }
        @media (prefers-reduced-motion: reduce) {
          .dp-shimmer { animation: none; }
          .dp-reveal .dp-img  { clip-path: none; transition: none; }
          .dp-reveal .dp-text { opacity: 1; transform: none; transition: none; }
        }
      `}</style>

      <PageHero
        title="Six specialized print & fabrication lines"
        description="Every division uses configurable, database-driven dimensions, substrate multipliers and its own prepress tolerances."
        chip={loading ? 'Production divisions' : `${categories.length} production divisions`}
        ChipIcon={Layers}
      />

      <div className="mt-8">
        {loading ? (
          <div className="space-y-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="grid grid-cols-1 md:grid-cols-12 rounded-3xl border border-zinc-200 bg-white overflow-hidden">
                <div className="dp-shimmer md:col-span-5 h-60 md:h-72" />
                <div className="md:col-span-7 p-8 space-y-4">
                  <div className="dp-shimmer h-7 w-1/2 rounded-lg" />
                  <div className="dp-shimmer h-4 w-full rounded-lg" />
                  <div className="dp-shimmer h-4 w-5/6 rounded-lg" />
                  <div className="dp-shimmer h-11 w-48 rounded-xl mt-6" />
                </div>
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 py-16 px-6 text-center">
            <p className="text-lg font-semibold text-zinc-900">No divisions yet</p>
            <p className="text-sm text-zinc-500 mt-1">Add product categories and they will show up here.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {categories.map((cat, i) => (
              <Reveal key={cat.id}>
                <article className="group grid grid-cols-1 md:grid-cols-12 rounded-3xl border border-zinc-200 bg-white overflow-hidden transition-shadow duration-300 hover:shadow-xl hover:shadow-zinc-900/10">
                  <div
                    className={`dp-img relative md:col-span-5 h-60 md:h-auto md:min-h-[300px] bg-[#141416] overflow-hidden ${
                      i % 2 === 1 ? 'md:order-2' : ''
                    }`}
                  >
                    {cat.hero_image_url && (
                      <div className=' h-72'>
                      <img
                        src={cat.hero_image_url}
                        alt={cat.name}
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                      /></div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <div className="absolute left-6 bottom-5 text-white">
                      <span className="block text-xs text-white/80">Division</span>
                      <span className="block font-display font-bold text-6xl leading-none">
                        0{cat.display_order}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`dp-text md:col-span-7 p-8 md:p-10 flex flex-col justify-between gap-8 ${
                      i % 2 === 1 ? 'md:order-1' : ''
                    }`}
                  >
                    <div>
                      <h2 className="text-3xl font-display font-bold text-zinc-900">{cat.name}</h2>
                      <p className="text-zinc-600 leading-relaxed mt-3 max-w-xl">{cat.description}</p>
                    </div>
                    <div>
                      <Link
                        to={`/products?category=${cat.slug}`}
                        className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#141416] text-white text-sm font-medium transition-colors hover:bg-amber-500 hover:text-[#141416] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                      >
                        Browse {cat.name}
                        <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                      </Link>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        )}
      </div>

      {!loading && categories.length > 0 && (
        <div className="mt-10 rounded-3xl bg-zinc-100 px-6 sm:px-10 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-lg font-display font-bold text-zinc-900">Not sure which line fits?</p>
            <p className="text-sm text-zinc-600 mt-1">See every product in one place and filter from there.</p>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-zinc-300 bg-white text-sm font-medium text-zinc-900 transition-colors hover:border-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
          >
            View all products <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </div>
  );
}