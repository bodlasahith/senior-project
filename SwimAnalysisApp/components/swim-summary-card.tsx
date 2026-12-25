import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { SummaryCard } from '@/services/summary/summaryCard';

/**
 * The post-swim headline card: distance, time, pace, SWOLF, efficiency and
 * the One Thing to Fix. Fixed colors (not theme-dependent) so it looks the
 * same in light and dark mode and when shared as an image later.
 */
export function SwimSummaryCard({ card, dateLabel }: { card: SummaryCard; dateLabel: string | null }) {
  const stats = [
    { label: 'Time', value: card.duration },
    { label: 'Pace', value: card.pace },
    { label: 'SWOLF', value: card.swolf },
    { label: 'Efficiency', value: card.efficiency },
  ].filter((s): s is { label: string; value: string } => s.value != null);

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <ThemedText type="defaultSemiBold" style={styles.kicker}>
          {card.demo ? 'DEMO SWIM' : 'SWIM SUMMARY'}
        </ThemedText>
        {dateLabel ? <ThemedText type="default" style={styles.date}>{dateLabel}</ThemedText> : null}
      </View>

      <ThemedText type="title" style={styles.hero}>{card.distance ?? card.duration}</ThemedText>

      <View style={styles.statsRow}>
        {stats
          .filter((s) => !(card.distance == null && s.label === 'Time'))
          .map((s) => (
            <View key={s.label} style={styles.stat}>
              <ThemedText type="defaultSemiBold" style={styles.statValue}>{s.value}</ThemedText>
              <ThemedText type="default" style={styles.statLabel}>{s.label}</ThemedText>
            </View>
          ))}
      </View>

      {card.fix ? (
        <View style={styles.fix}>
          <ThemedText type="default" style={styles.fixLabel}>ONE THING TO FIX</ThemedText>
          <ThemedText type="defaultSemiBold" style={styles.fixText}>{card.fix}</ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: 20, gap: 14, backgroundColor: '#0B3D6B' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { color: '#7CC4FF', fontSize: 12, letterSpacing: 1.2 },
  date: { color: '#CFE6FF', fontSize: 13 },
  hero: { color: '#fff', fontSize: 44, lineHeight: 48 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  stat: { gap: 2 },
  statValue: { color: '#fff', fontSize: 18 },
  statLabel: { color: '#CFE6FF', fontSize: 11 },
  fix: { padding: 12, borderRadius: 12, gap: 4, backgroundColor: 'rgba(255, 255, 255, 0.1)' },
  fixLabel: { color: '#7CC4FF', fontSize: 11, letterSpacing: 1 },
  fixText: { color: '#fff' },
});
