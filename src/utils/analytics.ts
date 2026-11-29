import type {
  AlarmItem,
  CalendarEvent,
  FinanceTransaction,
  HabitCalendar,
  JournalPage,
  SavingsBox,
  SavingsGoal,
  TrackerLog,
  UserProfile,
  WorkspaceState,
} from '../types/pixelbind';

export const OWNER_EMAIL = 'alimaturrosyidah2907@gmail.com';
export const TRIAL_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari (168 jam)

export function isSingleAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase();
}

export function toDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toTimeKey(d: Date = new Date()): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getEventsForDate(events: CalendarEvent[], dateKey: string): CalendarEvent[] {
  return events
    .filter((ev) => ev.date === dateKey)
    .sort((a, b) => (a.time || '23:59').localeCompare(b.time || '23:59'));
}

export function shouldTriggerAlarm(alarm: AlarmItem, now: Date = new Date()): boolean {
  if (!alarm.enabled) return false;
  const dateKey = toDateKey(now);
  const timeKey = toTimeKey(now);
  if (alarm.time !== timeKey) return false;
  if (alarm.date && alarm.date !== dateKey) return false;
  if (alarm.daysOfWeek.length > 0 && !alarm.daysOfWeek.includes(now.getDay())) {
    return false;
  }
  const triggerStamp = `${dateKey} ${timeKey}`;
  if (alarm.lastTriggeredKey === triggerStamp) return false;
  return true;
}

export function shouldTriggerCalendarReminder(
  ev: CalendarEvent,
  now: Date = new Date(),
  triggeredKeys?: Set<string>
): boolean {
  if (ev.completed || !ev.date || !ev.time || !ev.time.includes(':')) return false;
  const eventMs = new Date(`${ev.date}T${ev.time}:00`).getTime();
  if (Number.isNaN(eventMs)) return false;
  const offsetMin = Math.max(0, ev.reminderMinutesBefore ?? 0);
  const triggerAt = new Date(eventMs - offsetMin * 60000);
  const nowDate = toDateKey(now);
  const nowTime = toTimeKey(now);
  if (toDateKey(triggerAt) !== nowDate || toTimeKey(triggerAt) !== nowTime) {
    return false;
  }
  const stamp = `${ev.id}@${nowDate} ${nowTime}`;
  if (triggeredKeys && triggeredKeys.has(stamp)) return false;
  return true;
}

export function shouldTriggerJournalReminder(
  enabled: boolean | undefined,
  reminderTime: string | undefined,
  now: Date = new Date(),
  lastTriggeredKey?: string
): boolean {
  if (!enabled || !reminderTime || !reminderTime.includes(':')) return false;
  const nowDate = toDateKey(now);
  const nowTime = toTimeKey(now);
  if (nowTime !== reminderTime) return false;
  const stamp = `${nowDate} ${nowTime}`;
  return lastTriggeredKey !== stamp;
}

export function calculateSleepHours(sleepStart?: string, sleepEnd?: string): number {
  if (!sleepStart || !sleepEnd || !sleepStart.includes(':') || !sleepEnd.includes(':')) {
    return 0;
  }
  const [sh, sm] = sleepStart.split(':').map(Number);
  const [eh, em] = sleepEnd.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) {
    endMin += 24 * 60;
  }
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

export function computeZodiacAndShio(birthDateStr: string): {
  zodiac: string;
  shio: string;
  age: number | null;
} {
  if (!birthDateStr) return {zodiac: '-', shio: '-', age: null};
  const d = new Date(birthDateStr + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return {zodiac: '-', shio: '-', age: null};

  const month = d.getMonth() + 1;
  const day = d.getDate();
  const year = d.getFullYear();

  const zodiacRanges: Array<{name: string; start: [number, number]; end: [number, number]}> = [
    {name: 'Capricorn', start: [12, 22], end: [1, 19]},
    {name: 'Aquarius', start: [1, 20], end: [2, 18]},
    {name: 'Pisces', start: [2, 19], end: [3, 20]},
    {name: 'Aries', start: [3, 21], end: [4, 19]},
    {name: 'Taurus', start: [4, 20], end: [5, 20]},
    {name: 'Gemini', start: [5, 21], end: [6, 20]},
    {name: 'Cancer', start: [6, 21], end: [7, 22]},
    {name: 'Leo', start: [7, 23], end: [8, 22]},
    {name: 'Virgo', start: [8, 23], end: [9, 22]},
    {name: 'Libra', start: [9, 23], end: [10, 22]},
    {name: 'Scorpio', start: [10, 23], end: [11, 21]},
    {name: 'Sagittarius', start: [11, 22], end: [12, 21]},
  ];

  let zodiac = 'Capricorn';
  for (const z of zodiacRanges) {
    const [sm, sd] = z.start;
    const [em, ed] = z.end;
    if (sm === 12 && em === 1) {
      if ((month === 12 && day >= sd) || (month === 1 && day <= ed)) {
        zodiac = z.name;
        break;
      }
    } else if ((month === sm && day >= sd) || (month === em && day <= ed)) {
      zodiac = z.name;
      break;
    }
  }

  const shioList = [
    'Tikus', 'Kerbau', 'Macan', 'Kelinci', 'Naga', 'Ular',
    'Kuda', 'Kambing', 'Monyet', 'Ayam', 'Anjing', 'Babi',
  ];
  const shio = shioList[((year - 1900) % 12 + 12) % 12];

  const today = new Date();
  let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) {
    age--;
  }

  return {zodiac, shio, age: Math.max(0, age)};
}

export function computeWeton(birthDateStr: string): {
  dayName: string;
  pasaran: string;
  label: string;
  neptu: number;
} {
  if (!birthDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) {
    return {dayName: '-', pasaran: '-', label: '-', neptu: 0};
  }
  const [y, m, d] = birthDateStr.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d);
  if (Number.isNaN(utcMs)) return {dayName: '-', pasaran: '-', label: '-', neptu: 0};
  const check = new Date(utcMs);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) {
    return {dayName: '-', pasaran: '-', label: '-', neptu: 0};
  }
  const epochDay = Math.floor(utcMs / 86400000);
  // 1970-01-01 (epochDay = 0) was Kamis Wage
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dayNeptu = [5, 4, 3, 7, 8, 6, 9];
  const pasarans = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];
  const pasaranNeptu = [5, 9, 7, 4, 8];

  const dayIdx = ((4 + epochDay) % 7 + 7) % 7;
  const pasaranIdx = ((3 + epochDay) % 5 + 5) % 5;
  const dayName = days[dayIdx];
  const pasaran = pasarans[pasaranIdx];
  const neptu = dayNeptu[dayIdx] + pasaranNeptu[pasaranIdx];
  return {
    dayName,
    pasaran,
    label: `${dayName} ${pasaran}`,
    neptu,
  };
}

export function computeLifePath(birthDateStr: string): number | null {
  if (!birthDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) return null;
  const digits = birthDateStr.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  let sum = digits.split('').reduce((acc, ch) => acc + Number(ch), 0);
  if (sum <= 0) return null;
  while (sum > 9 && sum !== 11 && sum !== 22 && sum !== 33) {
    sum = String(sum)
      .split('')
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return sum;
}

export interface FinanceSummary {
  monthlyIncome: number;
  monthlyExpense: number;
  monthlyNet: number;
  savingsRatePct: number;
  allTimeBalance: number;
  walletBalances: Record<string, number>;
  expenseByCategory: Array<{category: string; total: number}>;
  incomeByCategory: Array<{category: string; total: number}>;
}

export function computeFinanceSummary(
  transactions: FinanceTransaction[],
  monthKey?: string
): FinanceSummary {
  const active = transactions.filter((t) => !t.deletedAt);
  let allTimeBalance = 0;
  const walletBalances: Record<string, number> = {};

  for (const tx of active) {
    const signed = tx.type === 'income' ? tx.amount : -tx.amount;
    allTimeBalance += signed;
    const w = tx.wallet || 'Tunai';
    walletBalances[w] = (walletBalances[w] || 0) + signed;
  }

  const scoped = monthKey ? active.filter((t) => t.date.startsWith(monthKey)) : active;
  let monthlyIncome = 0;
  let monthlyExpense = 0;
  const expMap: Record<string, number> = {};
  const incMap: Record<string, number> = {};

  for (const tx of scoped) {
    if (tx.type === 'income') {
      monthlyIncome += tx.amount;
      incMap[tx.category] = (incMap[tx.category] || 0) + tx.amount;
    } else {
      monthlyExpense += tx.amount;
      expMap[tx.category] = (expMap[tx.category] || 0) + tx.amount;
    }
  }

  const monthlyNet = monthlyIncome - monthlyExpense;
  const savingsRatePct =
    monthlyIncome > 0 ? Math.max(-100, Math.min(100, Math.round((monthlyNet / monthlyIncome) * 100))) : 0;

  return {
    monthlyIncome,
    monthlyExpense,
    monthlyNet,
    savingsRatePct,
    allTimeBalance,
    walletBalances,
    expenseByCategory: Object.entries(expMap)
      .sort((a, b) => b[1] - a[1])
      .map(([category, total]) => ({category, total})),
    incomeByCategory: Object.entries(incMap)
      .sort((a, b) => b[1] - a[1])
      .map(([category, total]) => ({category, total})),
  };
}

export function generateSavingsBoxes(targetAmount: number, durationDays: number): SavingsBox[] {
  const count = Math.max(5, Math.min(365, Math.round(durationDays)));
  const cleanTarget = Math.max(10000, Math.round(targetAmount / 1000) * 1000);
  const avg = cleanTarget / count;

  const step = avg >= 100000 ? 10000 : 5000;
  const boxes: SavingsBox[] = [];
  let running = 0;

  for (let i = 0; i < count; i++) {
    if (i === count - 1) {
      const rem = Math.max(step, cleanTarget - running);
      boxes.push({id: `box-${i + 1}`, amount: rem, checked: false});
      running += rem;
    } else {
      const remainingBoxes = count - i;
      const neededAvg = (cleanTarget - running) / remainingBoxes;
      const factor = 0.75 + ((i * 7) % 5) * 0.125;
      let val = Math.max(step, Math.round((neededAvg * factor) / step) * step);
      const maxAllowed = cleanTarget - running - (remainingBoxes - 1) * step;
      if (val > maxAllowed) val = Math.max(step, Math.floor(maxAllowed / step) * step);
      boxes.push({id: `box-${i + 1}`, amount: val, checked: false});
      running += val;
    }
  }
  return boxes;
}

export function calculateSavingsStats(goal: SavingsGoal): {
  collected: number;
  remaining: number;
  percent: number;
  checkedCount: number;
  totalBoxes: number;
  estimatedDateStr: string | null;
} {
  const totalBoxes = goal.boxes.length;
  const checked = goal.boxes.filter((b) => b.checked);
  const collected = checked.reduce((s, b) => s + b.amount, 0);
  const remaining = Math.max(0, goal.targetAmount - collected);
  const percent = goal.targetAmount > 0 ? Math.min(100, Math.round((collected / goal.targetAmount) * 100)) : 0;

  let estimatedDateStr: string | null = null;
  if (remaining === 0) {
    estimatedDateStr = 'Target Tercapai';
  } else if (checked.length > 0) {
    const avgPerBox = collected / checked.length;
    const daysSinceStart = Math.max(1, Math.ceil((Date.now() - goal.createdAtMs) / 86400000));
    const pacePerDay = Math.max(avgPerBox * 0.5, collected / daysSinceStart);
    const estDaysLeft = Math.ceil(remaining / pacePerDay);
    const estDate = new Date(Date.now() + estDaysLeft * 86400000);
    estimatedDateStr = estDate.toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'});
  }

  return {collected, remaining, percent, checkedCount: checked.length, totalBoxes, estimatedDateStr};
}

export interface FlameStatus {
  tierName: string;
  tierColor: string;
  visualState: 'active' | 'danger' | 'broken';
  label: string;
}

export function computeFlameStatus(
  streakCount: number,
  lastActiveDate: string,
  now: Date = new Date()
): FlameStatus {
  const todayStr = toDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toDateKey(yesterday);

  let tierName = 'Tiny Spark';
  let tierColor = '#2563EB';
  if (streakCount >= 150) {
    tierName = 'Phoenix Crown Flame';
    tierColor = '#F59E0B';
  } else if (streakCount >= 100) {
    tierName = 'Cosmic Magenta Flame';
    tierColor = '#D946EF';
  } else if (streakCount >= 30) {
    tierName = 'Blue Plasma Flame';
    tierColor = '#3B82F6';
  } else if (streakCount >= 7) {
    tierName = 'Blazing Torch';
    tierColor = '#0EA5E9';
  } else if (streakCount >= 3) {
    tierName = 'Cozy Campfire';
    tierColor = '#38BDF8';
  }

  if (lastActiveDate === todayStr) {
    return {tierName, tierColor, visualState: 'active', label: 'Api Menyala Terang'};
  }
  if (lastActiveDate === yesterdayStr || streakCount === 0) {
    if (now.getHours() >= 19 && streakCount > 0) {
      return {tierName, tierColor: '#EAB308', visualState: 'danger', label: 'Hampir Padam (Isi sebelum 00.00)'};
    }
    return {tierName, tierColor, visualState: 'active', label: 'Siap Dinyalakan Hari Ini'};
  }
  return {tierName: 'Abu Streak', tierColor: '#94A3B8', visualState: 'broken', label: 'Padam (Bisa di-revive Phoenix Feather)'};
}

export interface MilestoneReward {
  day: number;
  coins: number;
  bonusLabel: string;
  grantShield?: number;
  grantFeather?: number;
}

const MILESTONE_TABLE: Record<number, MilestoneReward> = {
  3: {day: 3, coins: 15, bonusLabel: 'Badge Pemula Konsisten'},
  7: {day: 7, coins: 30, bonusLabel: '1x Streak Shield Gratis + Washi Tape Pastel', grantShield: 1},
  10: {day: 10, coins: 50, bonusLabel: 'Unlock Font Tulisan Tangan Eksklusif'},
  21: {day: 21, coins: 75, bonusLabel: 'Tema Kertas Binder Baru (Vintage Kraft)'},
  30: {day: 30, coins: 150, bonusLabel: 'Evolusi Blue Plasma Flame + 1x Phoenix Feather', grantFeather: 1},
  50: {day: 50, coins: 250, bonusLabel: 'Unlock Custom App Icon'},
  100: {day: 100, coins: 500, bonusLabel: 'Evolusi Cosmic Flame + Bonus 7 Hari VIP + Sertifikat Digital'},
  150: {day: 150, coins: 750, bonusLabel: 'Evolusi Phoenix Crown + Soundpack ASMR Eksklusif'},
};

export function getMilestoneReward(streakDay: number): MilestoneReward {
  if (MILESTONE_TABLE[streakDay]) return MILESTONE_TABLE[streakDay];
  if (streakDay >= 200 && (streakDay % 50 === 0 || streakDay === 365)) {
    return {day: streakDay, coins: 1000, bonusLabel: 'Hall of Fame Elite Milestone'};
  }
  return {day: streakDay, coins: 5, bonusLabel: 'Aktif Harian'};
}

export function computeWeeklyXPDelta(streakCount: number, completedAllSpiritualAndStudy: boolean): number {
  const base = 20;
  const streakMultiplierBonus = Math.min(30, streakCount * 2);
  const fullDayBonus = completedAllSpiritualAndStudy ? 15 : 0;
  return base + streakMultiplierBonus + fullDayBonus;
}

export function computePearsonCorrelation(pairs: Array<[number, number]>): number | null {
  if (pairs.length < 3) return null;
  const n = pairs.length;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  let sumY2 = 0;
  for (const [x, y] of pairs) {
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;
  }
  const num = n * sumXY - sumX * sumY;
  const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  if (den === 0) return 0;
  return Math.round((num / den) * 100) / 100;
}

export interface AnalyticsSummary {
  avgMood: number;
  avgSleep: number;
  avgSteps: number;
  habitRate: number;
  totalSavedRp: number;
  moodSleepCorr: number | null;
  stepsMoodCorr: number | null;
  highSleepMoodAvg: number | null;
  lowSleepMoodAvg: number | null;
  insights: string[];
  topTags: Array<{tag: string; count: number}>;
}

export function computeAnalyticsSummary(
  logs: TrackerLog[],
  habits: HabitCalendar[],
  savingsGoals: SavingsGoal[],
  journalPages: JournalPage[],
  rangeDays: number | 'all'
): AnalyticsSummary {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const filtered =
    rangeDays === 'all' ? sorted : sorted.slice(Math.max(0, sorted.length - rangeDays));

  const moods = filtered.map((l) => l.mood).filter((m): m is number => typeof m === 'number' && m > 0);
  const sleeps = filtered.map((l) => l.sleepHours).filter((s): s is number => typeof s === 'number' && s > 0);
  const steps = filtered.map((l) => l.steps).filter((s): s is number => typeof s === 'number' && s > 0);

  const avgMood = moods.length ? Math.round((moods.reduce((a, b) => a + b, 0) / moods.length) * 10) / 10 : 0;
  const avgSleep = sleeps.length ? Math.round((sleeps.reduce((a, b) => a + b, 0) / sleeps.length) * 10) / 10 : 0;
  const avgSteps = steps.length ? Math.round(steps.reduce((a, b) => a + b, 0) / steps.length) : 0;

  const activeHabits = habits.filter((h) => !h.deletedAt);
  let habitCompletions = 0;
  let habitTargets = 0;
  const dateSet = new Set(filtered.map((f) => f.date));
  for (const h of activeHabits) {
    const matched = rangeDays === 'all'
      ? h.completedDates.length
      : h.completedDates.filter((d) => dateSet.has(d)).length;
    habitCompletions += matched;
    habitTargets += rangeDays === 'all' ? Math.max(h.targetDaysPerMonth, 1) : Math.min(rangeDays, h.targetDaysPerMonth);
  }
  const habitRate = habitTargets > 0 ? Math.min(100, Math.round((habitCompletions / habitTargets) * 100)) : 0;

  const totalSavedRp = savingsGoals
    .filter((g) => !g.deletedAt)
    .reduce((acc, g) => acc + g.boxes.filter((b) => b.checked).reduce((s, b) => s + b.amount, 0), 0);

  const moodSleepPairs: Array<[number, number]> = [];
  const stepsMoodPairs: Array<[number, number]> = [];
  const highSleepMoods: number[] = [];
  const lowSleepMoods: number[] = [];

  for (const l of filtered) {
    if (l.mood && l.sleepHours) {
      moodSleepPairs.push([l.sleepHours, l.mood]);
      if (l.sleepHours >= 7.5) highSleepMoods.push(l.mood);
      else if (l.sleepHours < 6.5) lowSleepMoods.push(l.mood);
    }
    if (l.mood && l.steps) {
      stepsMoodPairs.push([l.steps, l.mood]);
    }
  }

  const moodSleepCorr = computePearsonCorrelation(moodSleepPairs);
  const stepsMoodCorr = computePearsonCorrelation(stepsMoodPairs);

  const highSleepMoodAvg = highSleepMoods.length
    ? Math.round((highSleepMoods.reduce((a, b) => a + b, 0) / highSleepMoods.length) * 10) / 10
    : null;
  const lowSleepMoodAvg = lowSleepMoods.length
    ? Math.round((lowSleepMoods.reduce((a, b) => a + b, 0) / lowSleepMoods.length) * 10) / 10
    : null;

  const insights: string[] = [];
  if (highSleepMoodAvg !== null && lowSleepMoodAvg !== null) {
    const diff = Math.round((highSleepMoodAvg - lowSleepMoodAvg) * 10) / 10;
    if (diff > 0) {
      insights.push(`Saat tidur >= 7.5 jam, rata-rata Mood kamu naik +${diff} poin (${highSleepMoodAvg} vs ${lowSleepMoodAvg}).`);
    }
  }
  if (moodSleepCorr !== null && moodSleepCorr >= 0.35) {
    insights.push(`Korelasi positif terdeteksi antara durasi tidur & kestabilan mood (r = ${moodSleepCorr}).`);
  }
  if (stepsMoodCorr !== null && stepsMoodCorr >= 0.3) {
    insights.push(`Aktivitas jalan kaki berkorelasi positif dengan suasana hati lebih cerah (r = ${stepsMoodCorr}).`);
  }
  if (activeHabits.length > 0 && habitRate >= 75) {
    insights.push(`Konsistensi kebiasaanmu sangat kuat di angka ${habitRate}% dalam rentang waktu terpilih.`);
  } else if (activeHabits.length > 0) {
    insights.push(`Tingkat konsistensi habit saat ini ${habitRate}% — fokus pada 1-2 habit inti di hari energi rendah.`);
  }

  const tagCounts: Record<string, number> = {};
  for (const p of journalPages.filter((j) => !j.deletedAt)) {
    for (const tag of p.hashtags) {
      const clean = tag.toLowerCase();
      tagCounts[clean] = (tagCounts[clean] || 0) + 1;
    }
  }
  const topTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag, count]) => ({tag, count}));

  return {
    avgMood,
    avgSleep,
    avgSteps,
    habitRate,
    totalSavedRp,
    moodSleepCorr,
    stepsMoodCorr,
    highSleepMoodAvg,
    lowSleepMoodAvg,
    insights,
    topTags,
  };
}

export interface WellnessRingMetrics {
  overallScore: number;
  moodPct: number;
  sleepPct: number;
  habitPct: number;
  activityPct: number;
}

export function computeWellnessRingMetrics(summary: AnalyticsSummary): WellnessRingMetrics {
  const moodPct = summary.avgMood > 0 ? Math.min(100, Math.round((summary.avgMood / 5) * 100)) : 0;
  const sleepPct = summary.avgSleep > 0 ? Math.min(100, Math.round((summary.avgSleep / 8) * 100)) : 0;
  const habitPct = Math.min(100, Math.max(0, summary.habitRate));
  const activityPct = summary.avgSteps > 0 ? Math.min(100, Math.round((summary.avgSteps / 8000) * 100)) : 0;
  const activeSignals = [moodPct, sleepPct, habitPct, activityPct].filter((v) => v > 0);
  const overallScore =
    activeSignals.length > 0
      ? Math.round(activeSignals.reduce((a, b) => a + b, 0) / activeSignals.length)
      : 0;
  return {overallScore, moodPct, sleepPct, habitPct, activityPct};
}

export function getTrialStatus(profile: UserProfile, nowMs: number = Date.now()): {
  isOwner: boolean;
  isPremium: boolean;
  isExpired: boolean;
  remainingLabel: string;
} {
  if (profile.role === 'owner' || profile.email.toLowerCase() === OWNER_EMAIL.toLowerCase()) {
    return {isOwner: true, isPremium: true, isExpired: false, remainingLabel: 'Owner Access'};
  }
  if (profile.isPremium) {
    return {isOwner: false, isPremium: true, isExpired: false, remainingLabel: 'Premium Aktif'};
  }
  const elapsed = Math.max(0, nowMs - profile.createdAtMs);
  const remaining = TRIAL_DURATION_MS - elapsed;
  if (remaining <= 0) {
    return {isOwner: false, isPremium: false, isExpired: true, remainingLabel: 'Masa Trial Berakhir'};
  }
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  return {
    isOwner: false,
    isPremium: false,
    isExpired: false,
    remainingLabel: `Trial: ${days} Hari ${hours} Jam tersisa`,
  };
}

export function createEmptyWorkspaceData(nowMs: number = Date.now()): WorkspaceState {
  return {
    profile: {
      uid: 'guest-local',
      email: '',
      role: 'user',
      isPremium: false,
      firstTopupUsed: false,
      createdAtMs: nowMs,
      nickname: 'Tamu Bindexel',
      fullName: '',
      birthDate: '',
      mbtiType: 'INFP',
      loveLanguage: [],
      hateLanguage: [],
      temperament: '',
      intelligenceType: '',
      chronotype: '',
      stressResponse: '',
      enneagramType: '',
      journalReminderEnabled: false,
      journalReminderTime: '20:30',
      coreValues: [],
      energyLevel: 75,
      energyNote: '',
      religionMode: 'islam',
      streakCount: 0,
      longestStreak: 0,
      sparkCoins: 0,
      weeklyXP: 0,
      leagueTier: 'bronze',
      streakShields: 0,
      phoenixFeathers: 0,
      lastActiveDate: '',
      lastRewardDate: '',
      hideFromLeague: false,
      twinFlameCode: 'BX-NEW',
      partnerCode: '',
      themePreset: 'ocean_blue',
      customHex: '#2563EB',
      darkMode: false,
      trackerPalette: 'default',
      secretPinHash: '',
      unlockedStickers: ['classic'],
      unlockedPapers: ['dotted', 'grid', 'lined', 'plain'],
      customAppIcon: 'classic_blue',
      wagerActive: null,
    },
    logs: {},
    habits: [],
    savingsGoals: [],
    journalPages: [],
    dreams: [],
    studyGoals: [],
    customRituals: [],
    tilawahEntries: [],
    calendarEvents: [],
    alarms: [],
    financeTransactions: [],
    financeBudgets: [],
    inbox: [],
    leagueEntries: [],
    systemConfig: {
      qrisImageUrl: '',
      whatsappAdmin: '6281234567890',
      premiumPriceRp: 49000,
      globalAnnouncement: '',
      maintenanceMode: false,
    },
  };
}
