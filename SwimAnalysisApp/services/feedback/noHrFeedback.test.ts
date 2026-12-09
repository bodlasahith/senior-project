import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bothArmRate, noHrFeedback, swolfVariation, type FeedbackSession } from './noHrFeedback.ts';

const lap = (start: number, secs: number, strokes: number) => ({
  startDate: new Date(Date.UTC(2026, 11, 1, 6, 0, start)).toISOString(),
  endDate: new Date(Date.UTC(2026, 11, 1, 6, 0, start + secs)).toISOString(),
  strokeCount: strokes,
  strokeStyle: 'Freestyle' as const,
});

const base = (over: Partial<FeedbackSession> = {}): FeedbackSession => ({
  startTime: '2026-12-01T06:00:00.000Z',
  duration: 1200,
  source: 'appleHealth',
  summary: { totalStrokes: 600, strokeCounts: { Freestyle: 600 }, dominantStroke: 'Freestyle' },
  metrics: {
    distanceMeters: 1000, pacePer100mSec: 120, avgSwolf: 45, strokeRate: 27,
    avgHeartRate: null, maxHeartRate: null, lapCount: 4, poolLengthMeters: 25,
  },
  laps: [lap(0, 28, 17), lap(30, 28, 17), lap(60, 29, 17), lap(90, 28, 18)],
  ...over,
});

test('watch stroke rate is doubled for alternating strokes only', () => {
  assert.equal(bothArmRate(27, 'Freestyle', 'appleHealth'), 54);
  assert.equal(bothArmRate(27, 'Breaststroke', 'appleHealth'), 27);
  assert.equal(bothArmRate(54, 'Freestyle', 'phone'), 54);
});

test('a steady, in-range swim gets positive feedback, never a heart rate prompt', () => {
  const f = noHrFeedback(base());
  assert.equal(f.category, 'positive');
  assert.doesNotMatch(f.recommendation, /heart rate monitor/i);
});

test('flags a stroke rate that is too high', () => {
  const f = noHrFeedback(base({ metrics: { ...base().metrics!, strokeRate: 40 } })); // 80 both-arm
  assert.equal(f.category, 'stroke_rate');
  assert.match(f.recommendation, /80 strokes\/min/);
});

test('flags uneven laps', () => {
  assert.ok((swolfVariation([lap(0, 25, 15), lap(30, 25, 15), lap(60, 40, 22), lap(110, 45, 24)]) ?? 0) > 0.12);
  const f = noHrFeedback(base({ laps: [lap(0, 25, 15), lap(30, 25, 15), lap(60, 40, 22), lap(110, 45, 24)] }));
  assert.equal(f.category, 'consistency');
});

test('compares SWOLF with the previous swim', () => {
  const worse = noHrFeedback(base({ metrics: { ...base().metrics!, avgSwolf: 52 } }), base());
  assert.equal(worse.category, 'vs_last');
  assert.match(worse.recommendation, /45 to 52/);
  const better = noHrFeedback(base({ metrics: { ...base().metrics!, avgSwolf: 42 } }), base());
  assert.match(better.recommendation, /improved from 45 to 42/);
});

test('suggests a single-stroke set for very mixed swims', () => {
  const f = noHrFeedback(
    base({ summary: { totalStrokes: 600, strokeCounts: { Freestyle: 250, Backstroke: 200, Breaststroke: 150 }, dominantStroke: 'Freestyle' } })
  );
  assert.equal(f.category, 'stroke_mix');
});
