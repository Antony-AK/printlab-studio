import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

function getSandboxHmacSecret() {
  return env.paymentProviderSecret || env.supabaseServiceRoleKey || 'dh-dev-sandbox-only-key';
}

export function getActivePaymentProvider() {
  if (env.paymentProvider === 'razorpay') {
    if (env.paymentProviderKey && env.paymentProviderSecret) {
      return 'razorpay';
    }
    if (env.nodeEnv === 'production') {
      throw new AppError(
        'Razorpay credentials are required in production. Configure PAYMENT_PROVIDER_KEY and PAYMENT_PROVIDER_SECRET.',
        503,
        'PAYMENT_NOT_CONFIGURED'
      );
    }
  }

  if (env.nodeEnv === 'production') {
    throw new AppError(
      'Development sandbox checkout is disabled in production. Configure Razorpay credentials.',
      503,
      'SANDBOX_DISABLED_IN_PRODUCTION'
    );
  }

  return 'sandbox_test';
}

export async function createPaymentOrder({ orderId, orderNumber, amountPaise }) {
  const provider = getActivePaymentProvider();

  if (provider === 'razorpay') {
    const auth = Buffer.from(`${env.paymentProviderKey}:${env.paymentProviderSecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: { orderId }
      })
    });
    if (!resp.ok) {
      const errBody = await resp.text();
      throw new AppError(`Payment gateway error: ${errBody}`, 502, 'PAYMENT_GATEWAY_ERROR');
    }
    const data = await resp.json();
    return {
      provider: 'razorpay',
      providerOrderId: data.id,
      keyId: env.paymentProviderKey,
      amountPaise: data.amount,
      currency: data.currency
    };
  }

  // Non-production sandbox adapter with server-signed HMAC token
  const providerOrderId = `sandbox_ord_${crypto.randomBytes(8).toString('hex')}`;
  const sandboxAuthSignature = crypto
    .createHmac('sha256', getSandboxHmacSecret())
    .update(`${providerOrderId}|${amountPaise}|INR`)
    .digest('hex');

  return {
    provider: 'sandbox_test',
    providerOrderId,
    amountPaise,
    currency: 'INR',
    sandboxAuthSignature,
    sandboxNotice: 'Development sandbox mode active (disabled in production): no real card/UPI charge is processed.'
  };
}

export function verifyPaymentSignature({
  provider,
  providerOrderId,
  providerPaymentId,
  signature,
  expectedAmountPaise
}) {
  if (provider === 'razorpay') {
    if (!env.paymentProviderSecret) {
      throw new AppError('Razorpay secret not configured', 500, 'PAYMENT_CONFIG_ERROR');
    }
    const expected = crypto
      .createHmac('sha256', env.paymentProviderSecret)
      .update(`${providerOrderId}|${providerPaymentId}`)
      .digest('hex');
    const actual = String(signature || '');
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  }

  if (provider === 'sandbox_test') {
    if (env.nodeEnv === 'production') {
      return false;
    }
    if (!providerOrderId?.startsWith('sandbox_ord_') || !providerPaymentId?.startsWith('sandbox_pay_')) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', getSandboxHmacSecret())
      .update(`${providerOrderId}|${expectedAmountPaise}|INR`)
      .digest('hex');
    const actual = String(signature || '');
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
  }

  return false;
}

export function verifyWebhookSignature({ rawBody, signature }) {
  if (!env.paymentWebhookSecret) {
    throw new AppError('Payment webhook secret is not configured', 503, 'WEBHOOK_NOT_CONFIGURED');
  }
  const expected = crypto
    .createHmac('sha256', env.paymentWebhookSecret)
    .update(rawBody)
    .digest('hex');
  const actual = String(signature || '');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}
