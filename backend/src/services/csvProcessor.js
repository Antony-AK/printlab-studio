import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import archiver from 'archiver';
import { AppError } from '../utils/errors.js';
import { applyVariableDataToCanvas, generateOrderProductionFiles } from './printFileGenerator.js';
import { env } from '../config/env.js';

const MAX_CSV_ROWS = 2000;

export function parseCsvBuffer(buffer) {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const records = parse(text, {
    columns: true,
    skip_empty_lines: false,
    trim: true
  });

  if (!Array.isArray(records) || records.length === 0) {
    throw new AppError('CSV file contains no data rows', 400, 'EMPTY_CSV');
  }
  if (records.length > MAX_CSV_ROWS) {
    throw new AppError(`CSV exceeds maximum limit of ${MAX_CSV_ROWS} rows`, 400, 'CSV_TOO_LARGE');
  }

  const headers = Object.keys(records[0]);
  return { headers, rows: records };
}

export function validateCsvRows({ rows, columnMapping, requiredFields = [], uniqueField = null }) {
  const seenKeys = new Set();
  const validated = [];
  let validCount = 0;
  let invalidCount = 0;

  rows.forEach((rawRow, idx) => {
    const rowIndex = idx + 1;
    const errors = [];

    // Check completely empty row
    const values = Object.values(rawRow).map((v) => String(v ?? '').trim());
    if (values.every((v) => v === '')) {
      errors.push('Empty row');
    }

    // Map columns -> template fields
    const mappedData = {};
    for (const [templateField, csvColumn] of Object.entries(columnMapping || {})) {
      if (csvColumn && csvColumn in rawRow) {
        mappedData[templateField] = String(rawRow[csvColumn] ?? '').trim();
      } else {
        mappedData[templateField] = '';
      }
    }

    for (const reqField of requiredFields) {
      if (!mappedData[reqField] || mappedData[reqField].length === 0) {
        errors.push(`Missing required value for "${reqField}"`);
      }
    }

    if (uniqueField && mappedData[uniqueField]) {
      const key = mappedData[uniqueField].toLowerCase();
      if (seenKeys.has(key)) {
        errors.push(`Duplicate ${uniqueField}: "${mappedData[uniqueField]}"`);
      } else {
        seenKeys.add(key);
      }
    }

    const isValid = errors.length === 0;
    if (isValid) validCount++;
    else invalidCount++;

    validated.push({
      rowIndex,
      rawRow,
      mappedData,
      status: isValid ? 'valid' : 'invalid',
      errorMessage: isValid ? null : errors.join('; ')
    });
  });

  return {
    totalRows: rows.length,
    validRows: validCount,
    invalidRows: invalidCount,
    rows: validated
  };
}

export async function processCsvBatch({
  jobId,
  orderNumber,
  product,
  canvasJson,
  validRows
}) {
  const batchDir = path.join(env.storageLocalDir, 'csv_outputs', jobId);
  await fs.mkdir(batchDir, { recursive: true });

  const generatedFiles = [];
  for (const row of validRows) {
    const mergedCanvas = applyVariableDataToCanvas(canvasJson, row.mappedData);
    const rowLabel = `row-${String(row.rowIndex).padStart(4, '0')}`;
    const result = await generateOrderProductionFiles({
      orderNumber: `${orderNumber || jobId}-${rowLabel}`,
      productType: product.name,
      widthMm: product.default_width_mm,
      heightMm: product.default_height_mm,
      bleedMm: product.bleed_mm,
      safeMarginMm: product.safe_margin_mm,
      dpi: Math.min(product.output_dpi || 150, 150), // 150 DPI for fast batch generation
      canvasJson: mergedCanvas,
      subDir: path.join('csv_batch', jobId)
    });
    generatedFiles.push({
      rowIndex: row.rowIndex,
      pdfPath: result.pdf.filePath,
      pdfName: result.pdf.fileName,
      pngPath: result.png.filePath
    });
  }

  const zipPath = path.join(batchDir, `${orderNumber || jobId}_variable_data_print.zip`);
  await new Promise((resolve, reject) => {
    const output = createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 6 } });
    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    for (const file of generatedFiles) {
      archive.file(file.pdfPath, { name: file.pdfName });
    }
    archive.finalize();
  });

  return { zipPath, generatedFiles };
}
