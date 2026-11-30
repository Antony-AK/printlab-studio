import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Layers, ShoppingBag, Menu, X, User, ShieldCheck, LogOut, PenTool } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { items } = useCart();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${isActive ? 'text-amber-600' : 'text-ink hover:text-amber-600'}`;

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-ink text-amber-500 flex items-center justify-center rounded-sm">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <span className="font-display font-bold text-base tracking-tight text-ink block leading-none">
              DIGITAL HEROES
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
              Print Lab &amp; Studio
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-7">
          <NavLink to="/divisions" className={navLinkClass}>Divisions</NavLink>
          <NavLink to="/products" className={navLinkClass}>Catalog</NavLink>
          <NavLink to="/studio" className={navLinkClass}>Design Studio</NavLink>
          <NavLink to="/about" className={navLinkClass}>About &amp; Specs</NavLink>
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <Link
            to="/cart"
            className="relative inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-ink hover:text-amber-600 border border-border rounded-sm bg-white"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Cart</span>
            {items.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-mono bg-amber-600 text-white rounded-sm">
                {items.length}
              </span>
            )}
          </Link>

          {user ? (
            <div className="flex items-center gap-2">
              {user.role === 'admin' ? (
                <Link to="/admin" className="btn-accent py-2 px-3.5 text-xs">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin Lab
                </Link>
              ) : (
                <Link to="/dashboard" className="btn-primary py-2 px-3.5 text-xs">
                  <User className="w-3.5 h-3.5" />
                  Dashboard
                </Link>
              )}
              <button
                onClick={handleLogout}
                className="p-2 border border-border rounded-sm hover:border-ink text-zinc-600 hover:text-ink"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login" className="btn-secondary py-2 px-3.5 text-xs">Sign In</Link>
              <Link to="/register" className="btn-primary py-2 px-3.5 text-xs">Create Account</Link>
            </div>
          )}
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden p-2 border border-border rounded-sm"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-surface px-4 py-4 space-y-3">
          <Link to="/divisions" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm font-medium">Divisions</Link>
          <Link to="/products" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm font-medium">Catalog</Link>
          <Link to="/studio" onClick={() => setMobileOpen(false)} className="flex items-center gap-2 py-1.5 text-sm font-medium">
            <PenTool className="w-4 h-4 text-amber-600" /> Design Studio
          </Link>
          <Link to="/about" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm font-medium">About &amp; Specs</Link>
          <Link to="/cart" onClick={() => setMobileOpen(false)} className="block py-1.5 text-sm font-medium">
            Cart ({items.length})
          </Link>
          <div className="pt-2 border-t border-border flex gap-2">
            {user ? (
              <>
                <Link
                  to={user.role === 'admin' ? '/admin' : '/dashboard'}
                  onClick={() => setMobileOpen(false)}
                  className="btn-primary flex-1 text-xs"
                >
                  {user.role === 'admin' ? 'Admin Lab' : 'Dashboard'}
                </Link>
                <button onClick={handleLogout} className="btn-secondary text-xs">Sign Out</button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary flex-1 text-xs">Sign In</Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary flex-1 text-xs">Register</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
