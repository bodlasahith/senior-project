import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { router, useLocalSearchParams } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { SwimSummaryCard } from '@/components/swim-summary-card';
import { ThemedView } from '@/components/themed-view';
import { Palette, Radius, Spacing, StrokeColors } from '@/constants/design';
import { sessionAPI } from '@/services/api';
import { getSession as getLocalSession } from '@/services/sessionStore';
import { buildSummaryCard, formatDuration, formatPaceClock } from '@/services/summary/summaryCard';

const STROKE_TYPES = ['Freestyle', 'Backstroke', 'Breaststroke', 'Butterfly', 'Front Crawl'];

export default function SessionDetailScreen() {
  const { id, data } = useLocalSearchParams<{ id: string; data?: string }>();

  // Seed from the session passed via navigation params (works without a backend
  // round-trip); fall back to fetching by id for deep links / cold loads.
  const [session, setSession] = useState<any>(() => {
    if (typeof data === 'string' && data.length > 0) {
      try {
        return JSON.parse(data);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(!session);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<View>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  // Snapshot the summary card to a PNG and open the share sheet.
  const shareCard = async () => {
    setShareError(null);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        setShareError('Sharing is not available on this device.');
        return;
      }
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share swim' });
    } catch (err) {
      console.error('Share card error:', err);
      setShareError('Could not share this swim. Try again.');
    }
  };

  useEffect(() => {
    if (session || !id) return;
    let cancelled = false;
    (async () => {
      try {
        setIsLoading(true);
        const local = await getLocalSession(id);
        if (local) {
          if (!cancelled) setSession(local);
          return;
        }
        const response = await sessionAPI.getSession(id);
        if (!cancelled) setSession(response.data.session);
      } catch {
        if (!cancelled) setError('This session isn\'t on this phone and couldn\'t be loaded from your backup.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, session]);

  if (isLoading) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator color={Palette.primary} />
        <ThemedText type="default" style={styles.subtle}>Loading swim…</ThemedText>
      </ThemedView>
    );
  }

  if (error || !session) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText type="subtitle">Swim not found</ThemedText>
        <ThemedText type="default" style={[styles.subtle, styles.centerText]}>
          {error || 'This swim may have been deleted, or removed from Apple Health.'}
        </ThemedText>
        <Pressable style={styles.button} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/history'))}>
          <ThemedText type="defaultSemiBold" style={styles.buttonText}>Back to History</ThemedText>
        </Pressable>
      </ThemedView>
    );
  }

  const summary = session.summary || {};
  const efficiency = session.efficiency || {};
  const strokeCounts: Record<string, number> = summary.strokeCounts || {};
  const totalStrokes = summary.totalStrokes ?? session.strokes?.length ?? 0;

  const breakdown = STROKE_TYPES
    .map((type) => ({ type, count: strokeCounts[type] || 0 }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);
  const maxCount = breakdown.reduce((m, s) => Math.max(m, s.count), 0) || 1;
  const breakdownTotal = breakdown.reduce((sum, s) => sum + s.count, 0) || 1;

  const startDate = session.startTime ? new Date(session.startTime) : null;
  const durationSec = session.duration || 0;
  const durationLabel = formatDuration(durationSec);
  const hasEfficiency = typeof efficiency.score === 'number' && efficiency.level !== 'no_data';
  const metrics = session.metrics || null;
  const isHealth = session.source === 'appleHealth';

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {/* Header */}
      <ThemedView style={styles.headerBlock}>
        <ThemedText type="title">
          {startDate ? startDate.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : 'Session'}
        </ThemedText>
        {startDate && (
          <ThemedText type="default" style={styles.subtle}>
            {startDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </ThemedText>
        )}
      </ThemedView>

      {session.demo ? (
        <View style={styles.demoBanner}>
          <ThemedText type="defaultSemiBold" style={styles.demoText}>Demo swim: sample data, not a real swim.</ThemedText>
        </View>
      ) : null}

      {/* Post-swim summary (imported and demo swims) */}
      {metrics && (
        <>
          {/* collapsable={false} keeps the wrapper as a real native view so it can be captured */}
          <View ref={cardRef} collapsable={false}>
            <SwimSummaryCard
              card={buildSummaryCard(session)}
              dateLabel={startDate ? startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null}
            />
          </View>
          <Pressable style={styles.button} onPress={shareCard}>
            <ThemedText type="defaultSemiBold" style={styles.buttonText}>Share swim</ThemedText>
          </Pressable>
          {shareError ? <ThemedText type="default" style={styles.subtle}>{shareError}</ThemedText> : null}
        </>
      )}

      {/* Top stats */}
      <ThemedView style={styles.card}>
        <View style={styles.statsRow}>
          <Stat label="Duration" value={durationLabel} />
          <Stat label="Strokes" value={`${totalStrokes}`} />
          {isHealth ? (
            <Stat label="Distance" value={metrics?.distanceMeters ? `${Math.round(metrics.distanceMeters)} m` : '—'} />
          ) : (
            <Stat
              label="Avg Conf."
              value={summary.averageConfidence != null ? `${Math.round(summary.averageConfidence * 100)}%` : '—'}
            />
          )}
        </View>
        {summary.dominantStroke ? (
          <ThemedText type="default" style={styles.subtle}>
            Dominant stroke: <ThemedText type="defaultSemiBold">{summary.dominantStroke}</ThemedText>
          </ThemedText>
        ) : null}
      </ThemedView>

      {/* Apple Watch metrics */}
      {metrics && (
        <ThemedView style={styles.card}>
          <ThemedText type="subtitle">Swim</ThemedText>
          <View style={styles.statsRow}>
            <Stat label="Pace /100 m" value={metrics.pacePer100mSec ? formatPaceClock(metrics.pacePer100mSec) : '—'} />
            <Stat label="SWOLF" value={metrics.avgSwolf != null ? String(Math.round(metrics.avgSwolf)) : '—'} />
            <Stat label="Strokes/min" value={metrics.strokeRate != null ? String(Math.round(metrics.strokeRate)) : '—'} />
          </View>
          <View style={styles.statsRow}>
            <Stat label="Avg HR" value={metrics.avgHeartRate ? `${metrics.avgHeartRate}` : '—'} />
            <Stat label="Max HR" value={metrics.maxHeartRate ? `${metrics.maxHeartRate}` : '—'} />
            <Stat label="Laps" value={metrics.lapCount ? String(metrics.lapCount) : '—'} />
          </View>
          <ThemedText type="default" style={styles.subtle}>
            From Apple Watch{metrics.poolLengthMeters ? ` · ${Math.round(metrics.poolLengthMeters)} m pool` : ''}
          </ThemedText>
        </ThemedView>
      )}

      {/* One thing to fix */}
      {session.recommendation?.recommendation ? (
        <ThemedView style={styles.card}>
          <ThemedText type="subtitle">One Thing to Fix</ThemedText>
          <ThemedText type="defaultSemiBold">{session.recommendation.recommendation}</ThemedText>
          {session.recommendation.detail ? (
            <ThemedText type="default" style={styles.subtle}>{session.recommendation.detail}</ThemedText>
          ) : null}
        </ThemedView>
      ) : null}

      {/* Stroke breakdown */}
      <ThemedView style={styles.card}>
        <ThemedText type="subtitle">Stroke Breakdown</ThemedText>
        {breakdown.length === 0 ? (
          <ThemedText type="default" style={styles.subtle}>No strokes recorded for this session.</ThemedText>
        ) : (
          breakdown.map((s) => (
            <View key={s.type} style={styles.breakdownRow}>
              <View style={styles.breakdownLabelRow}>
                <ThemedText type="default">{s.type}</ThemedText>
                <ThemedText type="defaultSemiBold">
                  {s.count} · {Math.round((s.count / breakdownTotal) * 100)}%
                </ThemedText>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${(s.count / maxCount) * 100}%`, backgroundColor: StrokeColors[s.type] || Palette.primary },
                  ]}
                />
              </View>
            </View>
          ))
        )}
      </ThemedView>

      {/* Efficiency */}
      <ThemedView style={styles.efficiencyCard}>
        <ThemedText type="subtitle">Efficiency</ThemedText>
        {hasEfficiency ? (
          <>
            <View style={styles.effRow}>
              <ThemedText type="title" style={styles.effScore}>
                {Number(efficiency.score).toFixed(1)}%
              </ThemedText>
              {efficiency.level ? (
                <ThemedText type="defaultSemiBold" style={styles.effLevel}>{String(efficiency.level)}</ThemedText>
              ) : null}
            </View>
            {efficiency.feedback ? (
              <ThemedText type="default" style={styles.feedback}>💡 {efficiency.feedback}</ThemedText>
            ) : null}
            {(efficiency.workOutput != null || efficiency.workInput != null) && (
              <ThemedText type="default" style={styles.subtle}>
                {efficiency.workOutput != null ? `⚡ ${Math.round(efficiency.workOutput).toLocaleString()} J out` : ''}
                {efficiency.workOutput != null && efficiency.workInput != null ? '   ' : ''}
                {efficiency.workInput != null ? `🔥 ${Math.round(efficiency.workInput).toLocaleString()} J in` : ''}
              </ThemedText>
            )}
          </>
        ) : (
          <ThemedText type="default" style={styles.subtle}>
            {isHealth
              ? 'No efficiency score: Apple Health has no heart rate for this swim.'
              : 'No efficiency data — a heart rate monitor was not connected for this session.'}
          </ThemedText>
        )}
      </ThemedView>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <ThemedText type="title" style={styles.statValue}>{value}</ThemedText>
      <ThemedText type="default" style={styles.statLabel}>{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  demoBanner: { padding: Spacing.md, borderRadius: Radius.sm, backgroundColor: Palette.warning },
  demoText: { color: Palette.onWarning, fontSize: 13 },
  button: {
    minHeight: 44, paddingHorizontal: Spacing.lg, borderRadius: Radius.sm,
    alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch', backgroundColor: Palette.primarySoft,
  },
  buttonText: { color: Palette.primary },
  scroll: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.xl },
  centerText: { textAlign: 'center' },
  headerBlock: { gap: Spacing.xs },
  subtle: { color: Palette.muted },

  card: { padding: Spacing.lg, borderRadius: Radius.md, gap: Spacing.md, backgroundColor: Palette.surface },
  statsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', gap: 2 },
  statValue: { fontSize: 24, fontWeight: '700' },
  statLabel: { fontSize: 11, color: Palette.muted },

  breakdownRow: { gap: 6 },
  breakdownLabelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: Palette.track, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },

  efficiencyCard: {
    padding: Spacing.lg, borderRadius: Radius.md, gap: 10,
    backgroundColor: Palette.successSoft,
    borderWidth: 1, borderColor: Palette.successBorder,
  },
  effRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.md },
  effScore: { fontSize: 34, color: Palette.success, fontWeight: '800' },
  effLevel: { textTransform: 'capitalize', fontSize: 14 },
  feedback: { lineHeight: 20 },
});
