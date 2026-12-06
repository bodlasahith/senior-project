import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { debug } from '@/services/debug';
import { getSession, saveSession } from '@/services/sessionStore';
import { getBodyMassKg } from '@/services/userProfile';

import { analyzeHealthSession } from './analyzeHealthSession';

import { mapSwimWorkout } from './mapSwimWorkout.ts';
import { normalizeSwimWorkout, type HKSwimWorkoutJSON } from './normalizeWorkout.ts';

/**
 * Imports Apple Watch swims from Apple Health into the local session store.
 *
 * Uses an anchored workout query so each run only sees swims added since the
 * last one; the anchor is stored after a successful run. Every imported swim
 * is saved as `health-<uuid>`, so re-importing never creates duplicates.
 */

const ANCHOR_KEY = 'health.swimAnchor.v1';
const SWIMMING = 46; // WorkoutActivityType.swimming

const READ_TYPES = [
  'HKWorkoutTypeIdentifier',
  'HKQuantityTypeIdentifierSwimmingStrokeCount',
  'HKQuantityTypeIdentifierDistanceSwimming',
  'HKQuantityTypeIdentifierHeartRate',
] as const;

export type HealthImportResult =
  | { status: 'unavailable' }
  | { status: 'denied' }
  | { status: 'ok'; imported: number; skipped: number };

// Loaded lazily so web and environments without the native module still run.
async function loadHealthKit() {
  if (Platform.OS !== 'ios') return null;
  try {
    return await import('@kingstinct/react-native-healthkit');
  } catch {
    return null;
  }
}

export async function isHealthImportAvailable(): Promise<boolean> {
  const hk = await loadHealthKit();
  if (!hk) return false;
  try {
    return await hk.isHealthDataAvailableAsync();
  } catch {
    return false;
  }
}

/** Shows Apple's Health permission sheet (only the first time it's needed). */
export async function requestHealthAccess(): Promise<boolean> {
  const hk = await loadHealthKit();
  if (!hk) return false;
  try {
    return await hk.requestAuthorization({ toRead: READ_TYPES as any });
  } catch {
    return false;
  }
}

/**
 * Import swims added to Apple Health since the last import.
 * `fullResync` ignores the saved anchor and re-reads everything (still deduped).
 */
export async function importSwimsFromHealth({ fullResync = false } = {}): Promise<HealthImportResult> {
  const hk = await loadHealthKit();
  if (!hk || !(await isHealthImportAvailable())) return { status: 'unavailable' };
  if (!(await requestHealthAccess())) return { status: 'denied' };

  const anchor = fullResync ? undefined : (await AsyncStorage.getItem(ANCHOR_KEY)) ?? undefined;
  const response = await hk.queryWorkoutSamplesWithAnchor({
    filter: { workoutActivityType: SWIMMING as any },
    limit: 0,
    anchor,
  });

  const massKg = await getBodyMassKg();
  let imported = 0;
  let skipped = 0;
  for (const workout of response.workouts) {
    const json = workout.toJSON() as unknown as HKSwimWorkoutJSON;
    if (await getSession(`health-${json.uuid}`)) {
      skipped += 1;
      continue;
    }
    const sampleOptions = { limit: 0, filter: { workout } as any };
    const [strokes, heartRate] = await Promise.all([
      hk.queryQuantitySamples('HKQuantityTypeIdentifierSwimmingStrokeCount', { ...sampleOptions, unit: 'count' }),
      hk.queryQuantitySamples('HKQuantityTypeIdentifierHeartRate', { ...sampleOptions, unit: 'count/min' }),
    ]);
    const mapped = { ...mapSwimWorkout(normalizeSwimWorkout(json, strokes, heartRate)), strokes: [] };
    await saveSession({ ...mapped, ...analyzeHealthSession(mapped, massKg) });
    imported += 1;
  }

  await AsyncStorage.setItem(ANCHOR_KEY, response.newAnchor);
  debug(`Health import: ${imported} new swim(s), ${skipped} already imported`);
  return { status: 'ok', imported, skipped };
}
