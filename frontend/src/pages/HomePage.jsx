import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { ArrowRight } from 'lucide-react';
import api from '../services/api';
import heroA from '../images/hero-press.jpg';
import heroB from '../images/hero-vinyl.jpg';
import heroC from '../images/hero-laser.jpg';
import pressFloor from '../images/press-floor.jpg';

gsap.registerPlugin(ScrollTrigger, useGSAP);

/* ---------------------------------------------------------------
   MEDIA: drop your own photos in /public/images with these names.
   Until they exist, a striped placeholder with the file name shows.
   Suggested shots: a press running, vinyl sheets, a laser cutting
   acrylic, and a wide shot of the production floor.
---------------------------------------------------------------- */
const MEDIA = {
  heroA: heroA,
  heroB: heroB,
  heroC: heroC,
  reveal: pressFloor
};

const STATEMENT =
  'Design inside the real bleed. Approve every proof online. Only then does a single sheet hit the press.';

const MATERIALS = ['Stickers', 'Number boards', 'Die-cut decals', 'Laser-cut acrylic', 'CNC signage', 'Banners'];

const STEPS = [
  { n: '01', title: 'Configure specs', desc: 'Exact width, height, substrate, lamination and quantity, with instant server-verified pricing.' },
  { n: '02', title: 'Design or upload', desc: 'Work in the Fabric.js studio with live bleed and safe-zone guides, or upload PDF, SVG, PNG or AI files.' },
  { n: '03', title: 'Approve the proof', desc: 'Review versioned prepress proofs (V1, V2...) and approve or request changes before press.' },
  { n: '04', title: 'Precision production', desc: '300–600 DPI print-ready files unlock only after approval, so nothing prints by mistake.' }
];

// One distinct illustration per step.
const MONO = { fontFamily: 'monospace' };
const VISUALS = [
  <>
    <rect x="50" y="36" width="100" height="120" fill="none" stroke="#f59e0b" strokeWidth="2" />
    <path d="M50 172h100M50 166v12M150 166v12M172 36v120M166 36h12M166 156h12" stroke="#a1a1aa" />
    <text x="100" y="190" textAnchor="middle" fill="#a1a1aa" fontSize="9" style={MONO}>210 mm</text>
    <text x="186" y="96" textAnchor="middle" fill="#a1a1aa" fontSize="9" transform="rotate(90 186 96)" style={MONO}>297 mm</text>
    <text x="100" y="102" textAnchor="middle" fill="#f59e0b" fontSize="12" style={MONO}>qty 500</text>
  </>,
  <>
    <rect x="30" y="30" width="140" height="140" fill="rgba(245,158,11,.25)" stroke="#fb7185" strokeDasharray="4 3" />
    <rect x="40" y="40" width="120" height="120" fill="#f59e0b" />
    <rect x="58" y="58" width="84" height="84" fill="none" stroke="#18181b" strokeDasharray="3 3" />
    <circle cx="100" cy="88" r="17" fill="#18181b" />
    <rect x="74" y="114" width="52" height="6" fill="#18181b" />
    <rect x="84" y="126" width="32" height="4" fill="#18181b" />
  </>,
  <>
    <rect x="62" y="44" width="92" height="120" fill="#27272a" stroke="#3f3f46" />
    <rect x="46" y="32" width="92" height="120" fill="#3f3f46" stroke="#52525b" />
    <text x="54" y="46" fill="#a1a1aa" fontSize="9" style={MONO}>V2</text>
    <rect x="58" y="60" width="68" height="44" fill="#52525b" />
    <g transform="rotate(-10 92 124)">
      <rect x="44" y="108" width="96" height="30" fill="none" stroke="#f59e0b" strokeWidth="3" />
      <text x="92" y="130" textAnchor="middle" fill="#f59e0b" fontSize="16" fontWeight="700">APPROVED</text>
    </g>
  </>,
  <>
    {['#06b6d4', '#d946ef', '#facc15', '#e4e4e7'].map((c, i) => (
      <circle key={c} cx={52 + i * 32} cy="96" r="15" fill={c} opacity=".9" />
    ))}
    <circle cx="100" cy="40" r="10" fill="none" stroke="#a1a1aa" />
    <path d="M100 26v28M86 40h28" stroke="#a1a1aa" />
    <text x="100" y="152" textAnchor="middle" fill="#f59e0b" fontSize="22" fontWeight="700" style={MONO}>600 DPI</text>
  </>
];

const STATS = [
  { big: '300–600', label: 'DPI print and laser output' },
  { big: 100, suffix: '%', label: 'Proof-gated production' },
  { big: 6, label: 'Production divisions' },
  { big: 'CSV', label: 'One PDF per athlete or SKU' }
];

const QUOTES = [
  { quote: 'Uploading a 450-rider CSV and getting individual print-ready MTB number boards saved our race crew two full days.', author: 'Rohan M. (sample testimonial)', org: 'Western Ghats Enduro Series' },
  { quote: 'The die-cut polymeric vinyl stickers survived an entire monsoon season on our rental fleet without edge lift.', author: 'Ananya K. (sample testimonial)', org: 'Trailhead Mobility' },
  { quote: 'Proof versioning made agency sign-off effortless. Every revision was tracked and locked before production.', author: 'Vikram S. (sample testimonial)', org: 'Monolith Industrial Design' }
];

const CARD_STYLES = [
  'bg-ink text-stone-warm',
  'bg-amber-500 text-ink',
  'bg-surface border border-border text-ink'
];

const GRID_BG = {
  backgroundImage:
    'linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)',
  backgroundSize: '24px 24px'
};

/* ----------------------------- helpers ----------------------------- */

function SplitWords({ text }) {
  return text.split(' ').map((w, i) => (
    <span key={i} aria-hidden="true" className="inline-block overflow-hidden align-bottom pb-[0.12em] -mb-[0.12em] mr-[0.25em]">
      <span className="word-inner inline-block will-change-transform">{w}</span>
    </span>
  ));
}

function SplitHeading({ text, className = '' }) {
  return (
    <h2 aria-label={text} className={`split-heading ${className}`}>
      <SplitWords text={text} />
    </h2>
  );
}

// Image with a striped placeholder if the file is missing.
function Media({ src, label, className = '', ...rest }) {
  const [ok, setOk] = useState(Boolean(src));
  return (
    <div className={`overflow-hidden bg-charcoal-800 ${className}`} {...rest}>
      {ok ? (
        <img src={src} alt="" loading="lazy" onError={() => setOk(false)} className="h-full w-full object-cover" />
      ) : (
        <div
          className="flex h-full w-full items-end p-3 font-mono text-xs text-zinc-500"
          style={{ backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,.06) 0 1px, transparent 1px 12px)' }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (t) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, []);
}

/* ------------------------------ page ------------------------------- */

export default function HomePage() {
  useSmoothScroll();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const root = useRef(null);
  const divisionsRef = useRef(null);
  const revealRef = useRef(null);
  const processRef = useRef(null);

  useEffect(() => {
    api.get('/products/categories')
      .then((res) => setCategories(res.data.data || []))
      .catch(() => setCategories([]))
      .finally(() => setLoading(false));
  }, []);

  /* Effect 1: everything that does not pin */
  useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const hero = q('.hero')[0];
        const heroScrub = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };

        // Hero entrance, then scroll-linked drift.
        gsap
          .timeline({ defaults: { ease: 'power4.out' } })
          .from(q('.hero-title .word-inner'), { yPercent: 115, duration: 1.2, stagger: 0.08 })
          .from(q('.hero-card'), { opacity: 0, scale: 0.85, duration: 1, stagger: 0.12 }, '-=0.9')
          .from(q('.hero-fade'), { opacity: 0, y: 20, duration: 0.7, stagger: 0.1 }, '-=0.6');

        q('.hero-line').forEach((el, i) =>
          gsap.to(el, { xPercent: i % 2 ? 9 : -9, ease: 'none', scrollTrigger: heroScrub })
        );
        q('.hero-card').forEach((el) =>
          gsap.to(el, { y: -Number(el.dataset.speed) * 320, ease: 'none', scrollTrigger: heroScrub })
        );

        // Statement: words light up as you scroll.
        const words = q('.scrub-word');
        gsap.set(words, { opacity: 0.2 });
        gsap.to(words, {
          opacity: 1,
          stagger: 0.12,
          ease: 'none',
          scrollTrigger: { trigger: q('.statement')[0], start: 'top 75%', end: 'bottom 55%', scrub: true }
        });

        // Marquee that speeds up with scroll velocity.
        const marquee = gsap.to(q('.marquee-track'), { xPercent: -50, duration: 36, ease: 'none', repeat: -1 });
        ScrollTrigger.create({
          onUpdate: (self) => {
            marquee.timeScale(1 + Math.min(Math.abs(self.getVelocity()) / 500, 6));
            gsap.to(marquee, { timeScale: 1, duration: 0.8, overwrite: true });
          }
        });

        // Stats: rule draws in, text rises, numbers count up.
        q('.stat-row').forEach((row) => {
          const st = () => ({ trigger: row, start: 'top 85%' });
          gsap.from(row.querySelector('.stat-rule'), { scaleX: 0, transformOrigin: '0 50%', duration: 1.2, ease: 'power3.out', scrollTrigger: st() });
          gsap.from(row.querySelectorAll('.stat-fade'), { opacity: 0, y: 30, duration: 0.8, stagger: 0.1, ease: 'power3.out', scrollTrigger: st() });
          const el = row.querySelector('[data-count]');
          if (!el) return;
          const end = Number(el.dataset.count);
          const suffix = el.dataset.suffix || '';
          const o = { v: 0 };
          el.textContent = `0${suffix}`;
          gsap.to(o, {
            v: end,
            duration: 1.6,
            ease: 'power2.out',
            scrollTrigger: { ...st(), once: true },
            onUpdate: () => { el.textContent = `${Math.round(o.v)}${suffix}`; }
          });
        });

        q('.split-heading').forEach((h) =>
          gsap.from(h.querySelectorAll('.word-inner'), {
            yPercent: 115,
            duration: 0.9,
            stagger: 0.05,
            ease: 'power4.out',
            scrollTrigger: { trigger: h, start: 'top 85%' }
          })
        );

        // Testimonials: each card shrinks and dims as the next one stacks over it.
        const cards = q('.t-card');
        cards.forEach((card, i) => {
          if (i === cards.length - 1) return;
          gsap
            .timeline({ scrollTrigger: { trigger: cards[i + 1], start: 'top 90%', end: 'top 25%', scrub: true } })
            .to(card, { scale: 0.94, transformOrigin: '50% 0%', ease: 'none' }, 0)
            .to(card.querySelector('.t-dim'), { opacity: 0.45, ease: 'none' }, 0);
        });
      });

      return () => mm.revert();
    },
    { scope: root }
  );

  /* Effect 2: pinned sections, rebuilt when the categories load */
  useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        // 1. Divisions: vertical scroll drives a horizontal track.
        const track = q('.div-track')[0];
        const bar = q('.div-bar')[0];
        const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
        gsap.set(bar, { scaleX: 0, transformOrigin: '0 50%' });
        gsap
          .timeline({
            defaults: { ease: 'none' },
            scrollTrigger: { trigger: divisionsRef.current, refreshPriority: 1, start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true }
          })
          .to(track, { x: () => -dist() }, 0)
          .to(bar, { scaleX: 1 }, 0);

        // 2. Image grows from a small frame to full screen.
        const frame = q('.reveal-frame')[0];
        const words = q('.reveal-text .word-inner');
        // fromTo (not set + to): browsers shorten inset() when read back, which
        // made GSAP tween mismatched numbers and the frame jumped at the start.
        gsap
          .timeline({
            scrollTrigger: { trigger: revealRef.current, refreshPriority: 1, start: 'top top', end: '+=160%', pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true }
          })
          .fromTo(frame, { clipPath: 'inset(24% 34% 24% 34% round 16px)' }, { clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none', duration: 1 }, 0)
          .fromTo(q('.reveal-img'), { scale: 1.4 }, { scale: 1, ease: 'none', duration: 1 }, 0)
          .fromTo(words, { yPercent: 115 }, { yPercent: 0, stagger: 0.08, duration: 0.5, ease: 'power3.out' }, 0.8)
          .to({}, { duration: 0.4 });

        // 3. Process: steps light up while a different visual fades in for each.
        const steps = q('.proc-step');
        const visuals = q('.pv');
        gsap.set(steps, { opacity: 0.25 });
        gsap.set(steps[0], { opacity: 1 });
        gsap.set(visuals, { opacity: 0 });
        gsap.set(visuals[0], { opacity: 1 });
        gsap.set(q('.proc-line'), { scaleY: 0, transformOrigin: '50% 0' });
        const tl = gsap.timeline({
          scrollTrigger: { trigger: processRef.current, refreshPriority: 1, start: 'top top', end: '+=300%', pin: true, scrub: true, anticipatePin: 1, invalidateOnRefresh: true }
        });
        tl.to(q('.proc-line'), { scaleY: 1, duration: 3, ease: 'none' }, 0);
        for (let i = 1; i < steps.length; i += 1) {
          tl.to(steps[i - 1], { opacity: 0.25, duration: 0.3 }, i)
            .to(steps[i], { opacity: 1, duration: 0.3 }, i)
            .to(visuals[i - 1], { opacity: 0, scale: 0.94, duration: 0.3 }, i - 0.15)
            .fromTo(visuals[i], { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.3 }, i);
        }
        tl.to({}, { duration: 0.3 });
      });

      const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => {
        cancelAnimationFrame(raf);
        mm.revert();
      };
    },
    { scope: root, dependencies: [loading, categories.length], revertOnUpdate: true }
  );

  return (
    <div ref={root}>
      {/* ============================ Hero ============================ */}
      <section className="hero relative flex min-h-screen flex-col justify-between overflow-hidden bg-ink text-stone-warm">
        <Media src={MEDIA.heroA} label="hero-press.jpg" data-speed="0.35" className="hero-card absolute right-[6vw] top-[10vh] hidden aspect-[3/4] w-[20vw] md:block" />
        <Media src={MEDIA.heroB} label="hero-vinyl.jpg" data-speed="0.15" className="hero-card absolute bottom-[44vh] left-[54vw] hidden aspect-square w-[13vw] md:block" />
        <Media src={MEDIA.heroC} label="hero-laser.jpg" data-speed="0.55" className="hero-card absolute right-[22vw] top-[60vh] hidden aspect-[4/3] w-[16vw] md:block" />

        <h1
          aria-label="Precision print and fabrication"
          className="hero-title relative z-10 px-4 pt-[8vh] font-display text-[12vw] font-semibold uppercase leading-[0.86] tracking-tight sm:px-8"
        >
          <span className="hero-line block"><SplitWords text="Precision" /></span>
          <span className="hero-line block pl-[8vw] text-amber-500"><SplitWords text="print &" /></span>
          <span className="hero-line block"><SplitWords text="fabrication" /></span>
        </h1>

        <div className="relative z-10 mx-auto flex w-full  flex-col gap-6 px-4 pb-24 pt-10 sm:flex-row sm:items-end sm:justify-between sm:px-8">
          <p className="hero-fade max-w-md text-base leading-relaxed text-zinc-300 sm:text-lg">
            Configure custom dimensions, design inside live bleed boundaries, merge CSV variable data, and approve prepress proofs, all online.
          </p>
          <div className="hero-fade flex flex-wrap gap-4">
            <Link to="/products" className="btn-accent px-6 py-3">
              Explore catalog <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/studio" className="inline-flex items-center rounded-sm border border-charcoal-600 px-6 py-3 text-sm font-medium transition-colors hover:border-amber-500">
              Open design studio
            </Link>
          </div>
        </div>
      </section>

      {/* ========================== Statement ========================== */}
      <section className="statement bg-stone-warm px-4 py-32 sm:px-8 lg:py-48">
        <p className="mx-auto max-w-6xl font-display text-2xl font-bold leading-[1.2] sm:text-4xl lg:text-5xl">
          {STATEMENT.split(' ').map((w, i) => (
            <span key={i} className="scrub-word">{w} </span>
          ))}
        </p>
      </section>

      {/* ============================ Marquee ============================ */}
      <section className="overflow-hidden border-y border-charcoal-700 bg-ink py-6" aria-label="What we make">
        <div className="marquee-track flex w-max">
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center gap-10 pr-10">
              {MATERIALS.map((m) => (
                <li key={m} className="flex items-center gap-10 whitespace-nowrap font-display text-6xl font-bold uppercase lg:text-8xl" style={{ color: 'transparent', WebkitTextStroke: '1px rgba(255,255,255,.4)' }}>
                  {m}
                  <span className="h-4 w-4 bg-amber-500" />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </section>

      {/* ================== Divisions (horizontal scroll) ================== */}
      <section ref={divisionsRef} className="overflow-hidden bg-stone-warm">
        <div className="flex flex-col justify-center py-16 lg:min-h-screen">
          <div className="mx-auto mb-10 flex w-full max-w-7xl flex-col justify-between gap-4 px-4 sm:flex-row sm:items-end sm:px-6 lg:px-8">
            <SplitHeading text="Six production lines" className="font-display text-4xl font-bold lg:text-7xl" />
            <Link to="/divisions" className="inline-flex items-center gap-1 text-sm font-medium hover:text-amber-600">
              View all specifications <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="overflow-x-auto pb-4 lg:overflow-visible lg:pb-0">
            <div className="div-track flex w-max gap-5 px-4 sm:px-6 lg:px-[max(2rem,calc((100vw-80rem)/2+2rem))]">
              {loading && [1, 2, 3, 4, 5, 6].map((n) => <div key={n} className="h-[62vh] w-[78vw] shrink-0 animate-pulse bg-zinc-200/60 sm:w-[30rem]" />)}
              {!loading && categories.length === 0 && (
                <p className="w-[80vw] p-8 text-sm text-zinc-600 sm:w-[28rem]">Connect Supabase and run the seed migrations to load the 6 product divisions.</p>
              )}
              {!loading &&
                categories.map((cat) => (
                  <Link key={cat.id} to={`/products?category=${cat.slug}`} className="group relative block h-[62vh] w-[78vw] shrink-0 overflow-hidden sm:w-[30rem]">
                    <Media src={cat.hero_image_url} label={cat.slug} className="absolute inset-0 transition-transform duration-700 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/20 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-6 text-stone-warm">
                      <span className="font-mono text-xs text-amber-400">0{cat.display_order}</span>
                      <h3 className="mt-1 font-display text-3xl font-bold">{cat.name}</h3>
                      <p className="mt-2 line-clamp-2 max-w-sm text-sm text-zinc-300">{cat.description}</p>
                      <span className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-amber-400">
                        Configure and price <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </Link>
                ))}
            </div>
          </div>

          <div className="mx-auto mt-8 hidden w-full max-w-7xl px-8 lg:block">
            <div className="h-px bg-border"><div className="div-bar h-px bg-amber-500" /></div>
          </div>
        </div>
      </section>

      {/* ================== Image reveal (pinned, scrubbed) ================== */}
      <section ref={revealRef} className="relative h-screen overflow-hidden ">
        <div className="reveal-frame absolute inset-0">
          <Media src={MEDIA.reveal} label="press-floor.jpg" className="reveal-img absolute inset-0" />
          <div className="absolute inset-0 bg-ink/50" />
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center">
            <h2 aria-label="Nothing prints until you approve." className="reveal-text max-w-5xl font-display text-5xl font-bold leading-none text-stone-warm sm:text-7xl lg:text-8xl">
              <SplitWords text="Nothing prints until you approve." />
            </h2>
          </div>
        </div>
      </section>

      {/* ================== Process (pinned, scrubbed) ================== */}
      <section ref={processRef} className="bg-ink text-stone-warm">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-20 sm:px-6 lg:min-h-screen lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <SplitHeading text="From spec to press-ready" className="mb-10 font-display text-4xl font-bold lg:text-6xl" />
            <div className="relative pl-8">
              <div className="absolute bottom-2 left-0 top-2 w-px bg-charcoal-600"><div className="proc-line h-full w-px bg-amber-500" /></div>
              <ol className="space-y-8">
                {STEPS.map((s) => (
                  <li key={s.n} className="proc-step">
                    <div className="flex items-baseline gap-4">
                      <span className="font-mono text-sm text-amber-500">{s.n}</span>
                      <h3 className="font-display text-xl font-bold lg:text-3xl">{s.title}</h3>
                    </div>
                    <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-400">{s.desc}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="hidden lg:col-span-5 lg:block">
            <div className="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-sm border border-charcoal-600 bg-charcoal-800" style={GRID_BG}>
              {VISUALS.map((v, i) => (
                <div key={i} className="pv absolute inset-0">
                  <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={STEPS[i].title}>{v}</svg>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================== Stats + testimonials ================== */}
      <section className="bg-stone-warm">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
          <SplitHeading text="Built to hold up on press" className="mb-12 max-w-3xl font-display text-4xl font-bold lg:text-7xl" />

          <div className="border-b border-ink">
            {STATS.map((s) => (
              <div key={s.label} className="stat-row group relative overflow-hidden">
                <div className="stat-rule absolute inset-x-0 top-0 h-px bg-ink" />
                <div className="absolute inset-0 origin-left scale-x-0 bg-amber-500 transition-transform duration-500 ease-out group-hover:scale-x-100" />
                <div className="relative grid grid-cols-12 items-baseline gap-4 px-2 py-8 lg:px-6 lg:py-12">
                  <p className="stat-fade col-span-12 text-sm text-zinc-600 transition-colors group-hover:text-ink lg:col-span-4">{s.label}</p>
                  <p className="stat-fade col-span-12 font-display text-6xl font-bold leading-none lg:col-span-8 lg:text-right lg:text-9xl">
                    {typeof s.big === 'number' ? <span data-count={s.big} data-suffix={s.suffix || ''}>{s.big}{s.suffix}</span> : s.big}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mb-10 mt-28 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <SplitHeading text="What teams say" className="font-display text-4xl font-bold lg:text-6xl" />
            <p className="text-xs text-zinc-500">Sample content</p>
          </div>

          <div className="pb-8">
            {QUOTES.map((t, i) => (
              <figure
                key={t.author}
                className={`t-card sticky mb-[16vh] flex min-h-[24rem] flex-col justify-between overflow-hidden rounded-sm p-6 last:mb-0 sm:p-10 lg:min-h-[30rem] lg:p-14 ${CARD_STYLES[i]}`}
                style={{ top: `${6 + i * 1.25}rem` }}
              >
                <span className="relative font-mono text-xs opacity-70">0{i + 1} / 0{QUOTES.length}</span>
                <blockquote className="relative max-w-4xl font-display text-2xl font-bold leading-snug lg:text-5xl">&ldquo;{t.quote}&rdquo;</blockquote>
                <figcaption className="relative text-sm">
                  <strong className="block">{t.author}</strong>
                  <span className="opacity-70">{t.org}</span>
                </figcaption>
                <div className="t-dim pointer-events-none absolute inset-0 bg-black opacity-0" />
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ============================ CTA ============================ */}
      <section className="bg-amber-500 text-ink">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <Link to="/products" className="group flex items-center justify-between gap-6 border-b-2 border-ink pb-6 font-display text-[13vw] font-bold leading-none">
            <span>Start a run</span>
            <ArrowRight className="h-[10vw] w-[10vw] transition-transform duration-500 group-hover:translate-x-4" />
          </Link>
          <div className="mt-8 flex flex-wrap gap-6 text-sm font-medium">
            <Link to="/studio" className="underline underline-offset-4">Open the design studio</Link>
            <Link to="/divisions" className="underline underline-offset-4">Browse all specifications</Link>
          </div>
        </div>
      </section>
    </div>
  );
}