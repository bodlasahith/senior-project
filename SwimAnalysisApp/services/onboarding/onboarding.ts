import AsyncStorage from '@react-native-async-storage/async-storage';

import { listSessions } from '@/services/sessionStore';

import { parseWeeklyGoal, shouldShowOnboarding } from './weeklyGoal.ts';

const COMPLETED_KEY = 'onboarding.completed.v1';
const WEEKLY_GOAL_KEY = 'goal.swimsPerWeek.v1';

/** True on a first launch that hasn't finished or skipped onboarding yet. */
export async function needsOnboarding(): Promise<boolean> {
  try {
    const [completed, sessions] = await Promise.all([AsyncStorage.getItem(COMPLETED_KEY), listSessions()]);
    return shouldShowOnboarding(completed, sessions.length);
  } catch {
    return false;
  }
}

/** Marks onboarding done (finished or skipped) and saves the weekly goal. */
export async function completeOnboarding(weeklyGoal: number): Promise<void> {
  await AsyncStorage.multiSet([
    [WEEKLY_GOAL_KEY, String(parseWeeklyGoal(weeklyGoal))],
    [COMPLETED_KEY, 'true'],
  ]);
}

/** Swims per week the user is aiming for (default 3). */
export async function getWeeklyGoal(): Promise<number> {
  try {
    return parseWeeklyGoal(await AsyncStorage.getItem(WEEKLY_GOAL_KEY));
  } catch {
    return parseWeeklyGoal(null);
  }
}
