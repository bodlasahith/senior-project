/**
 * Pure conversion from HealthKit query results (a swim workout plus its
 * stroke-count and heart-rate samples) to `HealthSwimWorkout`. No native
 * imports, so it runs under `npm test`.
 */
import type { HealthStrokeStyle, HealthSwimLap, HealthSwimWorkout } from './mapSwimWorkout.ts';

export type HKQuantity = { quantity: number; unit: string };

export type HKWorkoutEvent = {
  type: number;
  startDate: Date | string;
  endDate: Date | string;
  metadata?: Record<string, unknown>;
};

export type HKSwimWorkoutJSON = {
  uuid: string;
  startDate: Date | string;
  endDate: Date | string;
  duration: HKQuantity;
  totalDistance?: HKQuantity;
  totalSwimmingStrokeCount?: HKQuantity;
  events?: readonly HKWorkoutEvent[];
  metadata?: Record<string, unknown>;
};

export type HKSample = { startDate: Date | string; endDate?: Date | string; quantity: number };

// HealthKit enum values (WorkoutEventType.lap, SwimmingStrokeStyle, WorkoutSwimmingLocationType).
const EVENT_LAP = 3;
const STROKE_STYLES: Record<number, HealthStrokeStyle> = {
  0: 'Unknown',
  1: 'Mixed',
  2: 'Freestyle',
  3: 'Backstroke',
  4: 'Breaststroke',
  5: 'Butterfly',
  6: 'Kickboard',
};
const LOCATION: Record<number, HealthSwimWorkout['location']> = { 0: 'unknown', 1: 'pool', 2: 'openWater' };

const METERS_PER: Record<string, number> = { m: 1, km: 1000, yd: 0.9144, mi: 1609.344, ft: 0.3048 };
const SECONDS_PER: Record<string, number> = { s: 1, min: 60, hr: 3600, ms: 0.001 };

const iso = (d: Date | string) => new Date(d).toISOString();
const ms = (d: Date | string) => new Date(d).getTime();

export function toMeters(q: HKQuantity | undefined | null): number | null {
  if (!q || !(q.quantity > 0)) return null;
  const factor = METERS_PER[q.unit];
  return factor ? q.quantity * factor : null;
}

export function toSeconds(q: HKQuantity, fallbackStart: Date | string, fallbackEnd: Date | string): number {
  const factor = SECONDS_PER[q?.unit];
  if (factor && q.quantity > 0) return q.quantity * factor;
  return (ms(fallbackEnd) - ms(fallbackStart)) / 1000;
}

function metadataQuantity(value: unknown): HKQuantity | null {
  if (value && typeof value === 'object' && 'quantity' in value && 'unit' in value) return value as HKQuantity;
  return null;
}

/** Sum of stroke samples that start within [start, end). */
function strokesBetween(samples: readonly HKSample[], start: number, end: number): number | null {
  let total = 0;
  let found = false;
  for (const s of samples) {
    const t = ms(s.startDate);
    if (t >= start && t < end) {
      total += s.quantity;
      found = true;
    }
  }
  return found ? Math.round(total) : null;
}

export function normalizeSwimWorkout(
  workout: HKSwimWorkoutJSON,
  strokeSamples: readonly HKSample[],
  heartRateSamples: readonly HKSample[]
): HealthSwimWorkout {
  const metadata = workout.metadata ?? {};
  const location = LOCATION[Number(metadata.HKSwimmingLocationType)] ?? 'unknown';

  const laps: HealthSwimLap[] = (workout.events ?? [])
    .filter((e) => e.type === EVENT_LAP)
    .sort((a, b) => ms(a.startDate) - ms(b.startDate))
    .map((e) => ({
      startDate: iso(e.startDate),
      endDate: iso(e.endDate),
      strokeCount: strokesBetween(strokeSamples, ms(e.startDate), ms(e.endDate)),
      strokeStyle: STROKE_STYLES[Number(e.metadata?.HKSwimmingStrokeStyle)] ?? 'Unknown',
    }));

  const totalStrokes = workout.totalSwimmingStrokeCount?.quantity;
  const sampleStrokes = strokeSamples.reduce((sum, s) => sum + s.quantity, 0);

  return {
    uuid: workout.uuid,
    startDate: iso(workout.startDate),
    endDate: iso(workout.endDate),
    durationSeconds: toSeconds(workout.duration, workout.startDate, workout.endDate),
    distanceMeters: toMeters(workout.totalDistance),
    strokeCount: totalStrokes && totalStrokes > 0 ? Math.round(totalStrokes) : sampleStrokes > 0 ? Math.round(sampleStrokes) : null,
    location,
    poolLengthMeters: toMeters(metadataQuantity(metadata.HKLapLength)),
    laps,
    heartRateSamples: heartRateSamples
      .filter((s) => s.quantity > 0)
      .map((s) => ({ bpm: Math.round(s.quantity), timestamp: iso(s.startDate) })),
  };
}
