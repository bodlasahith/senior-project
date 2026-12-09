/**
 * Pure mapping from an Apple Health swim workout to the app's session shape.
 *
 * The native HealthKit adapter (next step) normalizes whatever the HealthKit
 * library returns into `HealthSwimWorkout`; everything after that is plain
 * data so it can be unit tested without a device.
 */

export type HealthStrokeStyle = 'Freestyle' | 'Backstroke' | 'Breaststroke' | 'Butterfly' | 'Mixed' | 'Kickboard' | 'Unknown';

export type HealthSwimLap = {
  startDate: string;
  endDate: string;
  strokeCount: number | null;
  strokeStyle: HealthStrokeStyle;
};

export type HealthSwimWorkout = {
  uuid: string;
  startDate: string;
  endDate: string;
  durationSeconds: number;
  distanceMeters: number | null;
  strokeCount: number | null;
  location: 'pool' | 'openWater' | 'unknown';
  poolLengthMeters: number | null;
  laps: HealthSwimLap[];
  heartRateSamples: { bpm: number; timestamp: string }[];
};

export type SwimMetrics = {
  distanceMeters: number | null;
  /** Seconds per 100 m over the whole workout. */
  pacePer100mSec: number | null;
  /** Mean of (lap seconds + lap strokes) over laps with a stroke count. */
  avgSwolf: number | null;
  /** Strokes per minute over the whole workout. */
  strokeRate: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  lapCount: number;
  poolLengthMeters: number | null;
};

export type MappedHealthSession = {
  _id: string;
  source: 'appleHealth';
  healthWorkoutId: string;
  startTime: string;
  endTime: string;
  duration: number;
  strokes: [];
  summary: {
    totalStrokes: number;
    strokeCounts: Record<string, number>;
    dominantStroke: string | null;
    averageConfidence: null;
  };
  metrics: SwimMetrics;
  laps: HealthSwimLap[];
  remoteId: null;
};

const STROKE_TYPES = new Set(['Freestyle', 'Backstroke', 'Breaststroke', 'Butterfly']);

const seconds = (start: string, end: string) => (new Date(end).getTime() - new Date(start).getTime()) / 1000;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Local id for an imported workout; stable so re-imports dedupe by UUID. */
export function healthSessionId(uuid: string): string {
  return `health-${uuid}`;
}

export function computeSwimMetrics(w: HealthSwimWorkout): SwimMetrics {
  const minutes = w.durationSeconds / 60;
  const distance = w.distanceMeters && w.distanceMeters > 0 ? w.distanceMeters : null;

  const swolfs = w.laps
    .filter((lap) => lap.strokeCount != null && lap.strokeCount > 0)
    .map((lap) => seconds(lap.startDate, lap.endDate) + (lap.strokeCount as number));

  const bpms = w.heartRateSamples.map((s) => s.bpm).filter((b) => b > 0);

  return {
    distanceMeters: distance,
    pacePer100mSec: distance ? round1((w.durationSeconds / distance) * 100) : null,
    avgSwolf: swolfs.length ? round1(swolfs.reduce((a, b) => a + b, 0) / swolfs.length) : null,
    strokeRate: w.strokeCount && minutes > 0 ? round1(w.strokeCount / minutes) : null,
    avgHeartRate: bpms.length ? Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length) : null,
    maxHeartRate: bpms.length ? Math.max(...bpms) : null,
    lapCount: w.laps.length,
    poolLengthMeters: w.location === 'pool' ? w.poolLengthMeters : null,
  };
}

/**
 * Stroke counts per style, from laps the watch labeled with a single style.
 * Laps without a stroke count still count as one lap so styles show up.
 */
export function strokeCountsByStyle(laps: HealthSwimLap[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const lap of laps) {
    if (!STROKE_TYPES.has(lap.strokeStyle)) continue;
    counts[lap.strokeStyle] = (counts[lap.strokeStyle] || 0) + (lap.strokeCount ?? 1);
  }
  return counts;
}

export function mapSwimWorkout(w: HealthSwimWorkout): MappedHealthSession {
  const strokeCounts = strokeCountsByStyle(w.laps);
  let dominantStroke: string | null = null;
  for (const [style, n] of Object.entries(strokeCounts)) {
    if (dominantStroke === null || n > strokeCounts[dominantStroke]) dominantStroke = style;
  }
  const lapStrokes = w.laps.reduce((sum, lap) => sum + (lap.strokeCount ?? 0), 0);

  return {
    _id: healthSessionId(w.uuid),
    source: 'appleHealth',
    healthWorkoutId: w.uuid,
    startTime: w.startDate,
    endTime: w.endDate,
    duration: Math.round(w.durationSeconds),
    strokes: [],
    summary: {
      totalStrokes: w.strokeCount ?? lapStrokes,
      strokeCounts,
      dominantStroke,
      averageConfidence: null,
    },
    metrics: computeSwimMetrics(w),
    laps: w.laps,
    remoteId: null,
  };
}
