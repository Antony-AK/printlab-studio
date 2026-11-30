import { Router } from 'express';
import path from 'node:path';
import multer from 'multer';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { createDesignSchema } from '../validators/schemas.js';
import { generateOrderProductionFiles } from '../services/printFileGenerator.js';
import {
  uploadBufferToBucket,
  downloadBufferFromStorageRef
} from '../services/storageService.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 } // 25 MB max
});

const ALLOWED_ARTWORK_EXT = new Set(['.png', '.jpg', '.jpeg', '.svg', '.pdf', '.ai']);

function sanitizeSvg(svgText) {
  // Strip <script>, event handlers (on*), and javascript: URIs
  return svgText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');
}

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('designs')
    .select(`
      *,
      product:products(id, name, slug, default_width_mm, default_height_mm, bleed_mm, safe_margin_mm),
      design_versions(*)
    `)
    .eq('customer_id', req.user.id)
    .order('updated_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data });
}));

router.get('/:id', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('designs')
    .select(`
      *,
      product:products(*),
      design_versions(*)
    `)
    .eq('id', req.params.id)
    .single();

  if (error || !data) throw new AppError('Design not found', 404, 'DESIGN_NOT_FOUND');
  if (data.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  res.json({ success: true, data });
}));

router.post('/', requireAuth, asyncHandler(async (req, res) => {
  const input = createDesignSchema.parse(req.body);
  const supabase = getSupabaseAdmin();

  const { data: design, error } = await supabase
    .from('designs')
    .insert({
      customer_id: req.user.id,
      product_id: input.productId,
      name: input.name,
      config_json: input.configJson,
      current_version: 1,
      preview_url: input.previewDataUrl || null
    })
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'DESIGN_CREATE_FAILED');

  await supabase.from('design_versions').insert({
    design_id: design.id,
    version_number: 1,
    canvas_json: input.canvasJson,
    preview_path: input.previewDataUrl || null,
    notes: input.notes || 'Initial design',
    created_by: req.user.id
  });

  res.status(201).json({ success: true, data: design });
}));

router.put('/:id', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await supabase
    .from('designs')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (fetchErr || !existing) throw new AppError('Design not found', 404, 'DESIGN_NOT_FOUND');
  if (existing.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const nextVersion = Number(existing.current_version) + 1;
  const { name, configJson, canvasJson, previewDataUrl, notes } = req.body;

  const { data: updated, error: updErr } = await supabase
    .from('designs')
    .update({
      ...(name ? { name } : {}),
      ...(configJson ? { config_json: configJson } : {}),
      ...(previewDataUrl ? { preview_url: previewDataUrl } : {}),
      current_version: nextVersion
    })
    .eq('id', existing.id)
    .select()
    .single();

  if (updErr) throw new AppError(updErr.message, 400, 'DESIGN_UPDATE_FAILED');

  await supabase.from('design_versions').insert({
    design_id: existing.id,
    version_number: nextVersion,
    canvas_json: canvasJson || {},
    preview_path: previewDataUrl || existing.preview_url,
    notes: notes || `Revision v${nextVersion}`,
    created_by: req.user.id
  });

  res.json({ success: true, data: updated });
}));

// Artwork Upload (PDF, SVG, PNG, AI) with MIME/content checks & SVG sanitization
router.post('/upload-artwork', requireAuth, upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('No artwork file uploaded', 400, 'NO_FILE');
  }

  const ext = path.extname(req.file.originalname).toLowerCase();
  if (!ALLOWED_ARTWORK_EXT.has(ext)) {
    throw new AppError('Unsupported file format. Allowed: PNG, JPG, SVG, PDF, AI', 400, 'UNSUPPORTED_FILE');
  }

  let fileBuffer = req.file.buffer;
  let previewSupported = true;
  let previewNotice = null;
  let sanitizedSvg = null;
  let contentType = req.file.mimetype || 'application/octet-stream';

  if (ext === '.png') {
    const isPng = fileBuffer.length >= 4 &&
      fileBuffer[0] === 0x89 && fileBuffer[1] === 0x50 && fileBuffer[2] === 0x4e && fileBuffer[3] === 0x47;
    if (!isPng) {
      throw new AppError('Invalid PNG file signature', 400, 'INVALID_PNG');
    }
    contentType = 'image/png';
  } else if (ext === '.jpg' || ext === '.jpeg') {
    const isJpg = fileBuffer.length >= 3 &&
      fileBuffer[0] === 0xff && fileBuffer[1] === 0xd8 && fileBuffer[2] === 0xff;
    if (!isJpg) {
      throw new AppError('Invalid JPEG file signature', 400, 'INVALID_JPEG');
    }
    contentType = 'image/jpeg';
  } else if (ext === '.svg') {
    const raw = fileBuffer.toString('utf8');
    if (!raw.includes('<svg')) {
      throw new AppError('Invalid SVG file content', 400, 'INVALID_SVG');
    }
    sanitizedSvg = sanitizeSvg(raw);
    fileBuffer = Buffer.from(sanitizedSvg, 'utf8');
    contentType = 'image/svg+xml';
  } else if (ext === '.pdf') {
    if (!fileBuffer.slice(0, 4).toString('utf8').startsWith('%PDF')) {
      throw new AppError('Invalid PDF signature', 400, 'INVALID_PDF');
    }
    previewSupported = false;
    previewNotice = 'Original PDF preserved. Vector/PDF files are verified by prepress during proofing.';
    contentType = 'application/pdf';
  } else if (ext === '.ai') {
    const head = fileBuffer.slice(0, 8).toString('utf8');
    if (!head.startsWith('%PDF') && !head.startsWith('%!PS')) {
      throw new AppError('Invalid Adobe Illustrator (.ai) file signature', 400, 'INVALID_AI');
    }
    previewSupported = false;
    previewNotice = 'Adobe Illustrator (.ai) original file preserved. Browser preview is not supported for .ai files; our prepress team will generate your V1 proof.';
    contentType = 'application/postscript';
  }

  const safeName = `${Date.now()}_${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const objectPath = `${req.user.id}/${safeName}`;
  const storageRef = await uploadBufferToBucket('artwork-uploads', objectPath, fileBuffer, contentType);

  res.status(201).json({
    success: true,
    data: {
      originalName: req.file.originalname,
      storageRef,
      storedPath: `/api/designs/uploads/${req.user.id}/${safeName}`,
      extension: ext,
      sizeBytes: fileBuffer.length,
      previewSupported,
      previewNotice,
      ...(sanitizedSvg ? { sanitizedSvg } : {})
    }
  });
}));

router.get('/uploads/:userId/:filename', requireAuth, asyncHandler(async (req, res) => {
  if (req.params.userId !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const safeFile = path.basename(req.params.filename);
  const buffer = await downloadBufferFromStorageRef(`artwork-uploads/${req.params.userId}/${safeFile}`);
  res.send(buffer);
}));

// Export saved design as PNG or PDF
router.post('/:id/export', requireAuth, asyncHandler(async (req, res) => {
  const format = req.body?.format === 'pdf' ? 'pdf' : 'png';
  const supabase = getSupabaseAdmin();
  const { data: design, error } = await supabase
    .from('designs')
    .select('*, product:products(*), design_versions(*)')
    .eq('id', req.params.id)
    .single();

  if (error || !design) throw new AppError('Design not found', 404, 'DESIGN_NOT_FOUND');
  if (design.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const latestVer = (design.design_versions || []).sort((a, b) => b.version_number - a.version_number)[0];
  const product = design.product;
  const generated = await generateOrderProductionFiles({
    orderNumber: `DESIGN-${design.id.slice(0, 8)}`,
    productType: product?.name || 'CustomDesign',
    widthMm: Number(design.config_json?.widthMm || product?.default_width_mm || 100),
    heightMm: Number(design.config_json?.heightMm || product?.default_height_mm || 100),
    bleedMm: Number(product?.bleed_mm ?? 3),
    safeMarginMm: Number(product?.safe_margin_mm ?? 5),
    dpi: 150,
    canvasJson: latestVer?.canvas_json || { objects: [] },
    subDir: 'exports'
  });

  const target = format === 'pdf' ? generated.pdf : generated.png;
  res.download(target.filePath, target.fileName);
}));

export default router;
