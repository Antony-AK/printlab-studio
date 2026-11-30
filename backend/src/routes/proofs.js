import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs/promises';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { proofApprovalSchema } from '../validators/schemas.js';
import { generateOrderProductionFiles } from '../services/printFileGenerator.js';
import { uploadLocalFileToBucket, downloadBufferFromStorageRef } from '../services/storageService.js';
import { sendNotification } from '../services/emailService.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/orders/:orderId/proofs', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase
    .from('orders')
    .select('id, customer_id')
    .eq('id', req.params.orderId)
    .single();

  if (!order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
  if (order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const { data: proofs, error } = await supabase
    .from('proofs')
    .select('*, proof_approvals(*)')
    .eq('order_id', order.id)
    .order('version_number', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data: proofs });
}));

// Admin: Generate or upload a new proof version for an order
router.post('/orders/:orderId/proofs', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: order, error: orderErr } = await supabase
    .from('orders')
    .select('*, order_items(*, product:products(*), design:designs(*, design_versions(*))), customer:profiles!orders_customer_id_fkey(*)')
    .eq('id', req.params.orderId)
    .single();

  if (orderErr || !order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  // Determine next version number
  const { data: existingProofs } = await supabase
    .from('proofs')
    .select('id, version_number, status')
    .eq('order_id', order.id)
    .order('version_number', { ascending: false });

  const nextVersion = existingProofs?.length ? Number(existingProofs[0].version_number) + 1 : 1;

  // Mark ALL previous non-superseded proofs (pending, approved, revision_requested) as superseded
  // so that any prior approval is invalidated for production until the new version is approved.
  if (existingProofs?.length) {
    await supabase
      .from('proofs')
      .update({ status: 'superseded' })
      .eq('order_id', order.id)
      .neq('status', 'superseded');
  }

  // Generate proof preview from first order item's design/config
  const firstItem = order.order_items?.[0];
  const product = firstItem?.product;
  const latestDesignVer = firstItem?.design?.design_versions?.sort((a, b) => b.version_number - a.version_number)?.[0];
  const canvasJson = latestDesignVer?.canvas_json || {
    objects: [
      { type: 'rect', left: 30, top: 30, width: 540, height: 340, fill: '#F4F1EA' },
      { type: 'i-text', left: 60, top: 170, text: `${order.order_number} PROOF V${nextVersion}`, fontSize: 30, fill: '#141416', fontWeight: 'bold' }
    ]
  };

  const generated = await generateOrderProductionFiles({
    orderNumber: order.order_number,
    productType: product?.name || 'CustomPrint',
    widthMm: firstItem?.config_json?.widthMm || product?.default_width_mm || 100,
    heightMm: firstItem?.config_json?.heightMm || product?.default_height_mm || 100,
    bleedMm: product?.bleed_mm ?? 3,
    safeMarginMm: product?.safe_margin_mm ?? 5,
    dpi: 150,
    canvasJson,
    subDir: `proofs/v${nextVersion}`
  });

  const storageRef = await uploadLocalFileToBucket(
    'proofs',
    `${order.order_number}/v${nextVersion}/${generated.png.fileName}`,
    generated.png.filePath,
    'image/png'
  );

  const { data: proof, error: proofErr } = await supabase
    .from('proofs')
    .insert({
      order_id: order.id,
      version_number: nextVersion,
      file_path: storageRef,
      status: 'pending',
      notes: req.body.notes || `Proof Version ${nextVersion} ready for review`,
      created_by: req.user.id
    })
    .select()
    .single();

  if (proofErr) throw new AppError(proofErr.message, 400, 'PROOF_CREATE_FAILED');

  // Set preview_url to API endpoint
  const previewUrl = `/api/proofs/${proof.id}/preview`;
  await supabase.from('proofs').update({ preview_url: previewUrl }).eq('id', proof.id);
  proof.preview_url = previewUrl;

  // Move order status to PROOF if in ORDER, ARTWORK, or PRODUCTION (re-locks production on new proof)
  if (['ORDER', 'ARTWORK', 'PRODUCTION'].includes(order.status)) {
    await supabase.from('orders').update({ status: 'PROOF' }).eq('id', order.id);
    await supabase.from('order_status_history').insert({
      order_id: order.id,
      from_status: order.status,
      to_status: 'PROOF',
      changed_by: req.user.id,
      note: `Proof V${nextVersion} uploaded (previous approvals superseded)`
    });
  }

  if (order.customer?.email) {
    await sendNotification({
      userId: order.customer_id,
      type: 'proof_uploaded',
      recipient: order.customer.email,
      subject: `Proof V${nextVersion} Ready for ${order.order_number}`,
      body: `Proof V${nextVersion} for order ${order.order_number} is ready in your dashboard. Please review and approve to begin production.`
    });
  }

  res.status(201).json({ success: true, data: proof });
}));

router.get('/proofs/:id/preview', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: proof } = await supabase
    .from('proofs')
    .select('*, order:orders(customer_id)')
    .eq('id', req.params.id)
    .single();

  if (!proof) throw new AppError('Proof not found', 404, 'PROOF_NOT_FOUND');
  if (proof.order?.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const buffer = await downloadBufferFromStorageRef(proof.file_path);
  res.setHeader('Content-Type', 'image/png');
  res.send(buffer);
}));

router.post('/proofs/:id/approve', requireAuth, asyncHandler(async (req, res) => {
  const input = proofApprovalSchema.parse(req.body || {});
  const supabase = getSupabaseAdmin();

  const { data: proof, error: proofErr } = await supabase
    .from('proofs')
    .select('*, order:orders(*)')
    .eq('id', req.params.id)
    .single();

  if (proofErr || !proof) throw new AppError('Proof not found', 404, 'PROOF_NOT_FOUND');
  if (proof.order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (proof.status === 'superseded') {
    throw new AppError('Cannot approve a superseded proof version', 400, 'PROOF_SUPERSEDED');
  }
  if (proof.status === 'revision_requested') {
    throw new AppError('Cannot approve a proof with pending revision request. Wait for the next proof version.', 400, 'PROOF_REVISION_REQUESTED');
  }
  if (proof.status === 'approved') {
    return res.json({ success: true, data: proof, message: 'Already approved' });
  }

  // Verify this proof is the latest version to prevent race conditions
  const { data: newerProofs } = await supabase
    .from('proofs')
    .select('id, version_number')
    .eq('order_id', proof.order_id)
    .gt('version_number', proof.version_number);

  if (newerProofs && newerProofs.length > 0) {
    throw new AppError('A newer proof version exists; only the latest proof can be approved.', 409, 'PROOF_OUTDATED');
  }

  // Atomic status transition from pending -> approved
  const { data: updatedProof, error: updErr } = await supabase
    .from('proofs')
    .update({ status: 'approved' })
    .eq('id', proof.id)
    .eq('status', 'pending')
    .select()
    .single();

  if (updErr || !updatedProof) {
    throw new AppError('Proof state changed concurrently; please refresh and try again.', 409, 'PROOF_STATE_CONFLICT');
  }

  // Immutable approval record
  const { error: appErr } = await supabase.from('proof_approvals').insert({
    proof_id: proof.id,
    order_id: proof.order_id,
    action: 'approved',
    comment: input.comment || 'Approved for production',
    actor_id: req.user.id
  });
  if (appErr) throw new AppError(appErr.message, 400, 'APPROVAL_FAILED');

  await sendNotification({
    userId: proof.order.customer_id,
    type: 'proof_approved',
    recipient: req.user.email,
    subject: `Proof V${proof.version_number} Approved — ${proof.order.order_number}`,
    body: `You approved Proof V${proof.version_number} for order ${proof.order.order_number}. Production files are now unlocked.`
  });

  res.json({ success: true, data: updatedProof });
}));

router.post('/proofs/:id/request-revision', requireAuth, asyncHandler(async (req, res) => {
  const input = proofApprovalSchema.parse(req.body || {});
  if (!input.comment || input.comment.trim().length < 3) {
    throw new AppError('Please provide revision comments', 400, 'COMMENT_REQUIRED');
  }

  const supabase = getSupabaseAdmin();
  const { data: proof } = await supabase
    .from('proofs')
    .select('*, order:orders(*)')
    .eq('id', req.params.id)
    .single();

  if (!proof) throw new AppError('Proof not found', 404, 'PROOF_NOT_FOUND');
  if (proof.order.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (proof.status === 'superseded') {
    throw new AppError('Cannot request revision on a superseded proof version', 400, 'PROOF_SUPERSEDED');
  }

  await supabase.from('proof_approvals').insert({
    proof_id: proof.id,
    order_id: proof.order_id,
    action: 'revision_requested',
    comment: input.comment,
    actor_id: req.user.id
  });

  const { data: updatedProof } = await supabase
    .from('proofs')
    .update({ status: 'revision_requested' })
    .eq('id', proof.id)
    .select()
    .single();

  if (proof.order.status === 'PRODUCTION') {
    await supabase.from('orders').update({ status: 'PROOF' }).eq('id', proof.order_id);
    await supabase.from('order_status_history').insert({
      order_id: proof.order_id,
      from_status: 'PRODUCTION',
      to_status: 'PROOF',
      changed_by: req.user.id,
      note: `Revision requested on Proof V${proof.version_number}; production locked`
    });
  }

  await sendNotification({
    userId: proof.order.customer_id,
    type: 'revision_requested',
    recipient: req.user.email,
    subject: `Revision Requested for ${proof.order.order_number} (V${proof.version_number})`,
    body: `Revision note: ${input.comment}`
  });

  res.json({ success: true, data: updatedProof });
}));

export default router;
