import EfficiencyCalculator from '@/services/EfficiencyCalculator';
import RecommendationEngine from '@/services/RecommendationEngine';
import { noHrFeedback } from '@/services/feedback/noHrFeedback';
import type { LocalSession } from '@/services/sessionStore';

export type SessionRecommendation = {
  recommendation: string;
  category: string;
  icon?: string;
  detail?: string;
};

/**
 * Efficiency score and "one thing to fix" for an imported Apple Watch swim.
 * Uses the watch's measured distance and pool length instead of estimates.
 * Without heart rate there is no efficiency score, and the recommendation
 * comes from stroke rate, lap consistency, stroke mix and the previous swim.
 */
export function analyzeHealthSession(
  session: LocalSession,
  massKg: number,
  previous?: LocalSession | null
): { efficiency?: LocalSession['efficiency']; recommendation?: SessionRecommendation } {
  const metrics = session.metrics;
  const heartRate = metrics?.avgHeartRate;
  if (!metrics || session.duration <= 0) return {};
  if (!heartRate) {
    const f = noHrFeedback(session, previous);
    return { recommendation: { recommendation: f.recommendation, category: f.category, detail: f.detail } };
  }

  // The watch counts strokes on the wrist it's worn on. The science constants
  // use both-arm strokes per minute, so alternating strokes (one watch stroke
  // per two arm pulls) are doubled. ASSUMPTION: verify with a real swim.
  const dominant = session.summary.dominantStroke || 'Freestyle';
  const armFactor = dominant === 'Freestyle' || dominant === 'Backstroke' ? 2 : 1;

  const calc = new EfficiencyCalculator();
  calc.setUserProfile({ mass: massKg, level: 'recreational' });
  // EfficiencyCalculator / RecommendationEngine are JS with loose JSDoc types.
  const result: any = calc.calculate({
    heartRate,
    durationSeconds: session.duration,
    strokeCount: session.summary.totalStrokes * armFactor,
    dominantStroke: dominant,
    strokeFrequency: (metrics.strokeRate ?? 0) * armFactor, // 0 = let the calculator derive it
    distance: metrics.distanceMeters,
    poolLength: metrics.poolLengthMeters,
    techniqueQuality: 'unknown', // the watch has no technique signal
  });
  if (!result || result.level === 'error') return {};

  const rec: any = new RecommendationEngine().generate(result, {
    durationSeconds: session.duration,
    strokeCount: session.summary.totalStrokes * armFactor,
    heartRate,
    userLevel: 'recreational',
  });

  return {
    efficiency: {
      score: result.efficiency,
      workInput: result.workInput,
      workOutput: result.workOutput,
      level: result.level,
      feedback: result.feedback,
    },
    recommendation: rec
      ? { recommendation: rec.recommendation, category: rec.category, icon: rec.icon, detail: rec.detail }
      : undefined,
  };
}
