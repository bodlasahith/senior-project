import { analyzeHealthSession } from '@/services/health/analyzeHealthSession';
import { deleteSessions, listSessions, saveSession, type LocalSession } from '@/services/sessionStore';
import { DEFAULT_MASS_KG } from '@/services/userProfile';

import { buildDemoSessions, isDemoId } from './demoSwims.ts';

/**
 * Adds the sample swims (marked `demo: true`, never backed up) so the app
 * can be explored without a pool or an Apple Watch. Each swim is analyzed
 * like a real import, against the demo swim before it.
 */
export async function enableDemoMode(): Promise<number> {
  const demos = buildDemoSessions();
  let previous: LocalSession | null = null;
  for (const demo of demos) {
    const session: LocalSession = { ...demo, strokes: [] };
    await saveSession({ ...session, ...analyzeHealthSession(session, DEFAULT_MASS_KG, previous) });
    previous = session;
  }
  return demos.length;
}

/** Removes every demo swim; real swims are untouched. */
export async function disableDemoMode(): Promise<number> {
  const ids = (await listSessions()).filter((s) => s.demo || isDemoId(s._id)).map((s) => s._id);
  return deleteSessions(ids);
}
