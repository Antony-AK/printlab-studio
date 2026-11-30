import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
  formatProductionFilename,
  applyVariableDataToCanvas,
  canvasJsonToSvg,
  generateOrderProductionFiles
} from '../src/services/printFileGenerator.js';

describe('Print-File Generation Engine', () => {
  it('formats production filenames according to OrderID_ProductType_Date_Output convention', () => {
    const name = formatProductionFilename({
      orderNumber: 'DH-1001',
      productType: 'Labels & Stickers',
      date: '2026-11-25',
      outputType: 'Print',
      ext: 'pdf'
    });
    assert.equal(name, 'DH-1001_LabelsStickers_2026-11-25_Print.pdf');
  });

  it('replaces {{placeholders}} and applies shrink-to-fit for long values', () => {
    const template = {
      objects: [
        { type: 'i-text', text: '{{bib_number}}', fontSize: 100, maxChars: 5 },
        { type: 'i-text', text: '{{athlete_name}}', fontSize: 30, maxChars: 12 }
      ]
    };
    const merged = applyVariableDataToCanvas(template, {
      bib_number: '1042',
      athlete_name: 'ALEXANDER HAMILTON-SMITH'
    });
    assert.equal(merged.objects[0].text, '1042');
    assert.equal(merged.objects[0].fontSize, 100);
    assert.equal(merged.objects[1].text, 'ALEXANDER HAMILTON-SMITH');
    assert.ok(merged.objects[1].fontSize < 30, 'Expected fontSize to shrink for long name');
  });

  it('generates real PDF, PNG, and metadata JSON files with correct dimensions', async () => {
    const result = await generateOrderProductionFiles({
      orderNumber: 'DH-TEST-001',
      productType: 'Stickers',
      widthMm: 80,
      heightMm: 80,
      bleedMm: 3,
      dpi: 150,
      canvasJson: {
        objects: [
          { type: 'rect', left: 20, top: 20, width: 200, height: 100, fill: '#D97706' },
          { type: 'i-text', left: 40, top: 50, text: 'TEST PRINT', fontSize: 28, fill: '#141416' }
        ]
      }
    });

    const pdfStat = await fs.stat(result.pdf.filePath);
    const pngStat = await fs.stat(result.png.filePath);
    const metaStat = await fs.stat(result.metadataFile.filePath);

    assert.ok(pdfStat.size > 500, 'PDF should be non-empty');
    assert.ok(pngStat.size > 500, 'PNG should be non-empty');
    assert.ok(metaStat.size > 50, 'Metadata JSON should be non-empty');
    assert.equal(result.metadata.dimensions.totalWidthMm, 86);
  });

  it('renders uploaded PNG data URLs, Fabric groups, rotation, and blocks remote SSRF URLs', async () => {
    // 1x1 transparent PNG data URL
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const svg = canvasJsonToSvg({
      widthMm: 100,
      heightMm: 100,
      bleedMm: 3,
      dpi: 150,
      canvasJson: {
        width: 500,
        height: 500,
        objects: [
          { type: 'image', left: 20, top: 20, width: 100, height: 100, src: tinyPng, angle: 15 },
          { type: 'image', left: 50, top: 50, width: 100, height: 100, src: 'https://evil.example.com/ssrf.png' },
          {
            type: 'group',
            left: 100,
            top: 100,
            width: 200,
            height: 200,
            objects: [
              { type: 'circle', left: -50, top: -50, radius: 30, fill: '#D97706' },
              { type: 'i-text', left: -40, top: 10, text: 'GROUPED', fontSize: 20, fill: '#141416' }
            ]
          }
        ]
      }
    });

    assert.ok(svg.includes('<image '), 'Expected safe data:image/png to render in SVG');
    assert.ok(svg.includes('<g'), 'Expected Fabric group to render in SVG');
    assert.ok(svg.includes('GROUPED'), 'Expected grouped text to render');
    assert.ok(!svg.includes('evil.example.com'), 'Expected remote HTTP(S) image URL to be blocked');
  });
});
