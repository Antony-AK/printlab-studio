import { Router } from 'express';
import path from 'node:path';
import { stringify } from 'csv-stringify/sync';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { orderStatusUpdateSchema } from '../validators/schemas.js';
import { generateOrderProductionFiles } from '../services/printFileGenerator.js';
import { uploadLocalFileToBucket, downloadBufferFromStorageRef } from '../services/storageService.js';
import { assertLatestProofApproved } from '../services/proofGate.js';
import { sendNotification } from '../services/emailService.js';

const router = Router();

// All admin routes require authentication + admin role
router.use(requireAuth, requireAdmin);

const ALLOWED_TRANSITIONS = {
  QUOTE: ['ORDER', 'CANCELLED'],
  ORDER: ['ARTWORK', 'CANCELLED'],
  ARTWORK: ['PROOF', 'CANCELLED'],
  PROOF: ['PRODUCTION', 'ARTWORK', 'CANCELLED'],
  PRODUCTION: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: []
};

// List all orders for production pipeline with search/filter
router.get('/production', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { status, search, archived } = req.query;

  let query = supabase
    .from('orders')
    .select(`
      *,
      customer:profiles!orders_customer_id_fkey(id, full_name, email, company),
      order_items(*, product:products(id, name, slug, category_id)),
      proofs(id, version_number, status, created_at),
      production_files(id, file_type, file_name, created_at)
    `)
    .order('created_at', { ascending: false });

  if (status && status !== 'ALL') {
    query = query.eq('status', status);
  }
  if (archived === 'true') {
    query = query.eq('is_archived', true);
  } else if (archived === 'false') {
    query = query.eq('is_archived', false);
  }

  const { data, error } = await query;
  if (error) throw new AppError(error.message, 500, 'DB_ERROR');

  let results = data || [];
  if (search) {
    const q = String(search).toLowerCase();
    results = results.filter((o) =>
      o.order_number.toLowerCase().includes(q) ||
      o.customer?.email?.toLowerCase().includes(q) ||
      o.customer?.full_name?.toLowerCase().includes(q)
    );
  }

  res.json({ success: true, data: results });
}));

// Advance pipeline stage with strict transition + proof approval gate
router.patch('/orders/:id/status', asyncHandler(async (req, res) => {
  const input = orderStatusUpdateSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data: order, error } = await supabase
    .from('orders')
    .select('*, proofs(*), customer:profiles!orders_customer_id_fkey(*)')
    .eq('id', req.params.id)
    .single();

  if (error || !order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(input.status)) {
    throw new AppError(
      `Invalid stage transition from ${order.status} to ${input.status}`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  // Enforce latest-proof approval gate before entering PRODUCTION
  if (input.status === 'PRODUCTION') {
    assertLatestProofApproved(order.proofs || []);
  }

  const { data: updated, error: updErr } = await supabase
    .from('orders')
    .update({
      status: input.status,
      ...(input.status === 'COMPLETED' ? { is_archived: true } : {})
    })
    .eq('id', order.id)
    .select()
    .single();

  if (updErr) throw new AppError(updErr.message, 400, 'STATUS_UPDATE_FAILED');

  await supabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: order.status,
    to_status: input.status,
    changed_by: req.user.id,
    note: input.note || `Stage advanced to ${input.status}`
  });

  if (order.customer?.email && (input.status === 'PRODUCTION' || input.status === 'COMPLETED')) {
    await sendNotification({
      userId: order.customer_id,
      type: input.status === 'PRODUCTION' ? 'production_started' : 'order_completed',
      recipient: order.customer.email,
      subject: `Order ${order.order_number} — ${input.status}`,
      body: `Your order ${order.order_number} has moved to ${input.status}.`
    });
  }

  res.json({ success: true, data: updated });
}));

// Approval-gated Production File Generation
router.post('/orders/:id/generate-files', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: order, error } = await supabase
    .from('orders')
    .select(`
      *,
      order_items(*, product:products(*), design:designs(*, design_versions(*))),
      proofs(*)
    `)
    .eq('id', req.params.id)
    .single();

  if (error || !order) throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');

  // Strict approval gate: latest proof version must be approved
  const approvedProof = assertLatestProofApproved(order.proofs || []);

  const firstItem = order.order_items?.[0];
  const product = firstItem?.product;
  const latestDesignVer = firstItem?.design?.design_versions?.sort((a, b) => b.version_number - a.version_number)?.[0];

  const widthMm = Number(firstItem?.config_json?.widthMm || product?.default_width_mm || 100);
  const heightMm = Number(firstItem?.config_json?.heightMm || product?.default_height_mm || 100);
  const bleedMm = Number(product?.bleed_mm ?? 3);
  const dpi = Number(product?.output_dpi || 300);

  const generated = await generateOrderProductionFiles({
    orderNumber: order.order_number,
    productType: product?.name || 'CustomPrint',
    widthMm,
    heightMm,
    bleedMm,
    safeMarginMm: Number(product?.safe_margin_mm ?? 5),
    dpi,
    canvasJson: latestDesignVer?.canvas_json || {
      objects: [
        { type: 'rect', left: 20, top: 20, width: 560, height: 360, fill: '#F4F1EA' },
        { type: 'i-text', left: 50, top: 170, text: `${order.order_number} PRINT`, fontSize: 32, fill: '#141416', fontWeight: 'bold' }
      ]
    }
  });

  const [pdfStorageRef, pngStorageRef, metaStorageRef] = await Promise.all([
    uploadLocalFileToBucket('production-files', `${order.order_number}/${generated.pdf.fileName}`, generated.pdf.filePath, 'application/pdf'),
    uploadLocalFileToBucket('production-files', `${order.order_number}/${generated.png.fileName}`, generated.png.filePath, 'image/png'),
    uploadLocalFileToBucket('production-files', `${order.order_number}/${generated.metadataFile.fileName}`, generated.metadataFile.filePath, 'application/json')
  ]);

  const recordsToInsert = [
    {
      order_id: order.id,
      proof_id: approvedProof.id,
      file_type: 'pdf',
      file_name: generated.pdf.fileName,
      file_path: pdfStorageRef,
      dpi,
      width_mm: widthMm,
      height_mm: heightMm,
      bleed_mm: bleedMm,
      metadata: generated.metadata,
      generated_by: req.user.id
    },
    {
      order_id: order.id,
      proof_id: approvedProof.id,
      file_type: 'png',
      file_name: generated.png.fileName,
      file_path: pngStorageRef,
      dpi,
      width_mm: widthMm,
      height_mm: heightMm,
      bleed_mm: bleedMm,
      metadata: generated.metadata,
      generated_by: req.user.id
    },
    {
      order_id: order.id,
      proof_id: approvedProof.id,
      file_type: 'metadata_json',
      file_name: generated.metadataFile.fileName,
      file_path: metaStorageRef,
      dpi,
      width_mm: widthMm,
      height_mm: heightMm,
      bleed_mm: bleedMm,
      metadata: generated.metadata,
      generated_by: req.user.id
    }
  ];

  const { data: insertedFiles, error: insertErr } = await supabase
    .from('production_files')
    .insert(recordsToInsert)
    .select();

  if (insertErr) throw new AppError(insertErr.message, 400, 'PRODUCTION_FILE_SAVE_FAILED');

  res.status(201).json({
    success: true,
    data: {
      files: insertedFiles,
      metadata: generated.metadata
    }
  });
}));

router.get('/orders/:id/files', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('production_files')
    .select('*')
    .eq('order_id', req.params.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data });
}));

router.get('/files/:fileId/download', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: file } = await supabase
    .from('production_files')
    .select('*')
    .eq('id', req.params.fileId)
    .single();

  if (!file) throw new AppError('Production file not found', 404, 'FILE_NOT_FOUND');
  const buffer = await downloadBufferFromStorageRef(file.file_path);
  res.setHeader('Content-Disposition', `attachment; filename="${file.file_name}"`);
  res.send(buffer);
}));

// Customers Management
router.get('/customers', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { search } = req.query;

  const { data: customers, error } = await supabase
    .from('profiles')
    .select('*, orders(id, total_paise, status)')
    .eq('role', 'customer')
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');

  let list = customers || [];
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter((c) =>
      c.email.toLowerCase().includes(q) ||
      c.full_name.toLowerCase().includes(q) ||
      (c.company || '').toLowerCase().includes(q)
    );
  }

  res.json({ success: true, data: list });
}));

router.patch('/customers/:id/status', asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['active', 'suspended'].includes(status)) {
    throw new AppError('Invalid status', 400, 'INVALID_STATUS');
  }
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('profiles')
    .update({ status })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'UPDATE_FAILED');
  res.json({ success: true, data });
}));

// Analytics
router.get('/analytics/overview', asyncHandler(async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: orders } = await supabase.from('orders').select('id, status, payment_status, total_paise, created_at');
  const list = orders || [];

  const totalOrders = list.length;
  const pendingOrders = list.filter((o) => ['QUOTE', 'ORDER', 'ARTWORK', 'PROOF'].includes(o.status)).length;
  const inProduction = list.filter((o) => o.status === 'PRODUCTION').length;
  const completedOrders = list.filter((o) => o.status === 'COMPLETED').length;
  const totalRevenuePaise = list
    .filter((o) => o.payment_status === 'paid')
    .reduce((sum, o) => sum + Number(o.total_paise || 0), 0);

  res.json({
    success: true,
    data: {
      totalOrders,
      pendingOrders,
      inProduction,
      completedOrders,
      totalRevenuePaise
    }
  });
}));

router.get('/analytics/products', asyncHandler(async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: items } = await supabase
    .from('order_items')
    .select('quantity, total_paise, product:products(name, category:product_categories(name))');

  const byCategory = {};
  for (const item of items || []) {
    const catName = item.product?.category?.name || 'Other';
    if (!byCategory[catName]) {
      byCategory[catName] = { category: catName, ordersCount: 0, unitsTotal: 0, revenuePaise: 0 };
    }
    byCategory[catName].ordersCount += 1;
    byCategory[catName].unitsTotal += Number(item.quantity || 0);
    byCategory[catName].revenuePaise += Number(item.total_paise || 0);
  }

  res.json({ success: true, data: Object.values(byCategory) });
}));

router.get('/analytics/export', asyncHandler(async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: orders } = await supabase
    .from('orders')
    .select('order_number, status, payment_status, subtotal_paise, discount_paise, tax_paise, total_paise, created_at, customer:profiles!orders_customer_id_fkey(email, full_name)')
    .order('created_at', { ascending: false });

  const rows = (orders || []).map((o) => ({
    order_number: o.order_number,
    customer_name: o.customer?.full_name || '',
    customer_email: o.customer?.email || '',
    status: o.status,
    payment_status: o.payment_status,
    subtotal_inr: (Number(o.subtotal_paise) / 100).toFixed(2),
    discount_inr: (Number(o.discount_paise) / 100).toFixed(2),
    tax_inr: (Number(o.tax_paise) / 100).toFixed(2),
    total_inr: (Number(o.total_paise) / 100).toFixed(2),
    created_at: o.created_at
  }));

  const csv = stringify(rows, { header: true });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="digital-heroes-orders-report.csv"');
  res.send(csv);
}));

// Admin Pricing Rules update
router.put('/pricing-rules/:productId', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { base_rate_paise, setup_fee_paise, min_unit_price_paise, tax_rate_bps } = req.body;
  const { data, error } = await supabase
    .from('pricing_rules')
    .update({
      ...(base_rate_paise !== undefined ? { base_rate_paise: Number(base_rate_paise) } : {}),
      ...(setup_fee_paise !== undefined ? { setup_fee_paise: Number(setup_fee_paise) } : {}),
      ...(min_unit_price_paise !== undefined ? { min_unit_price_paise: Number(min_unit_price_paise) } : {}),
      ...(tax_rate_bps !== undefined ? { tax_rate_bps: Number(tax_rate_bps) } : {})
    })
    .eq('product_id', req.params.productId)
    .eq('is_active', true)
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'PRICING_RULE_UPDATE_FAILED');
  res.json({ success: true, data });
}));

// Admin Discount Tiers Management
router.get('/discount-tiers', asyncHandler(async (_req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('discount_tiers')
    .select('*')
    .order('min_qty', { ascending: true });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data });
}));

router.post('/discount-tiers', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { product_id, min_qty, max_qty, discount_bps, label } = req.body;
  const { data, error } = await supabase
    .from('discount_tiers')
    .insert({
      product_id: product_id || null,
      min_qty: Number(min_qty),
      max_qty: max_qty ? Number(max_qty) : null,
      discount_bps: Number(discount_bps),
      label: label || null
    })
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'TIER_CREATE_FAILED');
  res.status(201).json({ success: true, data });
}));

router.put('/discount-tiers/:id', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { min_qty, max_qty, discount_bps, label } = req.body;
  const { data, error } = await supabase
    .from('discount_tiers')
    .update({
      ...(min_qty !== undefined ? { min_qty: Number(min_qty) } : {}),
      ...(max_qty !== undefined ? { max_qty: max_qty === null || max_qty === '' ? null : Number(max_qty) } : {}),
      ...(discount_bps !== undefined ? { discount_bps: Number(discount_bps) } : {}),
      ...(label !== undefined ? { label } : {})
    })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'TIER_UPDATE_FAILED');
  res.json({ success: true, data });
}));

// Admin Design Templates Management
router.post('/templates', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { product_id, name, description, placeholders, canvas_json } = req.body;
  const { data, error } = await supabase
    .from('design_templates')
    .insert({
      product_id,
      name,
      description: description || '',
      placeholders: placeholders || [],
      canvas_json: canvas_json || { objects: [] }
    })
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'TEMPLATE_CREATE_FAILED');
  res.status(201).json({ success: true, data });
}));

router.delete('/templates/:id', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('design_templates')
    .update({ is_active: false })
    .eq('id', req.params.id);

  if (error) throw new AppError(error.message, 400, 'TEMPLATE_DELETE_FAILED');
  res.json({ success: true, message: 'Template archived' });
}));

// Admin Categories Management
router.post('/categories', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { name, slug, description, hero_image_url, display_order } = req.body;
  const { data, error } = await supabase
    .from('product_categories')
    .insert({
      name,
      slug,
      description,
      hero_image_url: hero_image_url || null,
      display_order: Number(display_order || 10)
    })
    .select()
    .single();
  if (error) throw new AppError(error.message, 400, 'CATEGORY_CREATE_FAILED');
  res.status(201).json({ success: true, data });
}));

router.put('/categories/:id', asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { name, description, hero_image_url, display_order, is_active } = req.body;
  const { data, error } = await supabase
    .from('product_categories')
    .update({
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(hero_image_url !== undefined ? { hero_image_url } : {}),
      ...(display_order !== undefined ? { display_order: Number(display_order) } : {}),
      ...(is_active !== undefined ? { is_active: Boolean(is_active) } : {})
    })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) throw new AppError(error.message, 400, 'CATEGORY_UPDATE_FAILED');
  res.json({ success: true, data });
}));

export default router;
