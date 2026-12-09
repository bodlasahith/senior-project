/**
 * Demo mode data: a realistic, clearly labeled history of Apple Watch pool
 * swims so the app can be explored without a pool or a watch (and by App
 * Review). Generated deterministically through the same mapper real imports
 * use, so every screen exercises the real code paths. Pure; runs under
 * `npm test`.
 */
import { mapSwimWorkout, type HealthSwimLap, type HealthSwimWorkout, type MappedHealthSession } from '../health/mapSwimWorkout.ts';

export const DEMO_ID_PREFIX = 'demo-';

export type DemoSession = Omit<MappedHealthSession, '_id'> & { _id: string; demo: true };

/** Small deterministic PRNG (mulberry32) so demo data is the same every time. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Plan = { daysAgo: number; laps: number; pacePer25: number; strokesPer25: number; hr: number | null; backstrokeEvery?: number };

// ~3 swims a week over 3 weeks, slowly getting faster with fewer strokes.
const PLANS: Plan[] = [
  { daysAgo: 20, laps: 40, pacePer25: 33, strokesPer25: 19, hr: 146 },
  { daysAgo: 18, laps: 32, pacePer25: 34, strokesPer25: 20, hr: null },
  { daysAgo: 15, laps: 48, pacePer25: 32.5, strokesPer25: 19, hr: 144, backstrokeEvery: 8 },
  { daysAgo: 13, laps: 40, pacePer25: 32, strokesPer25: 18, hr: 141 },
  { daysAgo: 11, laps: 60, pacePer25: 32.5, strokesPer25: 18, hr: 143 },
  { daysAgo: 8, laps: 40, pacePer25: 31.5, strokesPer25: 18, hr: null, backstrokeEvery: 5 },
  { daysAgo: 6, laps: 48, pacePer25: 31, strokesPer25: 17, hr: 139 },
  { daysAgo: 4, laps: 64, pacePer25: 31.5, strokesPer25: 17, hr: 142 },
  { daysAgo: 1, laps: 48, pacePer25: 30.5, strokesPer25: 17, hr: 138 },
];

function buildWorkout(plan: Plan, index: number, now: Date): HealthSwimWorkout {
  const rand = rng(1000 + index);
  const day = new Date(now);
  day.setDate(day.getDate() - plan.daysAgo);
  day.setHours(6, 30, 0, 0);
  const start = day.getTime();

  const laps: HealthSwimLap[] = [];
  let t = start;
  let strokes = 0;
  for (let i = 0; i < plan.laps; i++) {
    const isBack = plan.backstrokeEvery ? i % plan.backstrokeEvery === plan.backstrokeEvery - 1 : false;
    const fatigue = (i / plan.laps) * 1.5; // a little slower late in the swim
    const secs = plan.pacePer25 + (isBack ? 3 : 0) + fatigue + (rand() - 0.5) * 2;
    const count = Math.round(plan.strokesPer25 + (isBack ? 2 : 0) + (rand() - 0.5) * 2);
    laps.push({
      startDate: new Date(t).toISOString(),
      endDate: new Date(t + secs * 1000).toISOString(),
      strokeCount: count,
      strokeStyle: isBack ? 'Backstroke' : 'Freestyle',
    });
    strokes += count;
    t += secs * 1000;
    if (i % 4 === 3) t += 20000 + rand() * 15000; // rest every 100 m
  }

  const heartRateSamples = plan.hr
    ? Array.from({ length: Math.floor((t - start) / 30000) }, (_, k) => ({
        bpm: Math.round(plan.hr! + (rand() - 0.5) * 12 + Math.min(k, 10) * 0.6 - 3),
        timestamp: new Date(start + k * 30000).toISOString(),
      }))
    : [];

  return {
    uuid: `${DEMO_ID_PREFIX}${index + 1}`,
    startDate: new Date(start).toISOString(),
    endDate: new Date(t).toISOString(),
    durationSeconds: Math.round((t - start) / 1000),
    distanceMeters: plan.laps * 25,
    strokeCount: strokes,
    location: 'pool',
    poolLengthMeters: 25,
    laps,
    heartRateSamples,
  };
}

/** The demo swims, newest last. */
export function buildDemoSessions(now = new Date()): DemoSession[] {
  return PLANS.map((plan, i) => {
    const mapped = mapSwimWorkout(buildWorkout(plan, i, now));
    return { ...mapped, _id: `${DEMO_ID_PREFIX}${i + 1}`, demo: true as const };
  });
}

export const isDemoId = (id: string) => id.startsWith(DEMO_ID_PREFIX);
