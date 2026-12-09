/**
 * "One thing to fix" for swims without heart rate.
 *
 * The efficiency model needs heart rate, so without it the app used to say
 * "connect a heart rate monitor" and nothing else. These checks use what an
 * Apple Watch (or the phone sensors) does record: stroke rate, stroke mix,
 * lap-to-lap consistency and the previous swim. Pure, so it runs under
 * `npm test`.
 */
import type { HealthSwimLap, SwimMetrics } from '../health/mapSwimWorkout.ts';

export type FeedbackSession = {
  startTime: string;
  duration: number;
  source?: 'phone' | 'appleHealth';
  summary: { totalStrokes: number; strokeCounts: Record<string, number>; dominantStroke: string | null };
  metrics?: SwimMetrics;
  laps?: HealthSwimLap[];
};

export type Feedback = {
  recommendation: string;
  category: string;
  priority: number;
  detail: string;
};

/** Typical recreational both-arm stroke rates (strokes/min), from constants/science STROKE_PARAMETERS. */
const RECREATIONAL_RATE: Record<string, [number, number]> = {
  Freestyle: [45, 65],
  Backstroke: [40, 60],
  Breaststroke: [30, 45],
  Butterfly: [35, 50],
};

/** Apple Watch counts strokes on the watch arm only; alternating strokes need doubling. */
export function bothArmRate(watchRate: number, stroke: string, source?: string): number {
  const alternating = stroke === 'Freestyle' || stroke === 'Backstroke';
  return source === 'appleHealth' && alternating ? watchRate * 2 : watchRate;
}

function strokeRateOf(s: FeedbackSession): number | null {
  if (s.metrics?.strokeRate != null) return s.metrics.strokeRate;
  const minutes = s.duration / 60;
  return minutes > 0 && s.summary.totalStrokes > 0 ? s.summary.totalStrokes / minutes : null;
}

/** Coefficient of variation of lap SWOLF (lap seconds + lap strokes), or null with < 4 usable laps. */
export function swolfVariation(laps: HealthSwimLap[] | undefined): number | null {
  const values = (laps ?? [])
    .filter((l) => l.strokeCount != null && l.strokeCount > 0)
    .map((l) => (new Date(l.endDate).getTime() - new Date(l.startDate).getTime()) / 1000 + (l.strokeCount as number));
  if (values.length < 4) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length);
  return mean > 0 ? sd / mean : null;
}

export function noHrFeedback(session: FeedbackSession, previous?: FeedbackSession | null): Feedback {
  const candidates: Feedback[] = [];
  const stroke = session.summary.dominantStroke || 'Freestyle';
  const range = RECREATIONAL_RATE[stroke];

  // 1. Stroke rate outside the typical range for the main stroke.
  const watchRate = strokeRateOf(session);
  if (range && watchRate) {
    const rate = Math.round(bothArmRate(watchRate, stroke, session.source));
    if (rate > range[1] * 1.15) {
      candidates.push({
        recommendation: `Slow your ${stroke.toLowerCase()} turnover: about ${rate} strokes/min is above the ${range[0]}–${range[1]} range where most swimmers go fastest.`,
        category: 'stroke_rate',
        priority: 90,
        detail: 'A rushed recovery adds turbulence and cuts your glide. Try counting "1-2" on each hand entry for a few laps.',
      });
    } else if (rate < range[0] * 0.85) {
      candidates.push({
        recommendation: `Pick up your ${stroke.toLowerCase()} turnover a little: about ${rate} strokes/min is below the ${range[0]}–${range[1]} range, so you lose speed between strokes.`,
        category: 'stroke_rate_low',
        priority: 70,
        detail: 'Keep the same long reach, just start the next pull a beat sooner.',
      });
    }
  }

  // 2. Uneven laps (pacing / fatigue).
  const variation = swolfVariation(session.laps);
  if (variation != null && variation > 0.12) {
    candidates.push({
      recommendation: 'Your laps were uneven. Start the first few slower so the last ones look like the first.',
      category: 'consistency',
      priority: 80,
      detail: `Lap SWOLF varied by about ${Math.round(variation * 100)}%. Steady laps are more efficient than a fast start and a slow finish.`,
    });
  }

  // 3. Worse than last time (SWOLF is lower-is-better).
  const now = session.metrics?.avgSwolf;
  const before = previous?.metrics?.avgSwolf;
  if (now != null && before != null && now > before * 1.08) {
    candidates.push({
      recommendation: `SWOLF went from ${Math.round(before)} to ${Math.round(now)} since your last swim. Focus on fewer strokes per length next time.`,
      category: 'vs_last',
      priority: 75,
      detail: 'Count strokes each length and try to take one fewer while holding the same pace.',
    });
  }

  // 4. Very mixed strokes make the numbers noisy.
  const counts = Object.values(session.summary.strokeCounts);
  const total = counts.reduce((a, b) => a + b, 0);
  const top = Math.max(0, ...counts);
  if (total > 0 && counts.length >= 3 && top / total < 0.5) {
    candidates.push({
      recommendation: `This swim mixed ${counts.length} strokes. Do one main set in a single stroke next time so its progress is easy to track.`,
      category: 'stroke_mix',
      priority: 50,
      detail: 'Mixed swims are great for variety, but one steady set gives the clearest read on technique.',
    });
  }

  if (candidates.length > 0) return candidates.sort((a, b) => b.priority - a.priority)[0];

  if (now != null && before != null && now < before * 0.97) {
    return {
      recommendation: `SWOLF improved from ${Math.round(before)} to ${Math.round(now)} since last time. Keep the same focus.`,
      category: 'positive',
      priority: 0,
      detail: 'Lower SWOLF means fewer strokes or less time per length. Small steady gains add up.',
    };
  }
  return {
    recommendation: 'Solid swim. Keep your stroke rate steady and aim for one more lap next time.',
    category: 'positive',
    priority: 0,
    detail: 'Swim with an Apple Watch that records heart rate to also get an efficiency score.',
  };
}
