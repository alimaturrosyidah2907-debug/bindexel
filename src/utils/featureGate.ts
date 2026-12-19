import type {UserProfile} from '../types/pixelbind';
import {getTrialStatus} from './analytics';

export type GatedFeatureId =
  | 'unlimited_subjects'
  | 'custom_timer'
  | 'long_break'
  | 'add_five_minutes'
  | 'review_dates'
  | 'auto_shift_overdue'
  | 'study_analytics'
  | 'ambient_audio'
  | 'ai_pdf_generator'
  | 'weakness_map';

export interface FeatureAccessResult {
  allowed: boolean;
  reason: string;
  upgradeLabel: string;
}

export const FREE_MAX_ACTIVE_SUBJECTS = 3;

export const GATED_FEATURE_LABELS: Record<GatedFeatureId, string> = {
  unlimited_subjects: 'Lebih dari 3 pelajaran aktif',
  custom_timer: 'Durasi timer fokus & istirahat kustom',
  long_break: 'Mode istirahat panjang & ronde kustom',
  add_five_minutes: 'Tombol cepat +5 Menit saat timer jalan',
  review_dates: 'Jadwal review ulang otomatis (H+1/3/7/14)',
  auto_shift_overdue: 'Tombol 1-klik Geser ke Besok',
  study_analytics: 'Analitik jam belajar & tren skor lengkap',
  ambient_audio: 'Audio fokus suasana hujan (ambient)',
  ai_pdf_generator: 'Generator Kuis otomatis dari PDF',
  weakness_map: 'Peta kelemahan per topik & rata-rata waktu',
};

export function hasFullStudyAccess(profile: UserProfile, nowMs: number = Date.now()): boolean {
  if (profile.isPremium) return true;
  const trial = getTrialStatus(profile, nowMs);
  return !trial.isExpired;
}

export function checkStudyFeature(
  feature: GatedFeatureId,
  profile: UserProfile,
  nowMs: number = Date.now(),
): FeatureAccessResult {
  if (hasFullStudyAccess(profile, nowMs)) {
    return {
      allowed: true,
      reason: '',
      upgradeLabel: '',
    };
  }
  return {
    allowed: false,
    reason: `Fitur "${GATED_FEATURE_LABELS[feature]}" tersedia pada akses penuh setelah masa coba 7 hari berakhir.`,
    upgradeLabel: 'Buka Akses Penuh',
  };
}

export function canCreateSubject(
  activeSubjectCount: number,
  profile: UserProfile,
  nowMs: number = Date.now(),
): FeatureAccessResult {
  if (activeSubjectCount < FREE_MAX_ACTIVE_SUBJECTS) {
    return {allowed: true, reason: '', upgradeLabel: ''};
  }
  return checkStudyFeature('unlimited_subjects', profile, nowMs);
}
