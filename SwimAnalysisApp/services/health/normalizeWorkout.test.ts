import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mapSwimWorkout } from './mapSwimWorkout.ts';
import { normalizeSwimWorkout, toMeters, type HKSwimWorkoutJSON } from './normalizeWorkout.ts';

const t = (sec: number) => new Date(Date.UTC(2026, 11, 1, 6, 0, sec));

// 2 × 25 yd pool laps, freestyle then backstroke, as HealthKit returns them.
const workout: HKSwimWorkoutJSON = {
  uuid: 'W-1',
  startDate: t(0),
  endDate: t(70),
  duration: { quantity: 70, unit: 's' },
  totalDistance: { quantity: 50, unit: 'yd' },
  totalSwimmingStrokeCount: { quantity: 34, unit: 'count' },
  events: [
    { type: 3, startDate: t(32), endDate: t(66), metadata: { HKSwimmingStrokeStyle: 3 } },
    { type: 7, startDate: t(0), endDate: t(66) }, // segment: ignored
    { type: 3, startDate: t(0), endDate: t(30), metadata: { HKSwimmingStrokeStyle: 2 } },
  ],
  metadata: { HKSwimmingLocationType: 1, HKLapLength: { quantity: 25, unit: 'yd' } },
};

const strokes = [
  { startDate: t(0), endDate: t(30), quantity: 16 },
  { startDate: t(32), endDate: t(66), quantity: 18 },
];
const hr = [
  { startDate: t(10), quantity: 128 },
  { startDate: t(40), quantity: 141.6 },
  { startDate: t(50), quantity: 0 },
];

test('normalizes a pool swim: laps in order, styles, strokes per lap, yards to meters', () => {
  const w = normalizeSwimWorkout(workout, strokes, hr);
  assert.equal(w.uuid, 'W-1');
  assert.equal(w.durationSeconds, 70);
  assert.equal(w.distanceMeters, 45.72);
  assert.equal(w.poolLengthMeters, 22.86);
  assert.equal(w.location, 'pool');
  assert.equal(w.strokeCount, 34);
  assert.deepEqual(
    w.laps.map((l) => [l.strokeStyle, l.strokeCount]),
    [['Freestyle', 16], ['Backstroke', 18]]
  );
  assert.deepEqual(w.heartRateSamples.map((s) => s.bpm), [128, 142]);
});

test('feeds the mapper end to end', () => {
  const s = mapSwimWorkout(normalizeSwimWorkout(workout, strokes, hr));
  assert.equal(s._id, 'health-W-1');
  assert.deepEqual(s.summary.strokeCounts, { Freestyle: 16, Backstroke: 18 });
  assert.equal(s.metrics.avgHeartRate, 135);
});

test('open water with no events, totals or metadata falls back sensibly', () => {
  const w = normalizeSwimWorkout(
    { uuid: 'W-2', startDate: t(0), endDate: t(600), duration: { quantity: 0, unit: 's' } },
    [{ startDate: t(5), quantity: 200 }],
    []
  );
  assert.equal(w.durationSeconds, 600);
  assert.equal(w.distanceMeters, null);
  assert.equal(w.strokeCount, 200);
  assert.equal(w.location, 'unknown');
  assert.equal(w.poolLengthMeters, null);
  assert.deepEqual(w.laps, []);
});

test('toMeters rejects unknown units and empty values', () => {
  assert.equal(toMeters({ quantity: 1, unit: 'km' }), 1000);
  assert.equal(toMeters({ quantity: 1, unit: 'furlong' }), null);
  assert.equal(toMeters({ quantity: 0, unit: 'm' }), null);
  assert.equal(toMeters(undefined), null);
});
