import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildDemoSessions, isDemoId } from './demoSwims.ts';

const now = new Date('2026-12-09T12:00:00Z');

test('builds a labeled, deterministic demo history', () => {
  const a = buildDemoSessions(now);
  const b = buildDemoSessions(now);
  assert.deepEqual(a, b);
  assert.equal(a.length, 9);
  for (const s of a) {
    assert.equal(s.demo, true);
    assert.ok(isDemoId(s._id));
    assert.equal(s.source, 'appleHealth');
    assert.equal(s.remoteId, null);
  }
});

test('demo swims look like real pool swims', () => {
  for (const s of buildDemoSessions(now)) {
    const m = s.metrics;
    assert.equal(m.poolLengthMeters, 25);
    assert.ok(m.distanceMeters! >= 800 && m.distanceMeters! <= 1600);
    assert.ok(m.pacePer100mSec! > 120 && m.pacePer100mSec! < 200, `pace ${m.pacePer100mSec}`);
    assert.ok(m.avgSwolf! > 40 && m.avgSwolf! < 60, `swolf ${m.avgSwolf}`);
    assert.equal(s.summary.dominantStroke, 'Freestyle');
  }
});

test('progress: the latest swim has a better SWOLF than the first', () => {
  const s = buildDemoSessions(now);
  assert.ok(s[s.length - 1].metrics.avgSwolf! < s[0].metrics.avgSwolf!);
});

test('some swims have heart rate and some do not', () => {
  const s = buildDemoSessions(now);
  assert.ok(s.some((x) => x.metrics.avgHeartRate != null));
  assert.ok(s.some((x) => x.metrics.avgHeartRate == null));
});
