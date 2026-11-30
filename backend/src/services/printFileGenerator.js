import fs from 'node:fs/promises';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import { env } from '../config/env.js';

const MM_TO_PT = 72 / 25.4;

export function mmToPt(mm) {
  return Number(mm) * MM_TO_PT;
}

export function mmToPx(mm, dpi = 300) {
  return Math.max(1, Math.round((Number(mm) / 25.4) * Number(dpi)));
}

export function formatProductionFilename({ orderNumber, productType, date = new Date(), outputType, ext }) {
  const safeOrder = String(orderNumber).replace(/[^a-zA-Z0-9_-]/g, '');
  const safeType = String(productType)
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, 24) || 'Product';
  const isoDate = date instanceof Date ? date.toISOString().slice(0, 10) : String(date).slice(0, 10);
  return `${safeOrder}_${safeType}_${isoDate}_${outputType}.${ext}`;
}

/**
 * Replaces {{placeholder}} tokens in Fabric.js canvas JSON with row data.
 */
export function applyVariableDataToCanvas(canvasJson, rowData = {}) {
  const cloned = JSON.parse(JSON.stringify(canvasJson || { objects: [] }));
  if (!Array.isArray(cloned.objects)) {
    cloned.objects = [];
  }

  cloned.objects = cloned.objects.map((obj) => {
    if ((obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox') && typeof obj.text === 'string') {
      let updatedText = obj.text;
      for (const [key, value] of Object.entries(rowData)) {
        const pattern = new RegExp(`\\{\\{\\s*${escapeRegExp(key)}\\s*\\}\\}`, 'gi');
        updatedText = updatedText.replace(pattern, String(value ?? ''));
      }
      // Shrink-to-fit heuristic if text grew longer than original placeholder
      const maxChars = obj.maxChars || 18;
      let fontSize = Number(obj.fontSize || 24);
      if (updatedText.length > maxChars && fontSize > 10) {
        fontSize = Math.max(10, Math.floor((fontSize * maxChars) / updatedText.length));
      }
      return { ...obj, text: updatedText, fontSize };
    }
    return obj;
  });

  return cloned;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isSafeDataImageUrl(src) {
  if (typeof src !== 'string') return false;
  return /^data:image\/(png|jpeg|jpg|webp|svg\+xml);(base64|utf8|charset=utf-8),/i.test(src);
}

function renderFabricObjectToSvg(obj, { scaleX, scaleY, offsetX = 0, offsetY = 0 }) {
  if (!obj || obj.visible === false) return '';

  const left = offsetX + Number(obj.left || 0) * scaleX;
  const top = offsetY + Number(obj.top || 0) * scaleY;
  const objScaleX = Number(obj.scaleX || 1);
  const objScaleY = Number(obj.scaleY || 1);
  const angle = Number(obj.angle || 0);
  const opacity = obj.opacity !== undefined ? Number(obj.opacity) : 1;
  const fill = escapeXml(obj.fill || '#141416');
  const strokeAttr = obj.stroke
    ? ` stroke="${escapeXml(obj.stroke)}" stroke-width="${(Number(obj.strokeWidth || 1) * Math.min(scaleX, scaleY)).toFixed(2)}"`
    : '';
  const opacityAttr = opacity < 1 ? ` opacity="${opacity.toFixed(2)}"` : '';
  const rotateAttr = angle !== 0 ? ` transform="rotate(${angle.toFixed(2)} ${left.toFixed(2)} ${top.toFixed(2)})"` : '';

  if (obj.type === 'rect') {
    const w = Number(obj.width || 100) * objScaleX * scaleX;
    const h = Number(obj.height || 100) * objScaleY * scaleY;
    const rx = Number(obj.rx || 0) * scaleX;
    return `<rect x="${left.toFixed(2)}" y="${top.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${rx.toFixed(2)}" fill="${fill}"${strokeAttr}${opacityAttr}${rotateAttr} />`;
  }

  if (obj.type === 'circle') {
    const r = Number(obj.radius || 40) * Math.max(objScaleX, objScaleY) * Math.min(scaleX, scaleY);
    return `<circle cx="${(left + r).toFixed(2)}" cy="${(top + r).toFixed(2)}" r="${r.toFixed(2)}" fill="${fill}"${strokeAttr}${opacityAttr}${rotateAttr} />`;
  }

  if (obj.type === 'i-text' || obj.type === 'text' || obj.type === 'textbox') {
    const fontSize = Number(obj.fontSize || 24) * objScaleY * Math.min(scaleX, scaleY);
    const weight = obj.fontWeight === 'bold' ? 'bold' : 'normal';
    const family = escapeXml(obj.fontFamily || 'sans-serif');
    const text = escapeXml(obj.text || '');
    const letterSpacing = obj.charSpacing ? ` letter-spacing="${(Number(obj.charSpacing) / 1000).toFixed(3)}em"` : '';
    return `<text x="${left.toFixed(2)}" y="${(top + fontSize * 0.85).toFixed(2)}" font-family="${family}" font-size="${fontSize.toFixed(2)}" font-weight="${weight}" fill="${fill}"${letterSpacing}${opacityAttr}${rotateAttr}>${text}</text>`;
  }

  if (obj.type === 'image') {
    if (!isSafeDataImageUrl(obj.src)) {
      // Reject remote HTTP(S) or local file:// URLs for security
      return '';
    }
    const w = Number(obj.width || 100) * objScaleX * scaleX;
    const h = Number(obj.height || 100) * objScaleY * scaleY;
    return `<image x="${left.toFixed(2)}" y="${top.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" href="${escapeXml(obj.src)}" preserveAspectRatio="none"${opacityAttr}${rotateAttr} />`;
  }

  if (obj.type === 'path' && obj.path) {
    const pathData = Array.isArray(obj.path)
      ? obj.path.map((seg) => seg.join(' ')).join(' ')
      : String(obj.path);
    const tAttr = `translate(${left.toFixed(2)}, ${top.toFixed(2)}) scale(${(objScaleX * scaleX).toFixed(4)}, ${(objScaleY * scaleY).toFixed(4)})${angle !== 0 ? ` rotate(${angle.toFixed(2)})` : ''}`;
    return `<path d="${escapeXml(pathData)}" fill="${fill}"${strokeAttr}${opacityAttr} transform="${tAttr}" />`;
  }

  if (obj.type === 'group' && Array.isArray(obj.objects)) {
    const gw = Number(obj.width || 0);
    const gh = Number(obj.height || 0);
    const childScaleX = scaleX * objScaleX;
    const childScaleY = scaleY * objScaleY;
    const groupCenterX = left + (gw * childScaleX) / 2;
    const groupCenterY = top + (gh * childScaleY) / 2;

    const childrenSvg = obj.objects
      .map((child) =>
        renderFabricObjectToSvg(child, {
          scaleX: childScaleX,
          scaleY: childScaleY,
          offsetX: groupCenterX,
          offsetY: groupCenterY
        })
      )
      .join('\n  ');

    return `<g${opacityAttr}${rotateAttr}>\n  ${childrenSvg}\n  </g>`;
  }

  return '';
}

/**
 * Renders a Fabric.js canvas JSON + dimensions into an SVG string for Sharp/PNG conversion.
 */
export function canvasJsonToSvg({ canvasJson, widthMm, heightMm, bleedMm = 0, dpi = 150, designCanvasWidth = 600, designCanvasHeight = 400 }) {
  const totalWidthMm = Number(widthMm) + Number(bleedMm) * 2;
  const totalHeightMm = Number(heightMm) + Number(bleedMm) * 2;
  const pxW = mmToPx(totalWidthMm, dpi);
  const pxH = mmToPx(totalHeightMm, dpi);

  const trimPxX = mmToPx(bleedMm, dpi);
  const trimPxY = mmToPx(bleedMm, dpi);
  const trimPxW = mmToPx(widthMm, dpi);
  const trimPxH = mmToPx(heightMm, dpi);

  const srcW = Number(canvasJson?.width || designCanvasWidth || 600);
  const srcH = Number(canvasJson?.height || designCanvasHeight || 400);
  const scaleX = trimPxW / srcW;
  const scaleY = trimPxH / srcH;

  const objects = Array.isArray(canvasJson?.objects) ? canvasJson.objects : [];
  const svgElements = objects
    .map((obj) => renderFabricObjectToSvg(obj, { scaleX, scaleY, offsetX: trimPxX, offsetY: trimPxY }))
    .filter(Boolean)
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxW}" height="${pxH}" viewBox="0 0 ${pxW} ${pxH}">
  <rect width="${pxW}" height="${pxH}" fill="#FFFFFF" />
  ${svgElements}
</svg>`;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates high-res Print PDF, PNG Preview, and Production Metadata JSON on disk.
 */
export async function generateOrderProductionFiles({
  orderNumber,
  productType,
  widthMm,
  heightMm,
  bleedMm = 3,
  safeMarginMm = 5,
  dpi = 300,
  canvasJson = { objects: [] },
  designCanvasWidth = 600,
  designCanvasHeight = 400,
  subDir = ''
}) {
  const safeOrderDir = String(orderNumber).replace(/[^a-zA-Z0-9_-]/g, '');
  const outDir = path.join(env.storageLocalDir, 'production', safeOrderDir, subDir);
  await fs.mkdir(outDir, { recursive: true });

  const now = new Date();
  const pdfName = formatProductionFilename({ orderNumber, productType, date: now, outputType: 'Print', ext: 'pdf' });
  const pngName = formatProductionFilename({ orderNumber, productType, date: now, outputType: 'Preview', ext: 'png' });
  const metaName = formatProductionFilename({ orderNumber, productType, date: now, outputType: 'Metadata', ext: 'json' });

  const pdfPath = path.join(outDir, pdfName);
  const pngPath = path.join(outDir, pngName);
  const metaPath = path.join(outDir, metaName);

  // 1. Render PNG via Sharp from SVG
  const svgString = canvasJsonToSvg({
    canvasJson,
    widthMm,
    heightMm,
    bleedMm,
    dpi: Math.min(dpi, 300),
    designCanvasWidth,
    designCanvasHeight
  });
  await sharp(Buffer.from(svgString)).png({ compressionLevel: 6 }).toFile(pngPath);

  // 2. Render Print-Ready PDF via PDFKit with exact mm -> pt dimensions & crop marks
  const totalWidthPt = mmToPt(Number(widthMm) + Number(bleedMm) * 2);
  const totalHeightPt = mmToPt(Number(heightMm) + Number(bleedMm) * 2);
  const bleedPt = mmToPt(bleedMm);
  const trimWidthPt = mmToPt(widthMm);
  const trimHeightPt = mmToPt(heightMm);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [totalWidthPt, totalHeightPt],
      margin: 0,
      info: {
        Title: `${orderNumber} - ${productType} Print File`,
        Author: 'Digital Heroes Web-to-Print Engine',
        Creator: 'Digital Heroes Production Pipeline'
      }
    });

    const stream = doc.pipe(fsSyncCreateWriteStream(pdfPath));
    stream.on('finish', resolve);
    stream.on('error', reject);

    // White print background
    doc.rect(0, 0, totalWidthPt, totalHeightPt).fill('#FFFFFF');

    // Draw rasterized high-res artwork inside full bleed box
    doc.image(pngPath, 0, 0, { width: totalWidthPt, height: totalHeightPt });

    // Subtle trim/crop marks in bleed margin if bleedMm > 0
    if (bleedPt > 2) {
      doc.save();
      doc.strokeColor('#000000').lineWidth(0.35);
      const mark = Math.min(bleedPt * 0.8, 10);
      // Top-left
      doc.moveTo(bleedPt, 0).lineTo(bleedPt, mark).stroke();
      doc.moveTo(0, bleedPt).lineTo(mark, bleedPt).stroke();
      // Top-right
      doc.moveTo(bleedPt + trimWidthPt, 0).lineTo(bleedPt + trimWidthPt, mark).stroke();
      doc.moveTo(totalWidthPt - mark, bleedPt).lineTo(totalWidthPt, bleedPt).stroke();
      // Bottom-left
      doc.moveTo(bleedPt, totalHeightPt - mark).lineTo(bleedPt, totalHeightPt).stroke();
      doc.moveTo(0, bleedPt + trimHeightPt).lineTo(mark, bleedPt + trimHeightPt).stroke();
      // Bottom-right
      doc.moveTo(bleedPt + trimWidthPt, totalHeightPt - mark).lineTo(bleedPt + trimWidthPt, totalHeightPt).stroke();
      doc.moveTo(totalWidthPt - mark, bleedPt + trimHeightPt).lineTo(totalWidthPt, bleedPt + trimHeightPt).stroke();
      doc.restore();
    }

    doc.end();
  });

  // 3. Write Production Metadata JSON
  const metadata = {
    orderNumber,
    productType,
    generatedAt: now.toISOString(),
    dimensions: {
      trimWidthMm: Number(widthMm),
      trimHeightMm: Number(heightMm),
      bleedMm: Number(bleedMm),
      safeMarginMm: Number(safeMarginMm),
      totalWidthMm: Number(widthMm) + Number(bleedMm) * 2,
      totalHeightMm: Number(heightMm) + Number(bleedMm) * 2
    },
    dpi: Number(dpi),
    pixelDimensions: {
      widthPx: mmToPx(Number(widthMm) + Number(bleedMm) * 2, dpi),
      heightPx: mmToPx(Number(heightMm) + Number(bleedMm) * 2, dpi)
    },
    files: {
      pdf: pdfName,
      png: pngName,
      metadata: metaName
    }
  };
  await fs.writeFile(metaPath, JSON.stringify(metadata, null, 2), 'utf8');

  return {
    outDir,
    pdf: { fileName: pdfName, filePath: pdfPath },
    png: { fileName: pngName, filePath: pngPath },
    metadataFile: { fileName: metaName, filePath: metaPath },
    metadata
  };
}

import { createWriteStream as fsSyncCreateWriteStream } from 'node:fs';

/**
 * Generates a customer invoice PDF and returns the file path.
 */
export async function generateInvoicePdf({ invoiceNumber, order, items, customer }) {
  const outDir = path.join(env.storageLocalDir, 'invoices');
  await fs.mkdir(outDir, { recursive: true });
  const filePath = path.join(outDir, `${invoiceNumber}.pdf`);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const stream = doc.pipe(fsSyncCreateWriteStream(filePath));
    stream.on('finish', resolve);
    stream.on('error', reject);

    // Header
    doc.fontSize(20).fillColor('#141416').text('DIGITAL HEROES', 48, 48);
    doc.fontSize(10).fillColor('#52525B').text('Industrial Web-to-Print Manufacturing', 48, 72);

    doc.fontSize(16).fillColor('#141416').text('TAX INVOICE', 400, 48, { align: 'right' });
    doc.fontSize(10).fillColor('#52525B')
      .text(`Invoice: ${invoiceNumber}`, 360, 70, { align: 'right' })
      .text(`Order: ${order.order_number}`, 360, 85, { align: 'right' })
      .text(`Date: ${new Date(order.created_at || Date.now()).toISOString().slice(0, 10)}`, 360, 100, { align: 'right' });

    doc.moveTo(48, 125).lineTo(547, 125).strokeColor('#E4E4E7').stroke();

    // Billed To
    doc.fontSize(10).fillColor('#71717A').text('BILLED TO', 48, 140);
    doc.fontSize(11).fillColor('#141416').text(customer.full_name || customer.email, 48, 156);
    if (customer.company) doc.fontSize(10).fillColor('#52525B').text(customer.company, 48, 172);
    doc.fontSize(10).fillColor('#52525B').text(customer.email, 48, 188);

    // Line items table
    let y = 235;
    doc.rect(48, y, 499, 24).fill('#141416');
    doc.fontSize(9).fillColor('#F4F1EA')
      .text('PRODUCT / SPECIFICATION', 58, y + 7)
      .text('QTY', 330, y + 7, { width: 50, align: 'right' })
      .text('UNIT (INR)', 390, y + 7, { width: 70, align: 'right' })
      .text('TOTAL (INR)', 470, y + 7, { width: 68, align: 'right' });

    y += 32;
    for (const item of items) {
      const unitInr = (Number(item.unit_price_paise) / 100).toFixed(2);
      const totalInr = (Number(item.total_paise) / 100).toFixed(2);
      const dims = item.config_json?.widthMm && item.config_json?.heightMm
        ? ` (${item.config_json.widthMm}x${item.config_json.heightMm}mm)`
        : '';

      doc.fontSize(10).fillColor('#141416').text(`${item.product_name_snapshot}${dims}`, 58, y, { width: 260 });
      doc.text(String(item.quantity), 330, y, { width: 50, align: 'right' });
      doc.text(`₹${unitInr}`, 390, y, { width: 70, align: 'right' });
      doc.text(`₹${totalInr}`, 470, y, { width: 68, align: 'right' });
      y += 26;
    }

    y += 16;
    doc.moveTo(320, y).lineTo(547, y).strokeColor('#E4E4E7').stroke();
    y += 12;

    const fmt = (p) => `₹${(Number(p || 0) / 100).toFixed(2)}`;
    doc.fontSize(10).fillColor('#52525B').text('Subtotal:', 350, y).text(fmt(order.subtotal_paise), 460, y, { width: 78, align: 'right' });
    y += 18;
    doc.text('Discount:', 350, y).text(`-${fmt(order.discount_paise)}`, 460, y, { width: 78, align: 'right' });
    y += 18;
    doc.text('Tax (GST):', 350, y).text(fmt(order.tax_paise), 460, y, { width: 78, align: 'right' });
    y += 22;
    doc.fontSize(12).fillColor('#141416').text('Grand Total:', 350, y).text(fmt(order.total_paise), 460, y, { width: 78, align: 'right' });

    doc.end();
  });

  return filePath;
}
