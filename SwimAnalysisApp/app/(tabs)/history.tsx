import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { computeAnalytics, listSessions } from '@/services/sessionStore';
import { autoImportSwimsIfConnected, importSwimsFromHealth } from '@/services/health/healthImport';
import { disableDemoMode, enableDemoMode } from '@/services/demo/demoMode';

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const [isLoading, setIsLoading] = useState(true);
  const [analytics, setAnalytics] = useState<any>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  // Reload whenever the tab gains focus so a just-finished session shows up.
  // Also pick up Apple Watch swims added since the last import (no-op until
  // Health has been connected once).
  useFocusEffect(
    useCallback(() => {
      loadHistory();
      autoImportSwimsIfConnected().then((result) => {
        if (result?.status === 'ok' && (result.imported > 0 || result.removed > 0)) loadHistory();
      });
    }, [])
  );

  const loadHistory = async () => {
    try {
      setIsLoading(true);
      setError(null);

      const local = await listSessions();
      setAnalytics(computeAnalytics(local, 30));
      setSessions(local.slice(0, 20));
    } catch (err) {
      console.error('History load error:', err);
      setError('Unable to load history.');
    } finally {
      setIsLoading(false);
    }
  };

  const hasDemo = sessions.some((x) => x.demo);

  const toggleDemo = async () => {
    try {
      if (hasDemo) await disableDemoMode();
      else await enableDemoMode();
    } catch (err) {
      console.error('Demo mode error:', err);
    }
    await loadHistory();
  };

  const importFromHealth = async () => {
    setIsImporting(true);
    setImportMessage(null);
    try {
      const result = await importSwimsFromHealth();
      if (result.status === 'unavailable') {
        setImportMessage('Apple Health is not available on this device.');
      } else if (result.status === 'denied') {
        setImportMessage('Allow access in Settings > Health > Data Access to import swims.');
      } else {
        const parts = [];
        if (result.imported > 0) parts.push(`Imported ${result.imported} swim${result.imported === 1 ? '' : 's'}`);
        if (result.removed > 0) parts.push(`removed ${result.removed} deleted in Health`);
        setImportMessage(parts.length ? `${parts.join(', ')}.` : 'No new swims in Apple Health.');
        await loadHistory();
      }
    } catch (err) {
      console.error('Health import error:', err);
      setImportMessage('Import from Apple Health failed. Try again.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + 16 }]}>
      <ThemedView style={styles.header}>
        <ThemedText type="title">History</ThemedText>
        <ThemedText type="default">Last 30 days</ThemedText>
      </ThemedView>

      <Pressable style={styles.refreshButton} onPress={loadHistory}>
        <ThemedText type="default" style={styles.refreshText}>
          Refresh
        </ThemedText>
      </Pressable>

      {Platform.OS === 'ios' && (
        <Pressable style={styles.refreshButton} onPress={importFromHealth} disabled={isImporting}>
          <ThemedText type="default" style={styles.refreshText}>
            {isImporting ? 'Importing…' : 'Import from Apple Health'}
          </ThemedText>
        </Pressable>
      )}
      {importMessage && <ThemedText type="default">{importMessage}</ThemedText>}

      {hasDemo && (
        <View style={styles.demoBanner}>
          <ThemedText type="defaultSemiBold" style={styles.demoText}>
            Demo data: these are sample swims, not yours.
          </ThemedText>
          <Pressable onPress={toggleDemo}>
            <ThemedText type="defaultSemiBold" style={styles.demoText}>Remove</ThemedText>
          </Pressable>
        </View>
      )}

      {isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator />
          <ThemedText type="default">Loading sessions...</ThemedText>
        </View>
      ) : error ? (
        <ThemedText type="default">{error}</ThemedText>
      ) : (
        <>
          <ThemedView style={styles.card}>
            <ThemedText type="subtitle">Summary</ThemedText>
            <ThemedText type="default">Total Sessions: {analytics?.totalSessions || 0}</ThemedText>
            <ThemedText type="default">Total Strokes: {analytics?.totalStrokes || 0}</ThemedText>
            <ThemedText type="default">
              Avg Efficiency: {(analytics?.avgEfficiency || 0).toFixed(2)}
            </ThemedText>
            <ThemedText type="default">
              Best Efficiency: {(analytics?.bestEfficiency || 0).toFixed(2)}
            </ThemedText>
          </ThemedView>

          <ThemedView style={styles.card}>
            <ThemedText type="subtitle">Recent Sessions</ThemedText>
            {sessions.length === 0 ? (
              <>
                <ThemedText type="default">No swims yet. Record one on the Session tab. It is saved on this phone, no account needed.</ThemedText>
                <Pressable style={styles.refreshButton} onPress={toggleDemo}>
                  <ThemedText type="default" style={styles.refreshText}>Explore with demo swims</ThemedText>
                </Pressable>
              </>
            ) : (
              sessions.map((session) => (
                <Pressable
                  key={session._id}
                  style={({ pressed }) => [styles.sessionRow, pressed && styles.sessionRowPressed]}
                  onPress={() =>
                    router.push({
                      pathname: '/session/[id]',
                      params: { id: session._id, data: JSON.stringify(session) },
                    })
                  }
                >
                  <View>
                    <ThemedText type="default">
                      {new Date(session.startTime).toLocaleDateString()}
                    </ThemedText>
                    <ThemedText type="default">
                      {session.demo ? 'Demo · ' : session.source === 'appleHealth' ? 'Apple Watch · ' : ''}
                      {session.metrics?.distanceMeters ? `${Math.round(session.metrics.distanceMeters)} m · ` : ''}
                      {session.summary?.totalStrokes || 0} strokes
                    </ThemedText>
                  </View>
                  <View style={styles.sessionRowRight}>
                    <ThemedText type="default">
                      {session.efficiency?.score ? `${session.efficiency.score.toFixed(1)}%` : '--'}
                    </ThemedText>
                    <ThemedText type="default" style={styles.chevron}>›</ThemedText>
                  </View>
                </Pressable>
              ))
            )}
          </ThemedView>
        </>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  demoBanner: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 10, borderRadius: 10, backgroundColor: '#F59E0B',
  },
  demoText: { color: '#111', fontSize: 13 },
  container: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  header: {
    gap: 8,
  },
  refreshButton: {
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(25, 118, 210, 0.12)',
  },
  refreshText: {
    color: '#1976D2',
    fontWeight: '600',
  },
  loadingState: {
    gap: 8,
    alignItems: 'center',
  },
  card: {
    padding: 16,
    borderRadius: 16,
    gap: 8,
    backgroundColor: 'rgba(25, 118, 210, 0.08)',
  },
  sessionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  sessionRowPressed: {
    opacity: 0.5,
  },
  sessionRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chevron: {
    fontSize: 22,
    opacity: 0.4,
  },
});
