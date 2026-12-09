import { Platform } from 'react-native';

import { debug } from '@/services/debug';

/**
 * Heart rate during a phone-recorded session, read from Apple Health.
 *
 * An Apple Watch running a workout writes heart rate samples to Health every
 * few seconds; this polls for samples since the session started. It replaces
 * the old WearableService, whose HealthKit and Bluetooth libraries were never
 * installed, so it never produced a reading.
 */

const POLL_MS = 15000;
const HR_TYPE = 'HKQuantityTypeIdentifierHeartRate';

type HealthKit = typeof import('@kingstinct/react-native-healthkit');

async function loadHealthKit(): Promise<HealthKit | null> {
  if (Platform.OS !== 'ios') return null;
  try {
    return await import('@kingstinct/react-native-healthkit');
  } catch {
    return null;
  }
}

export default class HeartRateService {
  onHeartRateUpdate: ((bpm: number) => void) | null = null;
  onConnectionChange: ((status: 'connected' | 'disconnected', source: string) => void) | null = null;

  private hk: HealthKit | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startedAt: Date | null = null;
  private samples: { bpm: number; at: number }[] = [];

  /** Whether Apple Health is available on this device. */
  async initialize(): Promise<{ healthKitAvailable: boolean }> {
    this.hk = await loadHealthKit();
    let available = false;
    try {
      available = !!this.hk && (await this.hk.isHealthDataAvailableAsync());
    } catch {
      available = false;
    }
    if (!available) this.hk = null;
    return { healthKitAvailable: available };
  }

  async startMonitoring(): Promise<void> {
    this.stopMonitoring();
    this.samples = [];
    this.startedAt = new Date();
    if (!this.hk) return;
    try {
      const granted = await this.hk.requestAuthorization({ toRead: [HR_TYPE] as any });
      if (!granted) return;
    } catch {
      return;
    }
    this.timer = setInterval(() => void this.poll(), POLL_MS);
  }

  private async poll(): Promise<void> {
    if (!this.hk || !this.startedAt) return;
    try {
      const rows = await this.hk.queryQuantitySamples(HR_TYPE, {
        limit: 0,
        unit: 'count/min',
        filter: { date: { startDate: this.startedAt } } as any,
      });
      const seen = new Set(this.samples.map((s) => s.at));
      for (const r of rows) {
        const at = new Date(r.startDate).getTime();
        if (r.quantity > 0 && !seen.has(at)) this.samples.push({ bpm: Math.round(r.quantity), at });
      }
      if (this.samples.length > 0) {
        this.samples.sort((a, b) => a.at - b.at);
        this.onConnectionChange?.('connected', 'Apple Watch');
        this.onHeartRateUpdate?.(this.samples[this.samples.length - 1].bpm);
      }
    } catch (e) {
      debug('Heart rate poll failed:', e);
    }
  }

  stopMonitoring(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Mean of the samples seen during the session, or 0 if none. */
  getAverageHeartRate(): number {
    if (this.samples.length === 0) return 0;
    return Math.round(this.samples.reduce((sum, s) => sum + s.bpm, 0) / this.samples.length);
  }

  dispose(): void {
    this.stopMonitoring();
    this.onHeartRateUpdate = null;
    this.onConnectionChange = null;
  }
}
