import type {
  StudyPlan,
  StudyPlanDaySession,
  StudyPlanTopicInput,
} from '../types/pixelbind';

export type PreferredStudySlot = 'pagi' | 'siang' | 'sore' | 'malam';
export type BurnoutLevel = 'Santai' | 'Pas' | 'Padat' | 'Rawan Burnout';

export interface PlannerConfig {
  title: string;
  startDate: string; // local YYYY-MM-DD
  endDate: string; // local YYYY-MM-DD
  restDays: number[]; // 0=Sun..6=Sat
  preferredTime: PreferredStudySlot;
  maxSessionMinutes: number; // 15..45
  breakMinutes: number;
  includeBufferDays: boolean;
  topics: StudyPlanTopicInput[];
}

export interface PlannerAnalysis {
  totalRawMinutes: number;
  totalBufferedMinutes: number;
  availableDays: number;
  avgMinutesPerDay: number;
  loadLevel: BurnoutLevel;
  recommendedDays: number;
  suggestedExtraDays: number;
  sessions: StudyPlanDaySession[];
}

const SLOT_START_TIME: Record<PreferredStudySlot, string> = {
  pagi: '07:00',
  siang: '13:30',
  sore: '16:30',
  malam: '19:30',
};

export function preferredSlotToClock(slot: PreferredStudySlot): string {
  return SLOT_START_TIME[slot] || '19:30';
}

function parseLocalDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatLocalDateKey(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseQuickPasteTopics(rawText: string): StudyPlanTopicInput[] {
  const lines = String(rawText || '')
    .split('\n')
    .map((l) => l.trim().replace(/^[-*•\d.)]+\s*/, ''))
    .filter(Boolean);
  return lines.map((title, idx) => {
    const topic: StudyPlanTopicInput = {
      id: `top_${Date.now()}_${idx}`,
      title: title.slice(0, 140),
      difficulty: 'sedang',
      length: 'sedang',
      estimatedMinutes: 30,
      completed: false,
    };
    return topic;
  });
}

export function estimateTopicMinutes(topic: StudyPlanTopicInput): number {
  const diffBase =
    topic.difficulty === 'mudah' ? 20 : topic.difficulty === 'sulit' ? 45 : 30;
  const lenMult =
    topic.length === 'pendek' ? 0.8 : topic.length === 'panjang' ? 1.45 : 1;
  return Math.round(diffBase * lenMult);
}

export function getStudyDaysInRange(
  startDate: string,
  endDate: string,
  restDays: number[],
  includeBufferDays: boolean
): string[] {
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [startDate];
  }
  const days: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && days.length < 180) {
    if (!restDays.includes(cursor.getDay())) {
      days.push(formatLocalDateKey(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  if (days.length === 0) days.push(startDate);
  if (includeBufferDays && days.length >= 4) {
    return days.slice(0, days.length - 1);
  }
  return days;
}

export function buildStudyPlanSchedule(cfg: PlannerConfig): PlannerAnalysis {
  const rawTopics = cfg.topics.filter((t) => t.title.trim().length > 0);
  const maxSession = Math.max(15, Math.min(45, Math.round(cfg.maxSessionMinutes || 25)));
  const breakMins = Math.max(5, Math.min(20, Math.round(cfg.breakMinutes || 5)));
  const bufferRate = cfg.includeBufferDays ? 0.18 : 0.15;

  // Anti-boredom alternating order: Mudah (Pemanasan) -> Sulit (Inti) -> Sedang (Penutup)
  const easy = rawTopics.filter((t) => t.difficulty === 'mudah');
  const med = rawTopics.filter((t) => t.difficulty === 'sedang');
  const hard = rawTopics.filter((t) => t.difficulty === 'sulit');

  const ordered: StudyPlanTopicInput[] = [];
  while (easy.length || med.length || hard.length) {
    if (easy.length) ordered.push(easy.shift()!);
    if (hard.length) ordered.push(hard.shift()!);
    if (med.length) ordered.push(med.shift()!);
  }

  let totalRawMinutes = 0;
  const chunks: Array<{
    topicId: string;
    title: string;
    minutes: number;
    slotLabel: StudyPlanDaySession['slotLabel'];
  }> = [];

  ordered.forEach((topic) => {
    const mins = topic.estimatedMinutes > 0 ? topic.estimatedMinutes : estimateTopicMinutes(topic);
    totalRawMinutes += mins;
    let remaining = mins;
    let part = 1;
    while (remaining > 0) {
      const slice = Math.min(maxSession, remaining);
      remaining -= slice;
      const slotLabel: StudyPlanDaySession['slotLabel'] =
        topic.difficulty === 'mudah'
          ? 'Pemanasan'
          : topic.difficulty === 'sulit'
          ? 'Inti'
          : 'Penutup';
      chunks.push({
        topicId: topic.id,
        title: mins > maxSession ? `${topic.title} (Bagian ${part})` : topic.title,
        minutes: slice,
        slotLabel,
      });
      part += 1;
    }
  });

  const totalBufferedMinutes = Math.round(totalRawMinutes * (1 + bufferRate));
  const activeDays = getStudyDaysInRange(
    cfg.startDate,
    cfg.endDate,
    cfg.restDays,
    cfg.includeBufferDays
  );
  const availableDays = Math.max(1, activeDays.length);
  const avgMinutesPerDay = Math.round(totalBufferedMinutes / availableDays);

  let loadLevel: BurnoutLevel = 'Pas';
  let suggestedExtraDays = 0;
  if (avgMinutesPerDay <= 35) loadLevel = 'Santai';
  else if (avgMinutesPerDay <= 75) loadLevel = 'Pas';
  else if (avgMinutesPerDay <= 120) {
    loadLevel = 'Padat';
    suggestedExtraDays = Math.max(1, Math.ceil((totalBufferedMinutes - availableDays * 75) / 60));
  } else {
    loadLevel = 'Rawan Burnout';
    suggestedExtraDays = Math.max(2, Math.ceil((totalBufferedMinutes - availableDays * 70) / 60));
  }

  const sessions: StudyPlanDaySession[] = [];
  const totalSlots = Math.max(1, chunks.length);
  const lastTopicByDay = new Map<string, string>();

  chunks.forEach((ch, idx) => {
    const dayIdx = Math.min(
      availableDays - 1,
      Math.floor((idx * availableDays) / totalSlots)
    );
    const dateKey = activeDays[dayIdx];
    sessions.push({
      id: `sps_${Date.now()}_${idx}`,
      date: dateKey,
      slotLabel: ch.slotLabel,
      topicId: ch.topicId,
      title: ch.title,
      durationMinutes: ch.minutes,
      breakMinutes: breakMins,
      completed: false,
      isBufferDay: false,
    });
    lastTopicByDay.set(dateKey, ch.title);
  });

  // Add automatic 5-minute "Review Kilat" the next active day
  for (let i = 0; i < activeDays.length - 1; i++) {
    const prevTitle = lastTopicByDay.get(activeDays[i]);
    if (prevTitle) {
      sessions.push({
        id: `sps_rev_${Date.now()}_${i}`,
        date: activeDays[i + 1],
        slotLabel: 'Review Kilat',
        topicId: 'review',
        title: `Review Kilat 5 Menit: ${prevTitle.slice(0, 60)}`,
        durationMinutes: 5,
        breakMinutes: 0,
        completed: false,
        isBufferDay: false,
      });
    }
  }

  const slotRank: Record<StudyPlanDaySession['slotLabel'], number> = {
    'Review Kilat': 0,
    Pemanasan: 1,
    Inti: 2,
    Penutup: 3,
    Cadangan: 4,
  };
  sessions.sort(
    (a, b) => a.date.localeCompare(b.date) || slotRank[a.slotLabel] - slotRank[b.slotLabel]
  );

  return {
    totalRawMinutes,
    totalBufferedMinutes,
    availableDays,
    avgMinutesPerDay,
    loadLevel,
    recommendedDays: availableDays + suggestedExtraDays,
    suggestedExtraDays,
    sessions,
  };
}

export function applyLazyMode(
  sessions: StudyPlanDaySession[],
  todayKey: string
): StudyPlanDaySession[] {
  const todayPending = sessions.filter((s) => s.date === todayKey && !s.completed);
  if (todayPending.length === 0) return sessions;
  const keep = [...todayPending].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
  const tomorrow = parseLocalDate(todayKey);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = formatLocalDateKey(tomorrow);
  return sessions.map((s) => {
    if (s.date === todayKey && !s.completed && s.id !== keep.id) {
      return {...s, date: tomorrowKey};
    }
    if (s.id === keep.id) {
      return {...s, durationMinutes: Math.min(s.durationMinutes, 10)};
    }
    return s;
  });
}

export function autoRescheduleOverdue(
  sessions: StudyPlanDaySession[],
  todayKey: string
): StudyPlanDaySession[] {
  let shift = 0;
  return sessions.map((s) => {
    if (s.date < todayKey && !s.completed) {
      const nextDate = parseLocalDate(todayKey);
      nextDate.setDate(nextDate.getDate() + Math.floor(shift / 2));
      shift += 1;
      return {...s, date: formatLocalDateKey(nextDate)};
    }
    return s;
  });
}

export function suggestNextDurationFromCheckIn(
  currentMax: number,
  feedback: 'pas' | 'kepanjangan' | 'kurang_lama'
): number {
  if (feedback === 'kepanjangan') return Math.max(15, currentMax - 5);
  if (feedback === 'kurang_lama') return Math.min(45, currentMax + 5);
  return currentMax;
}

export function generateStudyPlanIcs(plan: StudyPlan): string {
  const esc = (str: string) =>
    String(str || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bindexel//Manajemen Belajar//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  const baseTime = preferredSlotToClock(plan.preferredTime);
  const [baseH, baseM] = baseTime.split(':').map(Number);
  const perDayCount = new Map<string, number>();

  plan.sessions.forEach((s) => {
    const idxSameDay = perDayCount.get(s.date) || 0;
    perDayCount.set(s.date, idxSameDay + 1);
    const startTotalMin = (baseH || 19) * 60 + (baseM || 30) + idxSameDay * (s.durationMinutes + (s.breakMinutes || 5));
    const startDate = parseLocalDate(s.date);
    startDate.setHours(Math.floor(startTotalMin / 60) % 24, startTotalMin % 60, 0, 0);
    const endDate = new Date(startDate.getTime() + s.durationMinutes * 60 * 1000);

    const fmtDt = (d: Date) =>
      `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${s.id}@bindexel.app`);
    lines.push(`DTSTART:${fmtDt(startDate)}`);
    lines.push(`DTEND:${fmtDt(endDate)}`);
    lines.push(`SUMMARY:${esc(`[Belajar] ${s.title}`)}`);
    lines.push(`DESCRIPTION:${esc(`Slot: ${s.slotLabel} · Durasi: ${s.durationMinutes} menit`)}`);
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:-PT10M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${esc(`Pengingat belajar: ${s.title}`)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
