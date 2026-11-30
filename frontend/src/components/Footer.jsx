import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-ink text-stone-warm border-t border-charcoal-700 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 bg-amber-600 text-ink flex items-center justify-center rounded-sm">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base tracking-tight">DIGITAL HEROES</span>
          </div>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Boutique industrial web-to-print studio delivering precision vinyl stickers, Tyvek race bibs, MTB boards, stamps, trophies, and CNC laser-cut work.
          </p>
        </div>

        <div>
          <h4 className="font-mono text-xs uppercase tracking-widest text-amber-500 mb-4">Six Divisions</h4>
          <ul className="space-y-2 text-sm text-zinc-300">
            <li><Link to="/products?category=labels-stickers" className="hover:text-white">Labels &amp; Stickers</Link></li>
            <li><Link to="/products?category=race-event-numbers" className="hover:text-white">Race &amp; Event Numbers</Link></li>
            <li><Link to="/products?category=mtb-boards" className="hover:text-white">MTB Boards</Link></li>
            <li><Link to="/products?category=stamps" className="hover:text-white">Stamps</Link></li>
            <li><Link to="/products?category=trophies" className="hover:text-white">Trophies</Link></li>
            <li><Link to="/products?category=laser-cut-work" className="hover:text-white">Laser-Cut Work</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-mono text-xs uppercase tracking-widest text-amber-500 mb-4">Platform</h4>
          <ul className="space-y-2 text-sm text-zinc-300">
            <li><Link to="/studio" className="hover:text-white">Design Studio (Fabric.js)</Link></li>
            <li><Link to="/divisions" className="hover:text-white">Product Specifications</Link></li>
            <li><Link to="/dashboard" className="hover:text-white">Customer Portal</Link></li>
            <li><Link to="/about" className="hover:text-white">Contact &amp; Prepress</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="font-mono text-xs uppercase tracking-widest text-amber-500 mb-4">Production Lab</h4>
          <p className="text-sm text-zinc-300 mb-2">Unit 14, Industrial Print District</p>
          <p className="text-sm text-zinc-400 mb-2">Bengaluru, KA 560058</p>
          <p className="text-sm font-mono text-zinc-300">prepress@digitalheroes.print</p>
        </div>
      </div>

      <div className="border-t border-charcoal-700 py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row justify-between items-center text-xs text-zinc-500 gap-2">
          <span>&copy; {new Date().getFullYear()} Digital Heroes Web-to-Print. All rights reserved.</span>
          <span className="font-mono">ISO-9001 Prepress Workflow • 300–600 DPI Output</span>
        </div>
      </div>
    </footer>
  );
}
