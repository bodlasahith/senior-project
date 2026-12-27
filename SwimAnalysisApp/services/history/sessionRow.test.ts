import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildSessionRow } from './sessionRow.ts';

test('Apple Watch swim shows source, distance, strokes and efficiency', () => {
  const row = buildSessionRow(
    {
      startTime: '2026-12-20T15:00:00Z',
      source: 'appleHealth',
      metrics: { distanceMeters: 1499.6 },
      summary: { totalStrokes: 640 },
      efficiency: { score: 72.345 },
    },
    'en-US'
  );
  assert.equal(row.detail, 'Apple Watch · 1500 m · 640 strokes');
  assert.equal(row.efficiency, '72.3%');
  assert.match(row.date, /Dec 20/);
});

test('demo label wins over source and missing numbers fall back', () => {
  const row = buildSessionRow({ demo: true, source: 'appleHealth', summary: { totalStrokes: 1 } });
  assert.equal(row.detail, 'Demo · 1 stroke');
  assert.equal(row.efficiency, '--');
  assert.equal(row.date, 'Unknown date');
});

test('phone session with no data', () => {
  const row = buildSessionRow({ startTime: 'not a date', metrics: null, summary: null, efficiency: { score: 0 } });
  assert.equal(row.detail, '0 strokes');
  assert.equal(row.efficiency, '--');
  assert.equal(row.date, 'Unknown date');
});
