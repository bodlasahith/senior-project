// Run with: npm test  (node --test, native TypeScript type stripping)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  computeSwimMetrics,
  healthSessionId,
  mapSwimWorkout,
  strokeCountsByStyle,
  type HealthSwimWorkout,
} from './mapSwimWorkout.ts';

const lap = (startSec: number, lenSec: number, strokeCount: number | null, strokeStyle: any = 'Freestyle') => ({
  startDate: new Date(Date.UTC(2026, 10, 20, 7, 0, startSec)).toISOString(),
  endDate: new Date(Date.UTC(2026, 10, 20, 7, 0, startSec + lenSec)).toISOString(),
  strokeCount,
  strokeStyle,
});

// 4 × 25 m pool laps: 3 freestyle, 1 breaststroke, 2:00 total.
const poolSwim: HealthSwimWorkout = {
  uuid: 'ABC-123',
  startDate: '2026-11-20T07:00:00.000Z',
  endDate: '2026-11-20T07:02:00.000Z',
  durationSeconds: 120,
  distanceMeters: 100,
  strokeCount: 70,
  location: 'pool',
  poolLengthMeters: 25,
  laps: [lap(0, 28, 16), lap(30, 28, 16), lap(60, 28, 18), lap(90, 30, 20, 'Breaststroke')],
  heartRateSamples: [
    { bpm: 120, timestamp: '2026-11-20T07:00:30.000Z' },
    { bpm: 140, timestamp: '2026-11-20T07:01:00.000Z' },
    { bpm: 150, timestamp: '2026-11-20T07:01:30.000Z' },
  ],
};

test('maps a pool swim to a session with a stable id', () => {
  const s = mapSwimWorkout(poolSwim);
  assert.equal(s._id, 'health-ABC-123');
  assert.equal(s._id, healthSessionId('ABC-123'));
  assert.equal(s.source, 'appleHealth');
  assert.equal(s.duration, 120);
  assert.equal(s.summary.totalStrokes, 70);
  assert.deepEqual(s.summary.strokeCounts, { Freestyle: 50, Breaststroke: 20 });
  assert.equal(s.summary.dominantStroke, 'Freestyle');
  assert.equal(s.remoteId, null);
});

test('computes pace, SWOLF, stroke rate and heart rate', () => {
  const m = computeSwimMetrics(poolSwim);
  assert.equal(m.pacePer100mSec, 120);
  // (28+16 + 28+16 + 28+18 + 30+20) / 4 = 46
  assert.equal(m.avgSwolf, 46);
  assert.equal(m.strokeRate, 35);
  assert.equal(m.avgHeartRate, 137);
  assert.equal(m.maxHeartRate, 150);
  assert.equal(m.lapCount, 4);
  assert.equal(m.poolLengthMeters, 25);
});

test('handles a swim with no distance, laps, strokes or heart rate', () => {
  const bare: HealthSwimWorkout = {
    ...poolSwim,
    distanceMeters: null,
    strokeCount: null,
    location: 'openWater',
    laps: [],
    heartRateSamples: [],
  };
  const s = mapSwimWorkout(bare);
  assert.equal(s.summary.totalStrokes, 0);
  assert.equal(s.summary.dominantStroke, null);
  assert.deepEqual(s.metrics, {
    distanceMeters: null,
    pacePer100mSec: null,
    avgSwolf: null,
    strokeRate: null,
    avgHeartRate: null,
    maxHeartRate: null,
    lapCount: 0,
    poolLengthMeters: null,
  });
});

test('falls back to lap stroke totals and skips non-stroke styles', () => {
  const laps = [lap(0, 30, 15), lap(30, 40, null, 'Kickboard'), lap(70, 30, null, 'Backstroke')];
  const s = mapSwimWorkout({ ...poolSwim, strokeCount: null, laps });
  assert.equal(s.summary.totalStrokes, 15);
  assert.deepEqual(strokeCountsByStyle(laps), { Freestyle: 15, Backstroke: 1 });
  // SWOLF only uses laps with a stroke count.
  assert.equal(s.metrics.avgSwolf, 45);
});
