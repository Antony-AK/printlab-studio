import { Router } from 'express';
import path from 'node:path';
import multer from 'multer';
import { getSupabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../utils/errors.js';
import { parseCsvBuffer, validateCsvRows, processCsvBatch } from '../services/csvProcessor.js';
import {
  uploadBufferToBucket,
  uploadLocalFileToBucket,
  downloadBufferFromStorageRef
} from '../services/storageService.js';

const router = Router();

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB max
});

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('csv_jobs')
    .select('*, product:products(id, name)')
    .eq('customer_id', req.user.id)
    .order('created_at', { ascending: false });

  if (error) throw new AppError(error.message, 500, 'DB_ERROR');
  res.json({ success: true, data });
}));

router.post('/upload', requireAuth, csvUpload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('CSV file is required', 400, 'NO_FILE');
  const { productId, orderId, designId } = req.body;
  if (!productId) throw new AppError('productId is required', 400, 'PRODUCT_REQUIRED');

  const { headers, rows } = parseCsvBuffer(req.file.buffer);

  const safeCsvName = `${Date.now()}_${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storedPath = await uploadBufferToBucket('csv-jobs', `${req.user.id}/uploads/${safeCsvName}`, req.file.buffer, 'text/csv');

  const supabase = getSupabaseAdmin();
  const { data: job, error } = await supabase
    .from('csv_jobs')
    .insert({
      order_id: orderId || null,
      customer_id: req.user.id,
      product_id: productId,
      design_id: designId || null,
      original_filename: req.file.originalname,
      file_path: storedPath,
      headers,
      total_rows: rows.length,
      status: 'uploaded'
    })
    .select()
    .single();

  if (error) throw new AppError(error.message, 400, 'CSV_JOB_CREATE_FAILED');

  res.status(201).json({
    success: true,
    data: {
      job,
      headers,
      previewRows: rows.slice(0, 5),
      totalRows: rows.length
    }
  });
}));

router.post('/:id/validate', requireAuth, asyncHandler(async (req, res) => {
  const { columnMapping, requiredFields = [], uniqueField = null } = req.body;
  const supabase = getSupabaseAdmin();

  const { data: job, error } = await supabase
    .from('csv_jobs')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error || !job) throw new AppError('CSV job not found', 404, 'CSV_JOB_NOT_FOUND');
  if (job.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const buffer = await downloadBufferFromStorageRef(job.file_path);
  const { rows } = parseCsvBuffer(buffer);

  const result = validateCsvRows({
    rows,
    columnMapping: columnMapping || {},
    requiredFields,
    uniqueField
  });

  // Replace existing rows for this job
  await supabase.from('csv_job_rows').delete().eq('csv_job_id', job.id);
  const rowInserts = result.rows.map((r) => ({
    csv_job_id: job.id,
    row_index: r.rowIndex,
    row_data: r.mappedData,
    status: r.status,
    error_message: r.errorMessage
  }));
  if (rowInserts.length > 0) {
    await supabase.from('csv_job_rows').insert(rowInserts);
  }

  const { data: updatedJob } = await supabase
    .from('csv_jobs')
    .update({
      column_mapping: columnMapping || {},
      total_rows: result.totalRows,
      valid_rows: result.validRows,
      invalid_rows: result.invalidRows,
      status: 'validated'
    })
    .eq('id', job.id)
    .select()
    .single();

  res.json({
    success: true,
    data: {
      job: updatedJob,
      summary: {
        totalRows: result.totalRows,
        validRows: result.validRows,
        invalidRows: result.invalidRows
      },
      rows: result.rows.slice(0, 50)
    }
  });
}));

router.post('/:id/process', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: job, error } = await supabase
    .from('csv_jobs')
    .select('*, product:products(*), design:designs(*, design_versions(*))')
    .eq('id', req.params.id)
    .single();

  if (error || !job) throw new AppError('CSV job not found', 404, 'CSV_JOB_NOT_FOUND');
  if (job.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const { data: validRows } = await supabase
    .from('csv_job_rows')
    .select('*')
    .eq('csv_job_id', job.id)
    .eq('status', 'valid')
    .order('row_index', { ascending: true });

  if (!validRows || validRows.length === 0) {
    throw new AppError('No valid rows to process. Please validate your CSV first.', 400, 'NO_VALID_ROWS');
  }

  await supabase.from('csv_jobs').update({ status: 'processing' }).eq('id', job.id);

  // Determine canvas template
  let canvasJson = job.design?.design_versions?.sort((a, b) => b.version_number - a.version_number)?.[0]?.canvas_json;
  if (!canvasJson) {
    const { data: tpl } = await supabase
      .from('design_templates')
      .select('canvas_json')
      .eq('product_id', job.product_id)
      .limit(1)
      .single();
    canvasJson = tpl?.canvas_json || {
      objects: [
        { type: 'i-text', left: 100, top: 140, text: '{{bib_number}}', fontSize: 96, fill: '#141416', fontWeight: 'bold' },
        { type: 'i-text', left: 100, top: 260, text: '{{athlete_name}}', fontSize: 28, fill: '#D97706', fontWeight: 'bold' }
      ]
    };
  }

  const formattedRows = validRows.map((r) => ({ rowIndex: r.row_index, mappedData: r.row_data }));
  const { zipPath, generatedFiles } = await processCsvBatch({
    jobId: job.id,
    orderNumber: job.id.slice(0, 8).toUpperCase(),
    product: job.product,
    canvasJson,
    validRows: formattedRows
  });

  for (const gf of generatedFiles) {
    await supabase
      .from('csv_job_rows')
      .update({ status: 'generated', output_file_path: gf.pdfPath })
      .eq('csv_job_id', job.id)
      .eq('row_index', gf.rowIndex);
  }

  const zipStorageRef = await uploadLocalFileToBucket(
    'csv-jobs',
    `${job.customer_id}/outputs/${path.basename(zipPath)}`,
    zipPath,
    'application/zip'
  );

  const { data: completedJob } = await supabase
    .from('csv_jobs')
    .update({ status: 'completed', output_archive_path: zipStorageRef })
    .eq('id', job.id)
    .select()
    .single();

  res.json({
    success: true,
    data: {
      job: completedJob,
      generatedCount: generatedFiles.length,
      downloadUrl: `/api/csv/${job.id}/download`
    }
  });
}));

router.get('/:id/download', requireAuth, asyncHandler(async (req, res) => {
  const supabase = getSupabaseAdmin();
  const { data: job } = await supabase
    .from('csv_jobs')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (!job || !job.output_archive_path) {
    throw new AppError('Processed CSV archive not found', 404, 'ARCHIVE_NOT_FOUND');
  }
  if (job.customer_id !== req.user.id && req.user.role !== 'admin') {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  const zipBuffer = await downloadBufferFromStorageRef(job.output_archive_path);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${path.basename(job.output_archive_path)}"`);
  res.send(zipBuffer);
}));

export default router;
