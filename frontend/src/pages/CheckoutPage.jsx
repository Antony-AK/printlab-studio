import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, CreditCard, Lock, AlertCircle } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { formatPaise } from '../utils/currency';
import api from '../services/api';

const shippingSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  phone: z.string().min(6, 'Phone number is required'),
  line1: z.string().min(3, 'Address line 1 is required'),
  line2: z.string().optional(),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State is required'),
  postalCode: z.string().min(4, 'Postal code is required'),
  customerNotes: z.string().optional()
});

export default function CheckoutPage() {
  const { items, totals, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [pendingOrder, setPendingOrder] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(shippingSchema),
    defaultValues: {
      fullName: user?.full_name || '',
      phone: user?.phone || '',
      line1: user?.shipping_address?.line1 || '',
      city: user?.shipping_address?.city || '',
      state: user?.shipping_address?.state || '',
      postalCode: user?.shipping_address?.postalCode || ''
    }
  });

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-display font-bold mb-3">Sign In to Complete Checkout</h1>
        <p className="text-sm text-zinc-600 mb-6">Your cart items are saved. Sign in or create an account to place your order and track proofs.</p>
        <div className="flex justify-center gap-3">
          <Link to="/login" className="btn-primary">Sign In</Link>
          <Link to="/register" className="btn-secondary">Create Account</Link>
        </div>
      </div>
    );
  }

  if (items.length === 0 && !pendingOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-display font-bold mb-3">No items to checkout</h1>
        <Link to="/products" className="btn-primary">Browse Products</Link>
      </div>
    );
  }

  const onCreateOrder = async (formData) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        items: items.map((i) => ({
          productId: i.productId,
          designId: i.designId || null,
          widthMm: Number(i.widthMm),
          heightMm: Number(i.heightMm),
          quantity: Number(i.quantity),
          selectedOptionIds: i.selectedOptionIds || []
        })),
        shippingAddress: {
          fullName: formData.fullName,
          phone: formData.phone,
          line1: formData.line1,
          line2: formData.line2,
          city: formData.city,
          state: formData.state,
          postalCode: formData.postalCode,
          country: 'India'
        },
        customerNotes: formData.customerNotes
      };

      const res = await api.post('/orders', payload);
      setPendingOrder(res.data.data);
    } catch (err) {
      setErrorMsg(err.response?.data?.error?.message || 'Failed to create order');
    } finally {
      setSubmitting(false);
    }
  };

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handlePaymentConfirm = async () => {
    if (!pendingOrder) return;
    setSubmitting(true);
    setErrorMsg('');
    const { order, payment } = pendingOrder;

    try {
      if (payment.provider === 'razorpay') {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          throw new Error('Failed to load Razorpay Checkout SDK. Check network connection.');
        }

        const rzp = new window.Razorpay({
          key: payment.keyId,
          amount: payment.amountPaise,
          currency: payment.currency || 'INR',
          name: 'Digital Heroes Print Lab',
          description: `Order ${order.order_number}`,
          order_id: payment.providerOrderId,
          prefill: {
            name: user?.full_name || '',
            email: user?.email || '',
            contact: user?.phone || ''
          },
          handler: async (response) => {
            try {
              await api.post('/orders/verify-payment', {
                orderId: order.id,
                providerOrderId: response.razorpay_order_id,
                providerPaymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature
              });
              clearCart();
              navigate('/dashboard?payment=success');
            } catch (err) {
              setErrorMsg(err.response?.data?.error?.message || 'Payment signature verification failed');
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: async () => {
              await api.post(`/orders/${order.id}/payment-failed`, {
                providerOrderId: payment.providerOrderId,
                reason: 'Customer dismissed Razorpay checkout modal'
              }).catch(() => {});
              setErrorMsg('Payment cancelled. You can retry payment.');
              setSubmitting(false);
            }
          }
        });

        rzp.on('payment.failed', async (resp) => {
          await api.post(`/orders/${order.id}/payment-failed`, {
            providerOrderId: payment.providerOrderId,
            reason: resp?.error?.description || 'Razorpay payment failed'
          }).catch(() => {});
          setErrorMsg(resp?.error?.description || 'Payment failed. Please try again.');
          setSubmitting(false);
        });

        rzp.open();
        return;
      }

      // Development-only sandbox_test flow using server-issued HMAC signature
      const simulatedPaymentId = `sandbox_pay_${Date.now()}`;
      await api.post('/orders/verify-payment', {
        orderId: order.id,
        providerOrderId: payment.providerOrderId,
        providerPaymentId: simulatedPaymentId,
        signature: payment.sandboxAuthSignature
      });
      clearCart();
      navigate('/dashboard?payment=success');
    } catch (err) {
      setErrorMsg(err.message || err.response?.data?.error?.message || 'Payment verification failed');
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
      <h1 className="text-3xl font-display font-bold mb-8">Checkout &amp; Payment</h1>

      {errorMsg && (
        <div className="mb-6 p-4 bg-red-50 border border-red-300 text-red-800 text-sm rounded-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
        </div>
      )}

      {!pendingOrder ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form onSubmit={handleSubmit(onCreateOrder)} className="lg:col-span-7 card-industrial p-6 space-y-4">
            <h2 className="font-mono text-xs uppercase tracking-widest text-amber-600 mb-2">Delivery Details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label-industrial">Full Name</label>
                <input {...register('fullName')} className="input-industrial" />
                {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>}
              </div>
              <div>
                <label className="label-industrial">Phone</label>
                <input {...register('phone')} className="input-industrial" />
                {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>}
              </div>
            </div>

            <div>
              <label className="label-industrial">Address Line 1</label>
              <input {...register('line1')} className="input-industrial" />
              {errors.line1 && <p className="text-xs text-red-600 mt-1">{errors.line1.message}</p>}
            </div>

            <div>
              <label className="label-industrial">Address Line 2 (Optional)</label>
              <input {...register('line2')} className="input-industrial" />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="label-industrial">City</label>
                <input {...register('city')} className="input-industrial" />
                {errors.city && <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>}
              </div>
              <div>
                <label className="label-industrial">State</label>
                <input {...register('state')} className="input-industrial" />
                {errors.state && <p className="text-xs text-red-600 mt-1">{errors.state.message}</p>}
              </div>
              <div>
                <label className="label-industrial">Postal Code</label>
                <input {...register('postalCode')} className="input-industrial" />
                {errors.postalCode && <p className="text-xs text-red-600 mt-1">{errors.postalCode.message}</p>}
              </div>
            </div>

            <div>
              <label className="label-industrial">Production Notes (Optional)</label>
              <textarea {...register('customerNotes')} rows={3} className="input-industrial" placeholder="Special packaging or delivery instructions..." />
            </div>

            <button type="submit" disabled={submitting} className="btn-accent w-full">
              <Lock className="w-4 h-4" /> {submitting ? 'Validating Prices...' : 'Continue to Payment'}
            </button>
          </form>

          <div className="lg:col-span-5">
            <div className="bg-ink text-stone-warm p-6 rounded-sm">
              <h2 className="font-mono text-xs uppercase tracking-widest text-amber-500 mb-4">Order Summary</h2>
              <div className="space-y-3 mb-4">
                {items.map((item) => (
                  <div key={item.cartItemId} className="flex justify-between text-xs border-b border-charcoal-700 pb-2">
                    <div>
                      <div className="font-medium text-stone-warm">{item.productName}</div>
                      <div className="text-zinc-400 font-mono">{item.widthMm}×{item.heightMm}mm × {item.quantity}</div>
                    </div>
                    <div className="font-mono">{formatPaise(item.pricing?.totalPaise)}</div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between items-baseline pt-2">
                <span className="font-display font-bold">Payable Total</span>
                <span className="font-mono text-2xl font-bold text-amber-500">{formatPaise(totals.totalPaise)}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card-industrial p-8 max-w-xl mx-auto">
          <div className="flex items-center gap-3 mb-4">
            <CheckCircle2 className="w-6 h-6 text-amber-600" />
            <div>
              <h2 className="text-xl font-display font-bold">Order {pendingOrder.order.order_number} Created</h2>
              <p className="text-xs font-mono text-zinc-500">Server-verified total: {formatPaise(pendingOrder.order.total_paise)}</p>
            </div>
          </div>

          <div className="p-4 bg-amber-50 border border-amber-300 rounded-sm text-sm text-amber-900 mb-6">
            <strong>{pendingOrder.payment.provider === 'sandbox_test' ? 'Sandbox Test Checkout Mode:' : 'Payment Gateway:'}</strong>{' '}
            {pendingOrder.payment.sandboxNotice || 'Proceed with gateway authorization.'}
          </div>

          <button
            onClick={handlePaymentConfirm}
            disabled={submitting}
            className="btn-accent w-full"
          >
            <CreditCard className="w-4 h-4" />
            {submitting
              ? 'Verifying Signature...'
              : pendingOrder.payment.provider === 'razorpay'
                ? `Pay Securely with Razorpay (${formatPaise(pendingOrder.order.total_paise)})`
                : `Confirm Sandbox Payment (${formatPaise(pendingOrder.order.total_paise)})`}
          </button>
        </div>
      )}
    </div>
  );
}
