import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { enableDemoMode } from '@/services/demo/demoMode';
import { importSwimsFromHealth, isHealthImportAvailable } from '@/services/health/healthImport';
import { completeOnboarding } from '@/services/onboarding/onboarding';
import { DEFAULT_WEEKLY_GOAL, WEEKLY_GOAL_OPTIONS } from '@/services/onboarding/weeklyGoal';

const STEPS = 3;

/**
 * First-launch walkthrough: what the app does → bring in swims (Apple Health
 * or demo) → weekly goal. Every step can be skipped; skipping or finishing
 * marks onboarding done so it never shows again.
 */
export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [healthAvailable, setHealthAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [swimsMessage, setSwimsMessage] = useState<string | null>(null);
  const [hasSwims, setHasSwims] = useState(false);
  const [goal, setGoal] = useState(DEFAULT_WEEKLY_GOAL);

  useEffect(() => {
    if (Platform.OS === 'ios') isHealthImportAvailable().then(setHealthAvailable);
  }, []);

  const finish = async (weeklyGoal: number) => {
    try {
      await completeOnboarding(weeklyGoal);
    } catch (err) {
      console.error('Onboarding save error:', err);
    }
    router.replace(hasSwims ? '/(tabs)/history' : '/(tabs)');
  };

  const connectHealth = async () => {
    setBusy(true);
    setSwimsMessage(null);
    try {
      const result = await importSwimsFromHealth();
      if (result.status === 'ok') {
        setHasSwims(result.imported > 0);
        setSwimsMessage(
          result.imported > 0
            ? `Imported ${result.imported} swim${result.imported === 1 ? '' : 's'}.`
            : 'Connected. New Apple Watch swims will appear after your next Pool Swim.'
        );
        setStep(2);
      } else if (result.status === 'denied') {
        setSwimsMessage('Allow access in Settings > Health > Data Access, or try the demo swims.');
      } else {
        setSwimsMessage('Apple Health is not available on this device. Try the demo swims.');
      }
    } catch (err) {
      console.error('Onboarding import error:', err);
      setSwimsMessage('Import failed. You can try again later from History.');
    } finally {
      setBusy(false);
    }
  };

  const tryDemo = async () => {
    setBusy(true);
    try {
      await enableDemoMode();
      setHasSwims(true);
      setSwimsMessage('Added 9 sample swims. Remove them any time from History.');
      setStep(2);
    } catch (err) {
      console.error('Onboarding demo error:', err);
      setSwimsMessage('Could not add the demo swims.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.topRow}>
        <View style={styles.dots}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
          ))}
        </View>
        <Pressable onPress={() => finish(goal)} hitSlop={12}>
          <ThemedText type="defaultSemiBold" style={styles.skip}>Skip</ThemedText>
        </Pressable>
      </View>

      <View style={styles.body}>
        {step === 0 && (
          <>
            <ThemedText type="title">Swim smarter</ThemedText>
            <ThemedText type="default">
              Every swim gets a breakdown of pace, SWOLF, stroke rate and heart rate, plus one thing to fix next time.
            </ThemedText>
            <ThemedText type="default">
              Swims recorded on your Apple Watch come straight in from Apple Health. Nothing to set up on the deck.
            </ThemedText>
          </>
        )}

        {step === 1 && (
          <>
            <ThemedText type="title">Bring in your swims</ThemedText>
            <ThemedText type="default">
              {healthAvailable
                ? 'Connect Apple Health to analyze your Apple Watch swims. Access is read-only.'
                : 'No Apple Watch? Explore the app with sample swims first.'}
            </ThemedText>
            {healthAvailable && (
              <Pressable style={styles.primaryButton} onPress={connectHealth} disabled={busy}>
                <ThemedText type="defaultSemiBold" style={styles.primaryText}>Connect Apple Health</ThemedText>
              </Pressable>
            )}
            <Pressable style={styles.secondaryButton} onPress={tryDemo} disabled={busy}>
              <ThemedText type="defaultSemiBold" style={styles.secondaryText}>Try demo swims</ThemedText>
            </Pressable>
            {busy && <ActivityIndicator />}
          </>
        )}

        {step === 2 && (
          <>
            <ThemedText type="title">Weekly goal</ThemedText>
            <ThemedText type="default">How many swims a week are you aiming for?</ThemedText>
            <View style={styles.goalRow}>
              {WEEKLY_GOAL_OPTIONS.map((option) => (
                <Pressable
                  key={option}
                  style={[styles.goalOption, option === goal && styles.goalOptionActive]}
                  onPress={() => setGoal(option)}>
                  <ThemedText type="subtitle" style={option === goal ? styles.primaryText : undefined}>
                    {option}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {swimsMessage && <ThemedText type="default">{swimsMessage}</ThemedText>}
      </View>

      {step === 0 && (
        <Pressable style={styles.primaryButton} onPress={() => setStep(1)}>
          <ThemedText type="defaultSemiBold" style={styles.primaryText}>Get started</ThemedText>
        </Pressable>
      )}
      {step === 1 && (
        <Pressable style={styles.secondaryButton} onPress={() => setStep(2)} disabled={busy}>
          <ThemedText type="defaultSemiBold" style={styles.secondaryText}>Not now</ThemedText>
        </Pressable>
      )}
      {step === 2 && (
        <Pressable style={styles.primaryButton} onPress={() => finish(goal)}>
          <ThemedText type="defaultSemiBold" style={styles.primaryText}>Done</ThemedText>
        </Pressable>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24, gap: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dots: { flexDirection: 'row', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(25, 118, 210, 0.25)' },
  dotActive: { backgroundColor: '#1976D2', width: 20 },
  skip: { color: '#1976D2' },
  body: { flex: 1, justifyContent: 'center', gap: 16 },
  primaryButton: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: '#1976D2' },
  primaryText: { color: '#fff' },
  secondaryButton: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(25, 118, 210, 0.12)',
  },
  secondaryText: { color: '#1976D2' },
  goalRow: { flexDirection: 'row', gap: 12 },
  goalOption: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(25, 118, 210, 0.12)',
  },
  goalOptionActive: { backgroundColor: '#1976D2' },
});
