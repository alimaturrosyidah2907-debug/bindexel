// Offline-first step counter bridge:
// 1) Web fallback: DeviceMotionEvent peak detector + optional Geolocation Haversine distance
// 2) Native Android (Capacitor) adapter contract for Foreground Service TYPE_STEP_COUNTER

export interface NativeStepPlugin {
  startBackgroundService(): Promise<{started: boolean}>;
  stopBackgroundService(): Promise<{stopped: boolean}>;
  readNativeSteps(dateKey: string): Promise<{steps: number; distanceMeters?: number}>;
}

declare global {
  interface Window {
    Capacitor?: {
      Plugins?: {
        BindexelSteps?: NativeStepPlugin;
      };
    };
  }
}

export function isNativeStepAvailable(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.Capacitor?.Plugins?.BindexelSteps
  );
}

export async function startBackgroundService(): Promise<boolean> {
  if (!isNativeStepAvailable()) return false;
  try {
    const res = await window.Capacitor!.Plugins!.BindexelSteps!.startBackgroundService();
    return Boolean(res?.started);
  } catch {
    return false;
  }
}

export async function stopBackgroundService(): Promise<boolean> {
  if (!isNativeStepAvailable()) return false;
  try {
    const res = await window.Capacitor!.Plugins!.BindexelSteps!.stopBackgroundService();
    return Boolean(res?.stopped);
  } catch {
    return false;
  }
}

export async function readNativeSteps(dateKey: string): Promise<{steps: number; distanceMeters?: number} | null> {
  if (!isNativeStepAvailable()) return null;
  try {
    return await window.Capacitor!.Plugins!.BindexelSteps!.readNativeSteps(dateKey);
  } catch {
    return null;
  }
}

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function estimateStepsFromAccelMagnitude(
  magnitude: number,
  lastMagnitude: number,
  lastPeakMs: number,
  nowMs: number,
  threshold = 11.4,
  minIntervalMs = 280
): {detected: boolean; nextPeakMs: number} {
  const crossedUp = magnitude >= threshold && lastMagnitude < threshold;
  if (crossedUp && nowMs - lastPeakMs >= minIntervalMs) {
    return {detected: true, nextPeakMs: nowMs};
  }
  return {detected: false, nextPeakMs: lastPeakMs};
}

const STEP_QUEUE_KEY = 'bindexel_step_offline_queue_v1';

export interface QueuedStepUpdate {
  date: string;
  steps: number;
  distanceMeters?: number;
  targetSteps?: number;
  source: 'manual' | 'motion' | 'gps' | 'native';
  updatedAtMs: number;
}

export function queueOfflineStepUpdate(update: QueuedStepUpdate): void {
  try {
    const raw = localStorage.getItem(STEP_QUEUE_KEY);
    const list: QueuedStepUpdate[] = raw ? JSON.parse(raw) : [];
    const rest = list.filter((x) => x.date !== update.date);
    rest.push(update);
    localStorage.setItem(STEP_QUEUE_KEY, JSON.stringify(rest));
  } catch {
    // Ignore storage errors
  }
}

export function flushOfflineStepQueue(): QueuedStepUpdate[] {
  try {
    const raw = localStorage.getItem(STEP_QUEUE_KEY);
    if (!raw) return [];
    localStorage.removeItem(STEP_QUEUE_KEY);
    return JSON.parse(raw) as QueuedStepUpdate[];
  } catch {
    return [];
  }
}
