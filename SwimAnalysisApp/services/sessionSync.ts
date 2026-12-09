import AsyncStorage from '@react-native-async-storage/async-storage';

import { BACKEND_ENABLED, sessionAPI } from '@/services/api';
import { listUnsyncedSessions, markSynced, type LocalSession } from '@/services/sessionStore';

export type SyncResult = { synced: number; pending: number; skipped?: 'logged-out' };

let inFlight: Promise<SyncResult> | null = null;

async function upload(session: LocalSession): Promise<string> {
  const response = await sessionAPI.createSession({
    startTime: session.startTime,
    duration: session.duration,
    strokes: session.strokes,
  });
  const remoteId: string | undefined = response.data.session?._id;
  if (!remoteId) throw new Error('Backend did not return a session id');
  await sessionAPI.updateSession(remoteId, {
    endTime: session.endTime,
    duration: session.duration,
    efficiency: session.efficiency,
  });
  return remoteId;
}

/**
 * Back up local-only sessions to the backend when the user is logged in.
 * Uploads oldest first and stops at the first failure, so anything left is
 * retried on the next call (app open, login, or a finished session). Safe to
 * call often: concurrent calls share one run, and logged-out calls are no-ops.
 */
export function syncPendingSessions(): Promise<SyncResult> {
  if (!inFlight) {
    inFlight = (async (): Promise<SyncResult> => {
      const pending = await listUnsyncedSessions();
      if (!BACKEND_ENABLED) return { synced: 0, pending: pending.length, skipped: 'logged-out' };
      const token = await AsyncStorage.getItem('authToken');
      if (!token) return { synced: 0, pending: pending.length, skipped: 'logged-out' };

      let synced = 0;
      for (const session of pending) {
        try {
          await markSynced(session._id, await upload(session));
          synced += 1;
        } catch {
          break; // offline or backend down: retry next time
        }
      }
      return { synced, pending: pending.length - synced };
    })().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}
