/** Swims-per-week choices offered during onboarding. */
export const WEEKLY_GOAL_OPTIONS = [2, 3, 4, 5] as const;

export const DEFAULT_WEEKLY_GOAL = 3;

/** A stored weekly goal, or the default if it's missing or out of range. */
export function parseWeeklyGoal(value: unknown): number {
  const goal = Number(value);
  return Number.isInteger(goal) && goal >= 1 && goal <= 7 ? goal : DEFAULT_WEEKLY_GOAL;
}

/**
 * Whether onboarding should show on this launch: only until it has been
 * finished or skipped once, and never for someone who already has swims
 * (they used the app before onboarding existed).
 */
export function shouldShowOnboarding(completed: string | null, sessionCount: number): boolean {
  return completed !== 'true' && sessionCount === 0;
}
