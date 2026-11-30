import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2).max(100),
  phone: z.string().max(25).optional(),
  company: z.string().max(120).optional()
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const pricingCalculateSchema = z.object({
  productId: z.string().uuid(),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  quantity: z.number().int().min(1),
  selectedOptionIds: z.array(z.string().uuid()).default([])
});

export const createDesignSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().min(1).max(150),
  configJson: z.record(z.any()).default({}),
  canvasJson: z.record(z.any()).default({}),
  previewDataUrl: z.string().optional(),
  notes: z.string().max(500).optional()
});

export const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid(),
    designId: z.string().uuid().optional().nullable(),
    widthMm: z.number().positive(),
    heightMm: z.number().positive(),
    quantity: z.number().int().min(1),
    selectedOptionIds: z.array(z.string().uuid()).default([])
  })).min(1),
  shippingAddress: z.object({
    fullName: z.string().min(2),
    phone: z.string().min(6),
    line1: z.string().min(3),
    line2: z.string().optional(),
    city: z.string().min(2),
    state: z.string().min(2),
    postalCode: z.string().min(4),
    country: z.string().default('India')
  }),
  customerNotes: z.string().max(1000).optional()
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().uuid(),
  providerOrderId: z.string().min(1),
  providerPaymentId: z.string().min(1),
  signature: z.string().optional().default('')
});

export const proofApprovalSchema = z.object({
  comment: z.string().max(1000).optional()
});

export const orderStatusUpdateSchema = z.object({
  status: z.enum(['QUOTE', 'ORDER', 'ARTWORK', 'PROOF', 'PRODUCTION', 'COMPLETED', 'CANCELLED']),
  note: z.string().max(500).optional()
});
