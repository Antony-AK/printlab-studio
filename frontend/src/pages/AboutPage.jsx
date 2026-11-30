import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { ArrowRight, Check, Copy, Mail, MapPin, Phone, Plus, Printer, RotateCw } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger, useGSAP);

// Drop photos in /public/images with these names. A striped placeholder shows until they exist.
const MEDIA = {
  labA: '/images/lab-floor.jpg',
  labB: '/images/lab-laser.jpg'
};

const PRINCIPLES = [
  { n: '01', title: 'Proof before press', text: 'Nothing goes to production until you approve a versioned digital proof. Every revision is tracked and locked.' },
  { n: '02', title: 'Real guides, not guesses', text: 'Bleed, trim and safe zones in the studio match the press, so what you see is what gets cut.' },
  { n: '03', title: 'Built for runs, not one-offs', text: 'CSV merge turns one design into hundreds of unique files, one per rider, athlete or SKU.' },
  { n: '04', title: 'Priced on the server', text: 'Pricing is verified server-side with volume tiers applied automatically, so the quote you see is the quote you pay.' }
];

const CHECKS = [
  'Resolution 300–600 DPI',
  'Bleed added (3 mm, 4 mm for MTB boards)',
  'SVG artwork sanitized',
  'Crop marks and production metadata generated',
  'Proof approved before production'
];

const FAQS = [
  { q: 'Which file formats can I upload?', a: 'PNG, SVG, PDF and Adobe Illustrator (.ai). SVG files are automatically sanitized on upload.' },
  { q: 'How much bleed do I need?', a: 'Standard bleed is 3 mm, and MTB boards use 4 mm. Extend backgrounds to the bleed line so no white edge shows after cutting.' },
  { q: 'Where should I keep text and logos?', a: 'Keep them 4 to 10 mm inside the trim line. The studio shows live guides so you can check as you design.' },
  { q: 'When do my print-ready files unlock?', a: 'Only after you approve the digital proof. Every version (V1, V2...) is tracked, so nothing prints by mistake.' },
  { q: 'Can I print a batch with different names or numbers?', a: 'Yes. Upload a CSV and the batch engine generates one PDF per athlete or SKU.' }
];

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const MM = 5; // diagram scale: pixels per millimetre

const MODES = {
  standard: { label: 'Standard print', bleed: 3 },
  mtb: { label: 'MTB board', bleed: 4 }
};

const FORMATS = ['PNG', 'SVG (auto-sanitized)', 'PDF', 'Adobe Illustrator (.ai)'];

const ADDRESS = 'Unit 14, Industrial Print District, Bengaluru 560058';

const CONTACTS = [
  {
    icon: MapPin,
    label: 'Address',
    value: ADDRESS,
    href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`,
    external: true
  },
  { icon: Mail, label: 'Email', value: 'prepress@digitalheroes.print', href: 'mailto:prepress@digitalheroes.print' },
  { icon: Phone, label: 'Phone', value: '+91 80 4120 9900', href: 'tel:+918041209900' }
];

/* ------------------------------------------------------------------ */
/* Small building blocks                                               */
/* ------------------------------------------------------------------ */

// Wraps every word so GSAP can slide it up from behind a mask.
function SplitWords({ text }) {
  return text.split(' ').map((word, i) => (
    <span
      key={i}
      aria-hidden="true"
      className="inline-block overflow-hidden align-bottom pb-[0.12em] -mb-[0.12em] mr-[0.25em]"
    >
      <span className="word-inner inline-block will-change-transform">{word}</span>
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

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  const ref = useRef(null);
  const timer = useRef();

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(true);
    gsap.fromTo(ref.current, { scale: 0.9 }, { scale: 1, duration: 0.4, ease: 'back.out(3)' });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      ref={ref}
      type="button"
      onClick={copy}
      aria-label={`Copy ${label.toLowerCase()}`}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-border px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-amber-600" /> : <Copy className="h-3.5 w-3.5" />}
      <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Interactive bleed / safe-zone explorer                              */
/* ------------------------------------------------------------------ */

function BleedExplorer() {
  const [mode, setMode] = useState('standard');
  const [safe, setSafe] = useState(4);
  const [marks, setMarks] = useState(true);
  const ref = useRef(null);
  const bleed = MODES[mode].bleed;

  // GSAP owns these offsets after mount; React never re-applies them
  // because this object never changes.
  const initial = useRef({
    bleed: { top: -3 * MM, left: -3 * MM, right: -3 * MM, bottom: -3 * MM },
    safe: { top: 4 * MM, left: 4 * MM, right: 4 * MM, bottom: 4 * MM }
  }).current;

  const duration = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.5);

  useGSAP(
    () => {
      const q = gsap.utils.selector(ref);
      const d = bleed * MM;
      gsap.to(q('.d-bleed'), { top: -d, left: -d, right: -d, bottom: -d, duration: duration(), ease: 'power3.out', overwrite: 'auto' });
    },
    { scope: ref, dependencies: [bleed] }
  );

  useGSAP(
    () => {
      const q = gsap.utils.selector(ref);
      const d = safe * MM;
      gsap.to(q('.d-safe'), { top: d, left: d, right: d, bottom: d, duration: duration(), ease: 'power3.out', overwrite: 'auto' });
    },
    { scope: ref, dependencies: [safe] }
  );

  useGSAP(
    () => {
      const q = gsap.utils.selector(ref);
      gsap.to(q('.d-marks'), { opacity: marks ? 1 : 0, duration: duration(), overwrite: 'auto' });
    },
    { scope: ref, dependencies: [marks] }
  );

  return (
    <div ref={ref} className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
      {/* Controls */}
      <div className="lg:col-span-5">
        <div className="mb-8">
          <p className="mb-2 text-sm font-medium text-ink">Print type</p>
          <div role="group" aria-label="Print type" className="inline-flex rounded-sm border border-border p-1">
            {Object.entries(MODES).map(([key, m]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => setMode(key)}
                className={`rounded-sm px-4 py-2 text-sm font-medium transition-colors ${
                  mode === key ? 'bg-ink text-stone-warm' : 'text-zinc-600 hover:text-ink'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-zinc-600">
            Standard bleed is 3 mm. MTB boards get 4 mm. Extend your background to the dashed red line so no white edge shows after cutting.
          </p>
        </div>

        <div className="mb-8">
          <div className="mb-2 flex items-baseline justify-between">
            <label htmlFor="safe-margin" className="text-sm font-medium text-ink">Safe text margin</label>
            <span className="font-mono text-sm text-ink">{safe} mm</span>
          </div>
          <input
            id="safe-margin"
            type="range"
            min="4"
            max="10"
            step="1"
            value={safe}
            onChange={(e) => setSafe(Number(e.target.value))}
            className="w-full accent-amber-500"
          />
          <div className="mt-1 flex justify-between font-mono text-xs text-zinc-500">
            <span>4 mm</span>
            <span>10 mm</span>
          </div>
          <p className="mt-3 text-sm text-zinc-600">
            Keep text and logos 4 to 10 mm inside the trim line. The further in, the safer against cutting drift.
          </p>
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={marks}
            onChange={(e) => setMarks(e.target.checked)}
            className="mt-1 h-4 w-4 accent-amber-500"
          />
          <span>
            <span className="block text-sm font-medium text-ink">Show crop marks</span>
            <span className="block text-sm text-zinc-600">Crop marks and production metadata are generated automatically for every order.</span>
          </span>
        </label>
      </div>

      {/* Diagram */}
      <div className="lg:col-span-7">
        <div
          role="img"
          aria-label={`Diagram showing a ${bleed} mm bleed outside the trim line and a ${safe} mm safe margin inside it`}
          className="flex justify-center rounded-sm border border-charcoal-600 bg-ink p-12"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)',
            backgroundSize: '24px 24px'
          }}
        >
          <div className="relative h-[230px] w-[180px]">
            {/* Bleed */}
            <div className="d-bleed absolute border border-dashed border-rose-400/80 bg-amber-500/30" style={initial.bleed}>
              <span className="absolute -top-2.5 left-2 bg-ink px-1.5 font-mono text-[10px] text-rose-300">Bleed {bleed} mm</span>
            </div>

            {/* Trim */}
            <div className="absolute inset-0 border border-zinc-100/80 bg-amber-500">
              <span className="absolute -bottom-2.5 right-2 bg-ink px-1.5 font-mono text-[10px] text-zinc-200">Trim</span>
            </div>

            {/* Safe */}
            <div className="d-safe absolute border border-dashed border-ink/70" style={initial.safe}>
              <span className="absolute -top-2.5 left-2 bg-ink px-1.5 font-mono text-[10px] text-amber-400">Safe {safe} mm</span>
            </div>

            {/* Artwork */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-ink">
              <span className="font-display text-4xl font-bold leading-none">214</span>
              <span className="mt-1 font-mono text-[10px]">Enduro</span>
            </div>

            {/* Crop marks */}
            <div className="d-marks pointer-events-none absolute inset-0">
              {[
                ['left', 'top'],
                ['right', 'top'],
                ['left', 'bottom'],
                ['right', 'bottom']
              ].map(([h, v]) => (
                <span key={`${h}-${v}`}>
                  <span className="absolute h-px w-3 bg-zinc-400" style={{ [h]: -40, [v]: 0 }} />
                  <span className="absolute h-3 w-px bg-zinc-400" style={{ [h]: 0, [v]: -40 }} />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Media, preflight checker, FAQ                                       */
/* ------------------------------------------------------------------ */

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

function Preflight() {
  const ref = useRef(null);
  const tl = useRef(null);
  const [status, setStatus] = useState('idle');

  useGSAP(
    () => {
      const q = gsap.utils.selector(ref);
      const rows = q('.pf-row');
      const ticks = q('.pf-tick');
      const t = gsap.timeline({ paused: true, onStart: () => setStatus('running'), onComplete: () => setStatus('done') });
      rows.forEach((row, i) => {
        t.fromTo(row, { opacity: 0.3 }, { opacity: 1, duration: 0.3 }, i * 0.7).fromTo(
          ticks[i],
          { scale: 0 },
          { scale: 1, duration: 0.4, ease: 'back.out(3)' },
          i * 0.7 + 0.25
        );
      });
      t.fromTo(q('.pf-bar'), { scaleX: 0 }, { scaleX: 1, ease: 'none', duration: rows.length * 0.7 }, 0);
      tl.current = t;

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        t.progress(1);
        setStatus('done');
        return undefined;
      }
      const st = ScrollTrigger.create({ trigger: ref.current, start: 'top 70%', once: true, onEnter: () => t.play() });
      return () => st.kill();
    },
    { scope: ref }
  );

  const replay = () => {
    setStatus('running');
    tl.current?.restart();
  };

  return (
    <div ref={ref} className="rounded-sm border border-charcoal-600 bg-charcoal-800 p-6 sm:p-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <span className="font-mono text-xs text-zinc-400">preflight / order-file.pdf</span>
        <button
          type="button"
          onClick={replay}
          className="inline-flex items-center gap-1.5 rounded-sm border border-charcoal-600 px-3 py-1.5 text-xs font-medium text-stone-warm transition-colors hover:border-amber-500"
        >
          <RotateCw className="h-3.5 w-3.5" /> Run again
        </button>
      </div>
      <div className="mb-2 h-1 w-full bg-charcoal-700">
        <div className="pf-bar h-1 w-full origin-left bg-amber-500" />
      </div>
      <ul>
        {CHECKS.map((c) => (
          <li key={c} className="pf-row flex items-center gap-4 border-b border-charcoal-700 py-4 last:border-0">
            <span className="pf-tick flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-ink">
              <Check className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm text-zinc-200">{c}</span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="mt-6 font-mono text-sm text-amber-400">
        {{ idle: 'Waiting for file', running: 'Running checks...', done: 'Ready for press' }[status]}
      </p>
    </div>
  );
}

function FaqItem({ id, q, a, open, onToggle }) {
  const panel = useRef(null);

  useGSAP(
    () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      gsap.to(panel.current, { height: open ? 'auto' : 0, duration: reduce ? 0 : 0.5, ease: 'power3.inOut', onComplete: () => ScrollTrigger.refresh() });
    },
    { dependencies: [open], scope: panel }
  );

  return (
    <li className="border-b border-ink">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="group flex w-full items-center justify-between gap-6 py-6 text-left"
        >
          <span className="font-display text-xl font-bold transition-colors group-hover:text-amber-600 lg:text-3xl">{q}</span>
          <Plus className={`h-6 w-6 shrink-0 transition-transform duration-500 ${open ? 'rotate-45 text-amber-600' : ''}`} />
        </button>
      </h3>
      <div ref={panel} id={id} role="region" className="h-0 overflow-hidden">
        <p className="max-w-2xl pb-6 text-zinc-600">{a}</p>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Smooth scroll (Lenis driven by the GSAP ticker)                     */
/* ------------------------------------------------------------------ */

function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
    };
  }, []);
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function AboutPage() {
  useSmoothScroll();

  const root = useRef(null);
  const [openFaq, setOpenFaq] = useState(0);

  useGSAP(
    () => {
      const q = gsap.utils.selector(root);
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Page-load moment.
        gsap
          .timeline({ defaults: { ease: 'power4.out' } })
          .from(q('.about-title .word-inner'), { yPercent: 115, duration: 1.1, stagger: 0.07 })
          .from(q('.about-fade'), { opacity: 0, y: 20, duration: 0.8 }, '-=0.6');

        // Title lines drift in opposite directions while you scroll off the hero.
        q('.about-line').forEach((el, i) =>
          gsap.to(el, {
            xPercent: i % 2 ? 8 : -8,
            ease: 'none',
            scrollTrigger: { trigger: q('.about-hero')[0], start: 'top top', end: 'bottom top', scrub: true }
          })
        );

        // Outlined DPI watermark drifts sideways as you scroll past the hero.
        gsap.to(q('.about-watermark'), {
          xPercent: -18,
          ease: 'none',
          scrollTrigger: { trigger: q('.about-hero')[0], start: 'top top', end: 'bottom top', scrub: true }
        });

        // Section headings.
        q('.split-heading').forEach((h) => {
          gsap.from(h.querySelectorAll('.word-inner'), {
            yPercent: 115,
            duration: 0.9,
            stagger: 0.05,
            ease: 'power4.out',
            scrollTrigger: { trigger: h, start: 'top 85%' }
          });
        });

        // Chips and contact rows stagger in.
        q('[data-stagger]').forEach((group) => {
          gsap.from(group.children, {
            opacity: 0,
            y: 24,
            duration: 0.7,
            stagger: 0.09,
            ease: 'power3.out',
            scrollTrigger: { trigger: group, start: 'top 88%' }
          });
        });

        // Diagram card wipes open when it arrives.
        gsap.fromTo(
          q('.explorer-wrap'),
          { clipPath: 'inset(8% 0% 0% 0%)', opacity: 0 },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            opacity: 1,
            duration: 1,
            ease: 'power3.out',
            scrollTrigger: { trigger: q('.explorer-wrap')[0], start: 'top 85%' }
          }
        );

        // Principles: the one in view lights up.
        const items = q('.principle');
        gsap.set(items, { opacity: 0.25 });
        items.forEach((li) =>
          ScrollTrigger.create({
            trigger: li,
            start: 'top 60%',
            end: 'bottom 60%',
            onToggle: (self) => gsap.to(li, { opacity: self.isActive ? 1 : 0.25, duration: 0.4, overwrite: 'auto' })
          })
        );

        // Lab photos: wipe open, then drift at different speeds.
        q('.lab-img').forEach((el) => {
          gsap.fromTo(
            el,
            { clipPath: 'inset(100% 0% 0% 0%)' },
            { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } }
          );
          gsap.to(el, {
            y: -Number(el.dataset.speed) * 260,
            ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
          });
        });
      });

      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <div ref={root}>
      {/* ============================== Hero ============================== */}
      <section className="about-hero relative overflow-hidden bg-ink text-stone-warm">
        <div
          aria-hidden="true"
          className="about-watermark pointer-events-none absolute bottom-[-0.12em] left-0 select-none whitespace-nowrap font-display text-[22vw] font-bold leading-none"
          style={{ color: 'transparent', WebkitTextStroke: '1px rgba(255,255,255,0.12)' }}
        >
          300–600 DPI
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-22">
          <h1
            aria-label="Industrial print engineering"
            className="about-title mb-8 font-display text-[11vw] font-bold uppercase leading-[0.88] tracking-tight"
          >
            <span className="about-line block"><SplitWords text="Industrial" /></span>
            <span className="about-line block pl-[6vw] text-amber-500"><SplitWords text="print" /></span>
            <span className="about-line block"><SplitWords text="engineering" /></span>
          </h1>
          <p className="about-fade max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
            Digital Heroes bridges browser-based custom artwork creation with automated 300–600 DPI prepress generation, variable-data CSV merging, and strict proof-gated production.
          </p>
        </div>
      </section>

      {/* ============================== Principles ============================== */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-40">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-32">
              <SplitHeading text="How we think about print" className="font-display text-4xl font-bold lg:text-6xl" />
              <p className="mt-6 max-w-sm text-zinc-600">Four rules we build every part of the platform around.</p>
            </div>
          </div>
          <ol className="lg:col-span-7">
            {PRINCIPLES.map((p) => (
              <li key={p.n} className="principle border-t border-ink py-12 lg:py-20">
                <span className="font-mono text-sm text-amber-600">{p.n}</span>
                <h3 className="mt-3 font-display text-3xl font-bold lg:text-5xl">{p.title}</h3>
                <p className="mt-4 max-w-xl text-zinc-600">{p.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ====================== File & bleed guidelines ====================== */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <SplitHeading text="File and bleed guidelines" className="mb-4 max-w-2xl font-display text-3xl font-bold lg:text-5xl" />
        <p className="mb-8 max-w-2xl text-zinc-600">Try the settings below to see how bleed, trim and safe margin work together on a real print.</p>

        <div className="mb-12 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <Printer className="h-5 w-5 text-amber-600" />
            Supported uploads
          </span>
          <ul data-stagger className="flex flex-wrap gap-2">
            {FORMATS.map((f) => (
              <li
                key={f}
                className="rounded-sm border border-border bg-surface px-3 py-1.5 font-mono text-xs text-ink transition-colors hover:border-amber-500"
              >
                {f}
              </li>
            ))}
          </ul>
        </div>

        <div className="explorer-wrap card-industrial p-6 sm:p-10">
          <BleedExplorer />
        </div>
      </section>

      {/* ============================== Preflight ============================== */}
      <section className="bg-ink text-stone-warm">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-40">
          <div className="lg:col-span-5">
            <SplitHeading text="Preflight, automated" className="mb-6 font-display text-4xl font-bold lg:text-6xl" />
            <p className="max-w-md text-zinc-400">Every upload is checked and prepared for press before it reaches a proof, so problems are caught early.</p>
          </div>
          <div className="lg:col-span-7">
            <Preflight />
          </div>
        </div>
      </section>

      {/* ============================== Production lab ============================== */}
      <section className="overflow-hidden bg-stone-warm">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8 lg:py-40">
          <div className="grid grid-cols-12 gap-4 lg:gap-8">
            <SplitHeading text="Where files become product" className="col-span-12 font-display text-4xl font-bold lg:col-span-7 lg:text-7xl" />
            <p className="col-span-12 self-end text-zinc-600 lg:col-span-4 lg:col-start-9">
              Our production lab in Bengaluru runs the presses and cutters behind every order, so the proof you approve is exactly what we make.
            </p>
          </div>
          <div className="mt-16 grid grid-cols-12 items-start gap-4 lg:gap-8">
            <Media src={MEDIA.labA} label="lab-floor.jpg" data-speed="0.1" className="lab-img col-span-7 aspect-[4/5]" />
            <Media src={MEDIA.labB} label="lab-laser.jpg" data-speed="0.3" className="lab-img col-span-5 mt-16 aspect-square lg:mt-48" />
          </div>
        </div>
      </section>

      {/* ============================== FAQ ============================== */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-32">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <SplitHeading text="Questions, answered" className="font-display text-4xl font-bold lg:text-6xl" />
          </div>
          <ul data-stagger className="border-t border-ink lg:col-span-8">
            {FAQS.map((f, i) => (
              <FaqItem key={f.q} id={`faq-${i}`} q={f.q} a={f.a} open={openFaq === i} onToggle={() => setOpenFaq(openFaq === i ? -1 : i)} />
            ))}
          </ul>
        </div>
      </section>

      {/* ============================== Contact ============================== */}
      <section className="border-t border-border bg-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-28">
          <div className="lg:col-span-5">
            <SplitHeading text="Contact the production lab" className="mb-4 font-display text-3xl font-bold lg:text-4xl" />
            <p className="max-w-md text-zinc-600">Questions about files, bleed or a proof? Reach the prepress team directly.</p>
          </div>

          <ul data-stagger className="card-industrial divide-y divide-border lg:col-span-7">
            {CONTACTS.map((c) => (
              <li key={c.label} className="flex items-center gap-4 p-5 sm:p-6">
                <c.icon className="h-5 w-5 shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-zinc-500">{c.label}</p>
                  <a
                    href={c.href}
                    className="break-words text-sm font-medium text-ink transition-colors hover:text-amber-600"
                    {...(c.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    {c.value}
                  </a>
                </div>
                <CopyButton text={c.value} label={c.label} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ============================== Closing CTA ============================== */}
      <section className="bg-amber-500 text-ink">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 py-16 sm:px-6 lg:flex-row lg:items-end lg:px-8 lg:py-24">
          <SplitHeading text="Check your artwork against the guides." className="max-w-2xl font-display text-3xl font-bold leading-[1.05] lg:text-5xl" />
          <div className="flex flex-wrap gap-4">
            <Link to="/studio" className="inline-flex items-center gap-2 rounded-sm bg-ink px-6 py-3 text-sm font-medium text-stone-warm">
              Open design studio
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/products" className="inline-flex items-center gap-2 rounded-sm border border-ink px-6 py-3 text-sm font-medium">
              Explore catalog
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}