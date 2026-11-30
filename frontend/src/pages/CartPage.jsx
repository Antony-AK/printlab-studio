import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { formatPaise } from '../utils/currency';

export default function CartPage() {
  const { items, removeItem, totals } = useCart();
  const navigate = useNavigate();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <h1 className="text-3xl font-display font-bold mb-8">Production Cart</h1>

      {items.length === 0 ? (
        <div className="card-industrial p-12 text-center">
          <ShoppingBag className="w-10 h-10 text-zinc-400 mx-auto mb-3" />
          <h2 className="text-xl font-display font-bold mb-2">Your cart is empty</h2>
          <p className="text-sm text-zinc-600 mb-6">Configure a product or create custom artwork in the Design Studio.</p>
          <Link to="/products" className="btn-primary text-xs">Browse Products</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => (
              <div key={item.cartItemId} className="card-industrial p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 bg-charcoal-800 rounded-sm overflow-hidden shrink-0">
                    {item.imageUrl && <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />}
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg">{item.productName}</h3>
                    <div className="font-mono text-xs text-zinc-600 mt-1">
                      {item.widthMm}×{item.heightMm}mm • {item.quantity} units
                    </div>
                    {item.selectedOptionLabels?.length > 0 && (
                      <div className="text-xs text-zinc-500 mt-1">
                        {item.selectedOptionLabels.join(' • ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-5 self-end sm:self-center">
                  <div className="text-right">
                    <div className="font-mono text-base font-bold">{formatPaise(item.pricing?.totalPaise)}</div>
                    <div className="font-mono text-[11px] text-zinc-500">incl. GST</div>
                  </div>
                  <button
                    onClick={() => removeItem(item.cartItemId)}
                    className="p-2 text-zinc-500 hover:text-red-600 border border-border rounded-sm"
                    title="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4">
            <div className="bg-ink text-stone-warm p-6 rounded-sm">
              <h2 className="font-mono text-xs uppercase tracking-widest text-amber-500 mb-4">Order Summary</h2>
              <div className="space-y-2.5 text-sm">
                <div className="flex justify-between text-zinc-300">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatPaise(totals.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between text-amber-400">
                  <span>Volume Discounts</span>
                  <span className="font-mono">-{formatPaise(totals.discountPaise)}</span>
                </div>
                <div className="flex justify-between text-zinc-300">
                  <span>Estimated GST</span>
                  <span className="font-mono">{formatPaise(totals.taxPaise)}</span>
                </div>
                <div className="pt-3 mt-3 border-t border-charcoal-600 flex justify-between items-baseline">
                  <span className="font-display font-bold">Total</span>
                  <span className="font-mono text-2xl font-bold text-amber-500">{formatPaise(totals.totalPaise)}</span>
                </div>
              </div>
              <button
                onClick={() => navigate('/checkout')}
                className="btn-accent w-full mt-6"
              >
                Proceed to Checkout <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] font-mono text-zinc-400 mt-3 text-center">
                Prices are independently re-verified by the server at checkout.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
