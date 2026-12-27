/**
 * Display strings for one row in the History list. Pure so it can be
 * unit-tested without React Native.
 */

export type SessionRowSession = {
  startTime?: string;
  demo?: boolean;
  source?: string;
  metrics?: { distanceMeters?: number | null } | null;
  summary?: { totalStrokes?: number | null } | null;
  efficiency?: { score?: number | null } | null;
};

export type SessionRow = {
  date: string;
  detail: string;
  efficiency: string;
};

export function buildSessionRow(session: SessionRowSession, locale?: string): SessionRow {
  const start = session.startTime ? new Date(session.startTime) : null;
  const date =
    start && !Number.isNaN(start.getTime())
      ? start.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })
      : 'Unknown date';

  const parts: string[] = [];
  if (session.demo) parts.push('Demo');
  else if (session.source === 'appleHealth') parts.push('Apple Watch');
  const meters = session.metrics?.distanceMeters;
  if (meters) parts.push(`${Math.round(meters)} m`);
  const strokes = session.summary?.totalStrokes ?? 0;
  parts.push(`${strokes} stroke${strokes === 1 ? '' : 's'}`);

  const score = session.efficiency?.score;
  return {
    date,
    detail: parts.join(' · '),
    efficiency: score ? `${score.toFixed(1)}%` : '--',
  };
}
