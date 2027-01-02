/**
 * Turns a saved session into the handful of headline numbers shown on the
 * post-swim summary card. Pure so it can be unit-tested; every field is a
 * display string, or null when the swim doesn't have that number.
 */

export type SummaryCardSession = {
  startTime?: string;
  duration?: number;
  demo?: boolean;
  metrics?: { distanceMeters: number | null; pacePer100mSec: number | null; avgSwolf: number | null } | null;
  efficiency?: { score?: number | null; level?: string | null } | null;
  recommendation?: { recommendation?: string | null } | null;
};

export type SummaryCard = {
  distance: string | null;
  duration: string;
  pace: string | null;
  swolf: string | null;
  efficiency: string | null;
  fix: string | null;
  demo: boolean;
};

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Seconds per 100 m as "m:ss" (rounds first so 59.6 s reads 1:00, not 0:60). */
export function formatPaceClock(secPer100m: number): string {
  const s = Math.round(secPer100m);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatPace(secPer100m: number): string {
  return `${formatPaceClock(secPer100m)} /100 m`;
}

export function buildSummaryCard(session: SummaryCardSession): SummaryCard {
  const m = session.metrics ?? null;
  const eff = session.efficiency ?? null;
  const hasEfficiency = typeof eff?.score === 'number' && eff.level !== 'no_data';
  return {
    distance: m?.distanceMeters ? `${Math.round(m.distanceMeters)} m` : null,
    duration: formatDuration(session.duration ?? 0),
    pace: m?.pacePer100mSec ? formatPace(m.pacePer100mSec) : null,
    swolf: m?.avgSwolf != null ? String(Math.round(m.avgSwolf)) : null,
    efficiency: hasEfficiency ? `${Number(eff!.score).toFixed(1)}%` : null,
    fix: session.recommendation?.recommendation || null,
    demo: !!session.demo,
  };
}
