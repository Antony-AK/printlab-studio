import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvBuffer, validateCsvRows } from '../src/services/csvProcessor.js';

describe('CSV Variable-Data Processor', () => {
  it('parses headers and detects empty rows, missing required fields, and duplicates', () => {
    const csv = [
      'bib_no,name,cat',
      '101,Alice,10K',
      '102,,10K',
      ',,',
      '101,Bob,21K'
    ].join('\n');

    const { headers, rows } = parseCsvBuffer(Buffer.from(csv, 'utf8'));
    assert.deepEqual(headers, ['bib_no', 'name', 'cat']);
    assert.equal(rows.length, 4);

    const validated = validateCsvRows({
      rows,
      columnMapping: { bib_number: 'bib_no', athlete_name: 'name', category: 'cat' },
      requiredFields: ['bib_number', 'athlete_name'],
      uniqueField: 'bib_number'
    });

    assert.equal(validated.totalRows, 4);
    assert.equal(validated.validRows, 1);
    assert.equal(validated.invalidRows, 3);
    assert.match(validated.rows[1].errorMessage, /Missing required value/);
    assert.match(validated.rows[2].errorMessage, /Empty row/);
    assert.match(validated.rows[3].errorMessage, /Duplicate bib_number/);
  });
});
