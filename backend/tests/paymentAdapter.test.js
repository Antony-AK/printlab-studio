import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createPaymentOrder, verifyPaymentSignature } from '../src/services/paymentAdapter.js';

describe('Payment Adapter Security', () => {
  it('rejects fabricated sandbox payment signatures and accepts server-issued HMAC signature', async () => {
    const paymentOrder = await createPaymentOrder({
      orderId: '00000000-0000-0000-0000-000000000001',
      orderNumber: 'DH-TEST-PAY',
      amountPaise: 50000
    });

    assert.equal(paymentOrder.provider, 'sandbox_test');
    assert.ok(paymentOrder.sandboxAuthSignature);

    // Forged signature must fail
    const forgedOk = verifyPaymentSignature({
      provider: 'sandbox_test',
      providerOrderId: paymentOrder.providerOrderId,
      providerPaymentId: 'sandbox_pay_forged',
      signature: 'forged_signature',
      expectedAmountPaise: 50000
    });
    assert.equal(forgedOk, false);

    // Tampered amount must fail
    const tamperedAmountOk = verifyPaymentSignature({
      provider: 'sandbox_test',
      providerOrderId: paymentOrder.providerOrderId,
      providerPaymentId: 'sandbox_pay_12345',
      signature: paymentOrder.sandboxAuthSignature,
      expectedAmountPaise: 100
    });
    assert.equal(tamperedAmountOk, false);

    // Valid server-issued signature succeeds
    const validOk = verifyPaymentSignature({
      provider: 'sandbox_test',
      providerOrderId: paymentOrder.providerOrderId,
      providerPaymentId: 'sandbox_pay_12345',
      signature: paymentOrder.sandboxAuthSignature,
      expectedAmountPaise: 50000
    });
    assert.equal(validOk, true);
  });

  it('rejects invalid Razorpay HMAC signatures when checking length/digest', () => {
    const randomSig = crypto.randomBytes(32).toString('hex');
    assert.throws(() =>
      verifyPaymentSignature({
        provider: 'razorpay',
        providerOrderId: 'order_123',
        providerPaymentId: 'pay_123',
        signature: randomSig
      })
    );
  });
});
