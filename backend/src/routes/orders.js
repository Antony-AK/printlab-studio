import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { createOrderSchema, verifyPaymentSchema } from '../validators/schemas.js';
import { calculateItemPricing } from '../services/pricingEngine.js';
import {
  createPaymentOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  getActivePaymentProvider
} from '../services/paymentAdapter.js';
import { generateInvoicePdf } from '../services/printFileGenerator.js';
import { sendNotification } from '../services/emailService.js';

const router = Router();

function generateOrderNumber() {
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = Date.now().toString().slice(-3);
  return `DH-${num}${suffix}`;
}

async function computeValidatedOrderItems(supabase, items) {
  let subtotalPaise = 0;
  let discountPaise = 0;
  let taxPaise = 0;
  let totalPaise = 0;
  const computedItems = [];

  for (const item of items) {
    const { data: product, error: prodErr } = await supabase
      .from('products')
      .select('*')
      .eq('id', item.productId)
      .eq('is_active', true)
      .single();

    if (prodErr || !product) {
      throw new AppError(`Product ${item.productId} not found or inactive`, 400, 'INVALID_PRODUCT');
    }

    const { data: pricingRule } = await supabase
      .from('pricing_rules')
      .select('*')
      .eq('product_id', product.id)
      .eq('is_active', true)
      .single();

    let selectedOptions = [];
    if (item.selectedOptionIds?.length > 0) {
      const { data: opts } = await supabase
        .from('product_options')
        .select('*')
        .eq('product_id', product.id)
        .in('id', item.selectedOptionIds);
      selectedOptions = opts || [];
    }

    const { data: discountTiers } = await supabase
      .from('discount_tiers')
      .select('*')
      .or(`product_id.eq.${product.id},product_id.is.null`);

    const pricing = calculateItemPricing({
      product,
      pricingRule,
      selectedOptions,
      discountTiers: discountTiers || [],
      widthMm: item.widthMm,
      heightMm: item.heightMm,
      quantity: item.quantity
    });

    subtotalPaise += pricing.subtotalPaise;
    discountPaise += pricing.discountPaise;
    taxPaise += pricing.taxPaise;
    totalPaise += pricing.totalPaise;

    computedItems.push({
      product,
      designId: item.designId || null,
      configJson: {
        widthMm: pricing.widthMm,
        heightMm: pricing.heightMm,
        selectedOptions: selectedOptions.map((o) => ({
          id: o.id,
          group: o.option_group,
          label: o.label,
          value: o.value
        }))
      },
      pricing
    });
  }

  return { subtotalPaise, discountPaise, taxPaise, totalPaise, computedItems };
}

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('orders')
    .select(`
      *,
      order_items(*, product:products(id, name, slug, image_url, supports_csv)),
      proofs(id, version_number, status, created_at),
      invoices(id, invoice_number, issued_at)
    `)
    .eq('customer_id', req.user.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data });
}));

router.get('/:id', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: order, error } = await supabase
    .from('orders')
    .select(`
      *,
      order_items(*, product:products(*), design:designs(id, name, current_version, preview_url)),
      order_status_history(*),
      payments(*),
      proofs(*, proof_approvals(*)),
      invoices(*)
    `)
    .eq('id', req.params.id)
    .single();

  if (error || !order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (order.payment_status !== 'paid' && req.user.role !== 'admin') {
    throw new AppError('Invoice is only available after payment is verified.', 403, 'PAYMENT_REQUIRED');
  }

  res.json({ success: true, data: order });
}));

router.post('/', requireAuth, asyncHandler(async (req, res) => {
  const input = createOrderSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  // Independent server-side price validation
  const { subtotalPaise, discountPaise, taxPaise, totalPaise, computedItems } =
    await computeValidatedOrderItems(supabase, input.items);

  const orderNumber = generateOrderNumber();

  const { data: order, error: orderErr } = await supabase
    .from('orders')
    .insert({
      order_number: orderNumber,
      customer_id: req.user.id,
      status: 'ORDER',
      payment_status: 'pending',
      subtotal_paise: subtotalPaise,
      discount_paise: discountPaise,
      tax_paise: taxPaise,
      total_paise: totalPaise,
      shipping_address: input.shippingAddress,
      customer_notes: input.customerNotes || null
    })
    .select()
    .single();

  if (orderErr) throw new AppError(orderErr.message, 400, 'ORDER_CREATE_FAILED');

  for (const ci of computedItems) {
    await supabase.from('order_items').insert({
      order_id: order.id,
      product_id: ci.product.id,
      design_id: ci.designId,
      product_name_snapshot: ci.product.name,
      config_json: ci.configJson,
      quantity: ci.pricing.quantity,
      unit_price_paise: ci.pricing.unitPricePaise,
      setup_fee_paise: ci.pricing.setupFeePaise,
      discount_paise: ci.pricing.discountPaise,
      tax_paise: ci.pricing.taxPaise,
      total_paise: ci.pricing.totalPaise
    });
  }

  await supabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: 'QUOTE',
    to_status: 'ORDER',
    changed_by: req.user.id,
    note: 'Order placed; awaiting payment confirmation'
  });

  // Create server-side payment order
  const paymentOrder = await createPaymentOrder({
    orderId: order.id,
    orderNumber: order.order_number,
    amountPaise: totalPaise
  });

  const idempotencyKey = `idem_${order.id}_${crypto.randomBytes(6).toString('hex')}`;
  await supabase.from('payments').insert({
    order_id: order.id,
    provider: paymentOrder.provider,
    provider_order_id: paymentOrder.providerOrderId,
    idempotency_key: idempotencyKey,
    amount_paise: totalPaise,
    currency: 'INR',
    status: 'created'
  });

  await sendNotification({
    userId: req.user.id,
    type: 'order_placed',
    recipient: req.user.email,
    subject: `Order ${order.order_number} Placed — Digital Heroes`,
    body: `Your order ${order.order_number} for ₹${(totalPaise / 100).toFixed(2)} has been created.`
  });

  res.status(201).json({
    success: true,
    data: {
      order,
      payment: paymentOrder
    }
  });
}));

// Verify & Capture Payment (server-side signature/provider check)
router.post('/verify-payment', requireAuth, asyncHandler(async (req, res) => {
  const input = verifyPaymentSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data: order, error: orderErr } = await supabase
    .from('orders')
    .select('*')
    .eq('id', input.orderId)
    .single();

  if (orderErr || !order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  // Idempotency: if already paid, return existing state
  if (order.payment_status === 'paid') {
    return res.json({ success: true, data: { order, alreadyPaid: true } });
  }

  const { data: paymentRecord } = await supabase
    .from('payments')
    .select('*')
    .eq('order_id', order.id)
    .eq('provider_order_id', input.providerOrderId)
    .single();

  if (!paymentRecord) {
    throw new AppError('Matching payment record not found', 404, 'PAYMENT_NOT_FOUND');
  }

  if (Number(paymentRecord.amount_paise) !== Number(order.total_paise) || paymentRecord.currency !== 'INR') {
    throw new AppError('Payment amount/currency mismatch', 400, 'PAYMENT_AMOUNT_MISMATCH');
  }

  const provider = paymentRecord.provider || getActivePaymentProvider();
  const isValid = verifyPaymentSignature({
    provider,
    providerOrderId: input.providerOrderId,
    providerPaymentId: input.providerPaymentId,
    signature: input.signature,
    expectedAmountPaise: order.total_paise
  });

  if (!isValid) {
    await supabase.from('payments').update({ status: 'failed' }).eq('id', paymentRecord.id);
    throw new AppError('Payment signature verification failed', 400, 'PAYMENT_VERIFICATION_FAILED');
  }

  await supabase
    .from('payments')
    .update({
      provider_payment_id: input.providerPaymentId,
      provider_signature: input.signature,
      status: 'captured'
    })
    .eq('id', paymentRecord.id);

  const { data: updatedOrder } = await supabase
    .from('orders')
    .update({ payment_status: 'paid', status: 'ARTWORK' })
    .eq('id', order.id)
    .select()
    .single();

  await supabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: order.status,
    to_status: 'ARTWORK',
    changed_by: req.user.id,
    note: `Payment verified (${provider}: ${input.providerPaymentId})`
  });

  // Auto-issue invoice
  const invoiceNumber = `INV-${order.order_number}`;
  await supabase.from('invoices').upsert({
    invoice_number: invoiceNumber,
    order_id: order.id,
    customer_id: order.customer_id,
    subtotal_paise: order.subtotal_paise,
    discount_paise: order.discount_paise,
    tax_paise: order.tax_paise,
    total_paise: order.total_paise
  }, { onConflict: 'order_id' });

  await sendNotification({
    userId: req.user.id,
    type: 'payment_confirmed',
    recipient: req.user.email,
    subject: `Payment Confirmed for ${order.order_number}`,
    body: `Payment of ₹${(order.total_paise / 100).toFixed(2)} received. Your order is now in ARTWORK review.`
  });

  res.json({ success: true, data: { order: updatedOrder, invoiceNumber } });
}));

// Record failed or cancelled payment attempt
router.post('/:id/payment-failed', requireAuth, asyncHandler(async (req, res) => {
  const { providerOrderId, reason } = req.body || {};
  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase.from('orders').select('*').eq('id', req.params.id).single();
  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  if (order.payment_status !== 'paid') {
    await supabase.from('orders').update({ payment_status: 'failed' }).eq('id', order.id);
    if (providerOrderId) {
      await supabase
        .from('payments')
        .update({ status: 'failed', metadata: { reason: reason || 'Payment cancelled or failed' } })
        .eq('order_id', order.id)
        .eq('provider_order_id', providerOrderId);
    }
  }
  res.json({ success: true, message: 'Payment failure recorded' });
}));

// Razorpay Webhook (HMAC-SHA256 verified, idempotent)
router.post('/webhook', asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  const rawBody = req.rawBody || JSON.stringify(req.body || {});
  const valid = verifyWebhookSignature({ rawBody, signature });
  if (!valid) {
    throw new AppError('Invalid webhook signature', 400, 'INVALID_WEBHOOK_SIGNATURE');
  }

  const event = req.body?.event;
  const paymentEntity = req.body?.payload?.payment?.entity;
  if (!paymentEntity?.order_id) {
    return res.json({ success: true, ignored: true });
  }

  const supabase = getSupabaseAdmin();
  const { data: paymentRecord } = await supabase
    .from('payments')
    .select('*, order:orders(*)')
    .eq('provider_order_id', paymentEntity.order_id)
    .single();

  if (!paymentRecord) {
    return res.json({ success: true, ignored: true });
  }

  if (event === 'payment.captured') {
    // Idempotent check
    if (paymentRecord.status === 'captured' && paymentRecord.order?.payment_status === 'paid') {
      return res.json({ success: true, idempotent: true });
    }
    if (Number(paymentEntity.amount) !== Number(paymentRecord.amount_paise)) {
      throw new AppError('Webhook amount mismatch', 400, 'PAYMENT_AMOUNT_MISMATCH');
    }

    await supabase
      .from('payments')
      .update({
        provider_payment_id: paymentEntity.id,
        status: 'captured',
        metadata: { webhookEvent: event }
      })
      .eq('id', paymentRecord.id);

    await supabase
      .from('orders')
      .update({ payment_status: 'paid', status: 'ARTWORK' })
      .eq('id', paymentRecord.order_id)
      .eq('payment_status', 'pending');

    await supabase.from('invoices').upsert({
      invoice_number: `INV-${paymentRecord.order.order_number}`,
      order_id: paymentRecord.order_id,
      customer_id: paymentRecord.order.customer_id,
      subtotal_paise: paymentRecord.order.subtotal_paise,
      discount_paise: paymentRecord.order.discount_paise,
      tax_paise: paymentRecord.order.tax_paise,
      total_paise: paymentRecord.order.total_paise
    }, { onConflict: 'order_id' });
  } else if (event === 'payment.failed' && paymentRecord.status !== 'captured') {
    await supabase.from('payments').update({ status: 'failed' }).eq('id', paymentRecord.id);
    await supabase.from('orders').update({ payment_status: 'failed' }).eq('id', paymentRecord.order_id);
  }

  res.json({ success: true });
}));

// One-click Reorder (revalidates current product & pricing rules; preserves parent_order_id)
router.post('/:id/reorder', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: prevOrder, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', req.params.id)
    .single();

  if (error || !prevOrder) throw new AppError('Original order not found', 404, 'ORDER_NOT_FOUND');
  if (prevOrder.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const itemsToRevalidate = prevOrder.order_items.map((item) => ({
    productId: item.product_id,
    designId: item.design_id,
    widthMm: Number(item.config_json?.widthMm || 100),
    heightMm: Number(item.config_json?.heightMm || 100),
    quantity: item.quantity,
    selectedOptionIds: (item.config_json?.selectedOptions || []).map((o) => o.id).filter(Boolean)
  }));

  const { subtotalPaise, discountPaise, taxPaise, totalPaise, computedItems } =
    await computeValidatedOrderItems(supabase, itemsToRevalidate);

  const orderNumber = generateOrderNumber();

  const { data: newOrder, error: newErr } = await supabase
    .from('orders')
    .insert({
      order_number: orderNumber,
      customer_id: req.user.id,
      parent_order_id: prevOrder.id,
      status: 'ORDER',
      payment_status: 'pending',
      subtotal_paise: subtotalPaise,
      discount_paise: discountPaise,
      tax_paise: taxPaise,
      total_paise: totalPaise,
      shipping_address: prevOrder.shipping_address,
      customer_notes: `Reorder of ${prevOrder.order_number}`
    })
    .select()
    .single();

  if (newErr) throw new AppError(newErr.message, 400, 'REORDER_FAILED');

  for (const ci of computedItems) {
    await supabase.from('order_items').insert({
      order_id: newOrder.id,
      product_id: ci.product.id,
      design_id: ci.designId,
      product_name_snapshot: ci.product.name,
      config_json: ci.configJson,
      quantity: ci.pricing.quantity,
      unit_price_paise: ci.pricing.unitPricePaise,
      setup_fee_paise: ci.pricing.setupFeePaise,
      discount_paise: ci.pricing.discountPaise,
      tax_paise: ci.pricing.taxPaise,
      total_paise: ci.pricing.totalPaise
    });
  }

  const paymentOrder = await createPaymentOrder({
    orderId: newOrder.id,
    orderNumber: newOrder.order_number,
    amountPaise: totalPaise
  });

  await supabase.from('payments').insert({
    order_id: newOrder.id,
    provider: paymentOrder.provider,
    provider_order_id: paymentOrder.providerOrderId,
    idempotency_key: `idem_${newOrder.id}_${crypto.randomBytes(6).toString('hex')}`,
    amount_paise: totalPaise,
    currency: 'INR',
    status: 'created'
  });

  await supabase.from('order_status_history').insert({
    order_id: newOrder.id,
    from_status: 'QUOTE',
    to_status: 'ORDER',
    changed_by: req.user.id,
    note: `Reorder of ${prevOrder.order_number} with revalidated pricing`
  });

  res.status(201).json({
    success: true,
    data: { order: newOrder, payment: paymentOrder }
  });
}));

// Download PDF Invoice
router.get('/:id/invoice', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: order, error } = await supabase
    .from('orders')
    .select('*, order_items(*), customer:profiles!orders_customer_id_fkey(*)')
    .eq('id', req.params.id)
    .single();

  if (error || !order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (order.payment_status !== 'paid' && req.user.role !== 'admin') {
    throw new AppError('Invoice is only available after payment is verified.', 403, 'PAYMENT_REQUIRED');
  }

  const invoiceNumber = `INV-${order.order_number}`;
  const pdfPath = await generateInvoicePdf({
    invoiceNumber,
    order,
    items: order.order_items || [],
    customer: order.customer || req.user
  });

  res.download(pdfPath, `${invoiceNumber}.pdf`, async (err) => {
    if (err) {
      try { await fs.access(pdfPath); } catch { /* ignore */ }
    }
  });
}));

export default router;
