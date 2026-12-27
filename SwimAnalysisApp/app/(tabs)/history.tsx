import { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Palette, Radius, Spacing } from '@/constants/design';
import { useThemeColor } from '@/hooks/use-theme-color';
import { buildSessionRow } from '@/services/history/sessionRow';
import { computeAnalytics, listSessions } from '@/services/sessionStore';
import { autoImportSwimsIfConnected, importSwimsFromHealth } from '@/services/health/healthImport';
import { disableDemoMode, enableDemoMode } from '@/services/demo/demoMode';

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const backgroundColor = useThemeColor({}, 'background');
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
    <ScrollView
      style={{ backgroundColor }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }]}
    >
      <View style={styles.header}>
        <ThemedText type="title">History</ThemedText>
        <ThemedText type="default" style={styles.muted}>Last 30 days</ThemedText>
      </View>

      <View style={styles.actions}>
        <Pressable style={[styles.button, styles.actionButton]} onPress={loadHistory} disabled={isLoading}>
          <ThemedText type="default" style={styles.buttonText}>Refresh</ThemedText>
        </Pressable>
        {Platform.OS === 'ios' && (
          <Pressable style={[styles.button, styles.actionButton]} onPress={importFromHealth} disabled={isImporting}>
            {isImporting ? (
              <ActivityIndicator color={Palette.primary} />
            ) : (
              <ThemedText type="default" style={styles.buttonText}>Import from Health</ThemedText>
            )}
          </Pressable>
        )}
      </View>
      {importMessage && <ThemedText type="default" style={styles.muted}>{importMessage}</ThemedText>}

      {hasDemo && (
        <View style={styles.demoBanner}>
          <ThemedText type="defaultSemiBold" style={styles.demoText}>
            Demo data: these are sample swims, not yours.
          </ThemedText>
          <Pressable onPress={toggleDemo} hitSlop={8}>
            <ThemedText type="defaultSemiBold" style={styles.demoText}>Remove</ThemedText>
          </Pressable>
        </View>
      )}

      {isLoading && sessions.length === 0 ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={Palette.primary} />
          <ThemedText type="default" style={styles.muted}>Loading your swims…</ThemedText>
        </View>
      ) : error ? (
        <View style={styles.centerState}>
          <ThemedText type="defaultSemiBold">{error}</ThemedText>
          <Pressable style={styles.button} onPress={loadHistory}>
            <ThemedText type="default" style={styles.buttonText}>Try again</ThemedText>
          </Pressable>
        </View>
      ) : sessions.length === 0 ? (
        <View style={[styles.card, styles.centerState]}>
          <ThemedText type="subtitle">No swims yet</ThemedText>
          <ThemedText type="default" style={[styles.muted, styles.centerText]}>
            {Platform.OS === 'ios'
              ? 'Import your Apple Watch swims, record one on the Session tab, or look around with sample data. Everything stays on this phone, no account needed.'
              : 'Record a swim on the Session tab, or look around with sample data. Everything stays on this phone, no account needed.'}
          </ThemedText>
          <Pressable style={[styles.button, styles.fullWidth]} onPress={toggleDemo}>
            <ThemedText type="default" style={styles.buttonText}>Explore with demo swims</ThemedText>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.statsRow}>
            <Stat label="Swims" value={String(analytics?.totalSessions || 0)} />
            <Stat label="Strokes" value={String(analytics?.totalStrokes || 0)} />
            <Stat label="Avg eff." value={analytics?.avgEfficiency ? `${analytics.avgEfficiency.toFixed(1)}%` : '--'} />
            <Stat label="Best eff." value={analytics?.bestEfficiency ? `${analytics.bestEfficiency.toFixed(1)}%` : '--'} />
          </View>

          <View style={styles.card}>
            <ThemedText type="subtitle">Recent swims</ThemedText>
            {sessions.map((session, i) => {
              const row = buildSessionRow(session);
              return (
                <Pressable
                  key={session._id}
                  style={({ pressed }) => [styles.sessionRow, i > 0 && styles.rowDivider, pressed && styles.sessionRowPressed]}
                  onPress={() =>
                    router.push({
                      pathname: '/session/[id]',
                      params: { id: session._id, data: JSON.stringify(session) },
                    })
                  }
                >
                  <View style={styles.rowText}>
                    <ThemedText type="defaultSemiBold">{row.date}</ThemedText>
                    <ThemedText type="default" style={styles.muted}>{row.detail}</ThemedText>
                  </View>
                  <View style={styles.sessionRowRight}>
                    <ThemedText type="defaultSemiBold" style={styles.efficiency}>{row.efficiency}</ThemedText>
                    <ThemedText type="default" style={styles.chevron}>›</ThemedText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <ThemedText type="defaultSemiBold" style={styles.statValue}>{value}</ThemedText>
      <ThemedText type="default" style={styles.statLabel}>{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: Spacing.lg, gap: Spacing.lg },
  header: { gap: Spacing.xs },
  muted: { color: Palette.muted },
  centerText: { textAlign: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  actionButton: { flex: 1 },
  fullWidth: { alignSelf: 'stretch' },
  button: {
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.primarySoft,
  },
  buttonText: { color: Palette.primary, fontWeight: '600' },
  demoBanner: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: Spacing.md, borderRadius: Radius.sm, backgroundColor: Palette.warning,
  },
  demoText: { color: Palette.onWarning, fontSize: 13 },
  centerState: { gap: Spacing.md, alignItems: 'center', paddingVertical: Spacing.xl },
  card: { padding: Spacing.lg, borderRadius: Radius.md, gap: Spacing.xs, backgroundColor: Palette.surface },
  statsRow: { flexDirection: 'row', gap: Spacing.sm },
  stat: {
    flex: 1, paddingVertical: Spacing.md, borderRadius: Radius.sm,
    alignItems: 'center', backgroundColor: Palette.surface,
  },
  statValue: { fontSize: 18 },
  statLabel: { fontSize: 12, color: Palette.muted },
  sessionRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Palette.divider },
  rowText: { flex: 1, gap: 2 },
  sessionRowPressed: { opacity: 0.5 },
  sessionRowRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  efficiency: { color: Palette.success },
  chevron: { fontSize: 22, opacity: 0.4 },
});
