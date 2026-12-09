import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HealthSwimLap, SwimMetrics } from './health/mapSwimWorkout.ts';

/**
 * Local-first session storage. Every recorded session is saved on the device,
 * whether or not the user is logged in; backend sync is layered on top later.
 * Records use the same shape the backend returns (summary, efficiency, ...)
 * so History and Session detail can render either source.
 */

const SESSIONS_KEY = 'sessions.v1';

export type LocalStroke = {
  type: string;
  confidence: number;
  timestamp: string;
};

export type LocalSession = {
  _id: string;
  startTime: string;
  endTime: string;
  duration: number;
  strokes: LocalStroke[];
  summary: {
    totalStrokes: number;
    strokeCounts: Record<string, number>;
    dominantStroke: string | null;
    averageConfidence: number | null;
  };
  efficiency?: {
    score: number;
    workInput: number;
    workOutput: number;
    level: string;
    feedback: string;
  };
  /** Backend id once synced; null while only on this device. */
  remoteId: string | null;
  /** Where the session came from; phone-sensor sessions omit it. */
  source?: 'phone' | 'appleHealth';
  /** HealthKit workout UUID for imported swims (dedupe key). */
  healthWorkoutId?: string;
  /** Distance, pace, SWOLF and heart rate for imported swims. */
  metrics?: SwimMetrics;
  /** Sample swim from demo mode; shown with a label and never backed up. */
  demo?: boolean;
  /** Per-lap timing, strokes and style for imported swims. */
  laps?: HealthSwimLap[];
  /** "One thing to fix" generated when the session was analyzed. */
  recommendation?: { recommendation: string; category: string; icon?: string; detail?: string };
};

export type SessionAnalytics = {
  totalSessions: number;
  totalStrokes: number;
  avgEfficiency: number;
  bestEfficiency: number;
};

export function newLocalId(now = Date.now()): string {
  return `local-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Stroke counts, dominant stroke and mean confidence, matching the backend summary. */
export function summarizeStrokes(strokes: LocalStroke[]): LocalSession['summary'] {
  const strokeCounts: Record<string, number> = {};
  let confidenceSum = 0;
  for (const s of strokes) {
    strokeCounts[s.type] = (strokeCounts[s.type] || 0) + 1;
    confidenceSum += s.confidence;
  }
  let dominantStroke: string | null = null;
  for (const [type, count] of Object.entries(strokeCounts)) {
    if (dominantStroke === null || count > strokeCounts[dominantStroke]) dominantStroke = type;
  }
  return {
    totalStrokes: strokes.length,
    strokeCounts,
    dominantStroke,
    averageConfidence: strokes.length ? confidenceSum / strokes.length : null,
  };
}

/** Analytics over sessions that started within the last `days` days. */
export function computeAnalytics(sessions: LocalSession[], days = 30, now = Date.now()): SessionAnalytics {
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  const recent = sessions.filter((s) => new Date(s.startTime).getTime() >= cutoff);
  const scores = recent.map((s) => s.efficiency?.score).filter((v): v is number => typeof v === 'number' && v > 0);
  return {
    totalSessions: recent.length,
    totalStrokes: recent.reduce((sum, s) => sum + (s.summary?.totalStrokes || 0), 0),
    avgEfficiency: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0,
    bestEfficiency: scores.length ? Math.max(...scores) : 0,
  };
}

async function readAll(): Promise<LocalSession[]> {
  try {
    const raw = await AsyncStorage.getItem(SESSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** All local sessions, newest first. */
export async function listSessions(): Promise<LocalSession[]> {
  const all = await readAll();
  return all.sort((a, b) => b.startTime.localeCompare(a.startTime));
}

export async function getSession(id: string): Promise<LocalSession | null> {
  const all = await readAll();
  return all.find((s) => s._id === id || s.remoteId === id) || null;
}

/** Insert or replace a session by `_id`. */
export async function saveSession(session: LocalSession): Promise<void> {
  const all = await readAll();
  const i = all.findIndex((s) => s._id === session._id);
  if (i >= 0) all[i] = session;
  else all.push(session);
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
}

/** Local sessions the backend hasn't accepted yet (demo swims excluded), oldest first. */
export async function listUnsyncedSessions(): Promise<LocalSession[]> {
  const all = await readAll();
  return all.filter((s) => !s.remoteId && !s.demo).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Record the backend id for a local session after a successful upload. */
export async function markSynced(id: string, remoteId: string): Promise<void> {
  const all = await readAll();
  const session = all.find((s) => s._id === id);
  if (!session) return;
  session.remoteId = remoteId;
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
}

/** Remove sessions by id; returns how many were removed. */
export async function deleteSessions(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const remove = new Set(ids);
  const all = await readAll();
  const kept = all.filter((s) => !remove.has(s._id));
  if (kept.length !== all.length) await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(kept));
  return all.length - kept.length;
}
