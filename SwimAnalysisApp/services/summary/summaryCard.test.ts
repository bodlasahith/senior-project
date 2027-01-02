import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildSummaryCard, formatDuration, formatPace, formatPaceClock } from './summaryCard.ts';

test('formatDuration handles minutes and hours', () => {
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatDuration(-3), '0:00');
});

test('formatPace rounds to whole seconds', () => {
  assert.equal(formatPace(119.6), '2:00 /100 m');
  assert.equal(formatPace(95), '1:35 /100 m');
});

test('buildSummaryCard fills an Apple Watch swim with HR', () => {
  const card = buildSummaryCard({
    duration: 1800,
    metrics: { distanceMeters: 1500.4, pacePer100mSec: 120, avgSwolf: 38.6 },
    efficiency: { score: 6.234, level: 'good' },
    recommendation: { recommendation: 'Lengthen your stroke' },
  });
  assert.deepEqual(card, {
    distance: '1500 m',
    duration: '30:00',
    pace: '2:00 /100 m',
    swolf: '39',
    efficiency: '6.2%',
    fix: 'Lengthen your stroke',
    demo: false,
  });
});

test('buildSummaryCard leaves missing numbers null', () => {
  const card = buildSummaryCard({ duration: 600, efficiency: { score: 0, level: 'no_data' }, demo: true });
  assert.equal(card.distance, null);
  assert.equal(card.pace, null);
  assert.equal(card.swolf, null);
  assert.equal(card.efficiency, null);
  assert.equal(card.fix, null);
  assert.equal(card.demo, true);
});

test('formatPaceClock rounds before splitting minutes and seconds', () => {
  assert.equal(formatPaceClock(119.6), '2:00');
  assert.equal(formatPaceClock(95.2), '1:35');
});

test('formatDuration handles fractional and hour-long swims', () => {
  assert.equal(formatDuration(1834.7), '30:35');
  assert.equal(formatDuration(4500), '1:15:00');
});
