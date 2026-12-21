import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_WEEKLY_GOAL, parseWeeklyGoal, shouldShowOnboarding } from './weeklyGoal.ts';

test('parseWeeklyGoal keeps valid goals and falls back otherwise', () => {
  assert.equal(parseWeeklyGoal('4'), 4);
  assert.equal(parseWeeklyGoal(2), 2);
  assert.equal(parseWeeklyGoal(null), DEFAULT_WEEKLY_GOAL);
  assert.equal(parseWeeklyGoal('0'), DEFAULT_WEEKLY_GOAL);
  assert.equal(parseWeeklyGoal('2.5'), DEFAULT_WEEKLY_GOAL);
  assert.equal(parseWeeklyGoal('abc'), DEFAULT_WEEKLY_GOAL);
});

test('onboarding shows only on a true first launch', () => {
  assert.equal(shouldShowOnboarding(null, 0), true);
  assert.equal(shouldShowOnboarding('true', 0), false);
  assert.equal(shouldShowOnboarding(null, 3), false);
});
