/**
 * Shared page banner. Save as src/components/PageHero.jsx
 *
 * The design borrows from the print world: amber crop marks frame the banner
 * and a registration mark draws itself on the right. It plays once on load.
 */
export default function PageHero({ title, description, chip, ChipIcon, children }) {
  return (
    <section className="ph-root relative overflow-hidden rounded-3xl bg-[#141416] text-white px-6 sm:px-10 py-12 sm:py-16">
      <style>{`
        @keyframes ph-mark-in {
          from { opacity: 0; transform: translate(var(--dx), var(--dy)); }
          to   { opacity: .9; transform: none; }
        }
        @keyframes ph-draw {
          from { stroke-dashoffset: 1; }
          to   { stroke-dashoffset: 0; }
        }
        @keyframes ph-rise {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: none; }
        }
        .ph-mark {
          position: absolute; width: 22px; height: 22px; border-color: #F59E0B;
          animation: ph-mark-in .8s cubic-bezier(.2,.8,.2,1) both;
        }
        .ph-tl { top: 16px; left: 16px;   border-top: 2px solid; border-left: 2px solid;   --dx: 14px;  --dy: 14px; }
        .ph-tr { top: 16px; right: 16px;  border-top: 2px solid; border-right: 2px solid;  --dx: -14px; --dy: 14px; }
        .ph-bl { bottom: 16px; left: 16px;  border-bottom: 2px solid; border-left: 2px solid;  --dx: 14px;  --dy: -14px; }
        .ph-br { bottom: 16px; right: 16px; border-bottom: 2px solid; border-right: 2px solid; --dx: -14px; --dy: -14px; }
        .ph-reg path, .ph-reg circle {
          stroke-dasharray: 1; stroke-dashoffset: 1;
          animation: ph-draw 1.5s .3s cubic-bezier(.6,0,.2,1) forwards;
        }
        .ph-rise { animation: ph-rise .7s cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) {
          .ph-mark, .ph-rise { animation: none; opacity: 1; }
          .ph-reg path, .ph-reg circle { animation: none; stroke-dashoffset: 0; }
        }
      `}</style>

      <span className="ph-mark ph-tl" aria-hidden="true" />
      <span className="ph-mark ph-tr" aria-hidden="true" />
      <span className="ph-mark ph-bl" aria-hidden="true" />
      <span className="ph-mark ph-br" aria-hidden="true" />

      <svg
        className="ph-reg hidden md:block absolute right-12 top-1/2 -translate-y-1/2 opacity-50"
        width="180"
        height="180"
        viewBox="0 0 180 180"
        fill="none"
        stroke="#F59E0B"
        strokeWidth="1.5"
        aria-hidden="true"
      >
        <circle cx="90" cy="90" r="46" pathLength="1" />
        <circle cx="90" cy="90" r="22" pathLength="1" />
        <path d="M90 10 V170" pathLength="1" />
        <path d="M10 90 H170" pathLength="1" />
      </svg>

      <div className="relative max-w-2xl">
        {chip && (
          <span
            className="ph-rise inline-flex items-center gap-2 h-8 px-3 rounded-full bg-white/10 text-sm text-zinc-200 mb-5"
            style={{ animationDelay: '0ms' }}
          >
            {ChipIcon && <ChipIcon className="w-4 h-4 text-amber-400" />}
            {chip}
          </span>
        )}
        <h1
          className="ph-rise font-display font-bold text-4xl sm:text-5xl leading-[1.05] tracking-tight"
          style={{ animationDelay: '80ms' }}
        >
          {title}
        </h1>
        {description && (
          <p
            className="ph-rise mt-4 text-zinc-300 leading-relaxed max-w-xl"
            style={{ animationDelay: '160ms' }}
          >
            {description}
          </p>
        )}
        {children && (
          <div className="ph-rise mt-8" style={{ animationDelay: '240ms' }}>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
