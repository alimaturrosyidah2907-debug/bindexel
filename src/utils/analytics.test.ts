import test from 'node:test';
import assert from 'node:assert/strict';
import type {AlarmItem, CalendarEvent} from '../types/pixelbind';
import {
  calculateSavingsStats,
  calculateSleepHours,
  computeAnalyticsSummary,
  computeFinanceSummary,
  computeFlameStatus,
  computeLifePath,
  computePearsonCorrelation,
  computeWeeklyXPDelta,
  computeWellnessRingMetrics,
  computeWeton,
  computeZodiacAndShio,
  createEmptyWorkspaceData,
  generateSavingsBoxes,
  getEventsForDate,
  getMilestoneReward,
  getTrialStatus,
  isSingleAdminEmail,
  OWNER_EMAIL,
  shouldTriggerAlarm,
  shouldTriggerCalendarReminder,
  shouldTriggerJournalReminder,
  TRIAL_DURATION_MS,
} from './analytics';

test('createEmptyWorkspaceData initializes blank user-owned workspace in Bindexel blue tone', () => {
  const empty = createEmptyWorkspaceData(1700000000000);
  assert.equal(Object.keys(empty.logs).length, 0);
  assert.equal(empty.habits.length, 0);
  assert.equal(empty.savingsGoals.length, 0);
  assert.equal(empty.journalPages.length, 0);
  assert.equal(empty.dreams.length, 0);
  assert.equal(empty.studyGoals.length, 0);
  assert.equal(empty.customRituals.length, 0);
  assert.equal(empty.calendarEvents.length, 0);
  assert.equal(empty.alarms.length, 0);
  assert.equal(empty.inbox.length, 0);
  assert.equal(empty.leagueEntries.length, 0);
  assert.equal(empty.profile.streakCount, 0);
  assert.equal(empty.profile.sparkCoins, 0);
  assert.equal(empty.profile.weeklyXP, 0);
  assert.equal(empty.profile.themePreset, 'ocean_blue');
  assert.equal(empty.profile.customHex, '#2563EB');
  assert.equal(empty.profile.customAppIcon, 'classic_blue');
});

test('getEventsForDate filters by date and sorts chronologically by time', () => {
  const events: CalendarEvent[] = [
    {
      id: 'e1',
      title: 'Belajar Sore',
      date: '2026-11-27',
      time: '16:00',
      category: 'study',
      completed: false,
      createdAtMs: 1,
    },
    {
      id: 'e2',
      title: 'Olahraga Pagi',
      date: '2026-11-27',
      time: '06:30',
      category: 'habit',
      completed: false,
      createdAtMs: 2,
    },
    {
      id: 'e3',
      title: 'Besok',
      date: '2026-11-28',
      time: '09:00',
      category: 'reminder',
      completed: false,
      createdAtMs: 3,
    },
  ];
  const res = getEventsForDate(events, '2026-11-27');
  assert.equal(res.length, 2);
  assert.equal(res[0].id, 'e2');
  assert.equal(res[1].id, 'e1');
});

test('shouldTriggerAlarm respects time, day-of-week, enabled flag, and deduplicates same minute', () => {
  const fridayMorning = new Date('2026-11-27T06:30:00'); // Friday = day 5
  const alarm: AlarmItem = {
    id: 'alm-1',
    label: 'Habit Pagi',
    time: '06:30',
    daysOfWeek: [5],
    enabled: true,
    soundType: 'chime',
    linkedModule: 'trackers',
    createdAtMs: 1,
  };
  assert.equal(shouldTriggerAlarm(alarm, fridayMorning), true);
  assert.equal(shouldTriggerAlarm({...alarm, enabled: false}, fridayMorning), false);
  assert.equal(shouldTriggerAlarm({...alarm, daysOfWeek: [1, 2]}, fridayMorning), false);
  assert.equal(shouldTriggerAlarm({...alarm, lastTriggeredKey: '2026-11-27 06:30'}, fridayMorning), false);
  assert.equal(shouldTriggerAlarm({...alarm, date: '2026-11-28'}, fridayMorning), false);
});

test('calculateSleepHours handles overnight cross-midnight durations', () => {
  assert.equal(calculateSleepHours('22:00', '06:00'), 8);
  assert.equal(calculateSleepHours('23:30', '06:30'), 7);
  assert.equal(calculateSleepHours('01:00', '07:30'), 6.5);
  assert.equal(calculateSleepHours('', '07:00'), 0);
});

test('generateSavingsBoxes sums accurately to targetAmount and produces realistic boxes', () => {
  const boxes = generateSavingsBoxes(3000000, 90);
  assert.equal(boxes.length, 90);
  const sum = boxes.reduce((acc, b) => acc + b.amount, 0);
  assert.equal(sum, 3000000);
  assert.ok(boxes.every((b) => b.amount >= 5000));
});

test('calculateSavingsStats tracks progress percentage and estimated completion', () => {
  const boxes = generateSavingsBoxes(100000, 10).map((b, i) => ({
    ...b,
    checked: i < 5,
  }));
  const stats = calculateSavingsStats({
    id: 'g1',
    goalName: 'Test',
    targetAmount: 100000,
    mode: 'auto',
    durationDays: 10,
    boxes,
    createdAtMs: Date.now() - 5 * 86400000,
  });
  assert.equal(stats.checkedCount, 5);
  assert.ok(stats.percent > 0 && stats.percent < 100);
  assert.ok(stats.estimatedDateStr !== null);
});

test('computeZodiacAndShio calculates Zodiac and Shio accurately', () => {
  const res = computeZodiacAndShio('1999-07-29');
  assert.equal(res.zodiac, 'Leo');
  assert.equal(res.shio, 'Kelinci');
  assert.ok(res.age !== null && res.age >= 20);
});

test('computeFlameStatus reflects active, danger after 19:00 when streak > 0, and broken states', () => {
  const today = new Date('2026-11-27T20:30:00');
  const active = computeFlameStatus(12, '2026-11-27', today);
  assert.equal(active.visualState, 'active');
  assert.equal(active.tierName, 'Blazing Torch');

  const danger = computeFlameStatus(35, '2026-11-26', today);
  assert.equal(danger.visualState, 'danger');
  assert.equal(danger.tierName, 'Blue Plasma Flame');

  const broken = computeFlameStatus(10, '2026-11-20', today);
  assert.equal(broken.visualState, 'broken');
});

test('getMilestoneReward enforces calibrated anti-inflation Spark Coins', () => {
  assert.equal(getMilestoneReward(1).coins, 5);
  assert.equal(getMilestoneReward(3).coins, 15);
  assert.equal(getMilestoneReward(7).grantShield, 1);
  assert.equal(getMilestoneReward(30).coins, 150);
  assert.equal(getMilestoneReward(365).coins, 1000);
});

test('computeWeeklyXPDelta caps streak multiplier at +30 XP', () => {
  assert.equal(computeWeeklyXPDelta(5, false), 30);
  assert.equal(computeWeeklyXPDelta(50, true), 65);
});

test('computePearsonCorrelation returns positive correlation for aligned pairs', () => {
  const corr = computePearsonCorrelation([
    [5, 2],
    [6, 3],
    [7, 4],
    [8, 5],
  ]);
  assert.equal(corr, 1);
});

test('computeAnalyticsSummary handles both empty slate and user-populated logs', () => {
  const empty = createEmptyWorkspaceData();
  const emptySummary = computeAnalyticsSummary([], [], [], [], 30);
  assert.equal(emptySummary.avgMood, 0);
  assert.equal(emptySummary.avgSleep, 0);
  assert.equal(emptySummary.totalSavedRp, 0);
  assert.equal(emptySummary.insights.length, 0);

  const summary = computeAnalyticsSummary(
    [
      {date: '2026-11-24', mood: 2, sleepHours: 5.5, steps: 3000},
      {date: '2026-11-25', mood: 3, sleepHours: 6.2, steps: 5000},
      {date: '2026-11-26', mood: 4, sleepHours: 7.8, steps: 8500},
      {date: '2026-11-27', mood: 5, sleepHours: 8.2, steps: 11000},
    ],
    [
      {id: 'h1', habitName: 'Air 2L', iconEmoji: 'droplets', targetDaysPerMonth: 4, completedDates: ['2026-11-25', '2026-11-26', '2026-11-27'], createdAtMs: 1},
    ],
    [
      {id: 's1', goalName: 'Target', targetAmount: 100000, mode: 'manual', boxes: [{id: 'b1', amount: 50000, checked: true}], createdAtMs: 1},
    ],
    [
      {
        ...empty.journalPages[0],
        id: 'p1',
        title: 'Test',
        template: 'curhat',
        paperTexture: 'dotted',
        fontFamily: 'Caveat',
        date: '2026-11-27',
        contentText: 'Syukur',
        hashtags: ['#syukur'],
        konvaJson: '',
        isSecretLocked: false,
        createdAtMs: 1,
        updatedAtMs: 1,
      },
    ],
    30
  );
  assert.equal(summary.avgMood, 3.5);
  assert.equal(summary.totalSavedRp, 50000);
  assert.ok(summary.insights.length >= 1);
  assert.equal(summary.topTags[0].tag, '#syukur');
});

test('getTrialStatus honors owner bypass, 7-day trial, and expiry', () => {
  const base = createEmptyWorkspaceData(1700000000000).profile;
  const now = base.createdAtMs + 2 * 86400000;
  assert.equal(getTrialStatus(base, now).isExpired, false);

  const expired = getTrialStatus(base, base.createdAtMs + TRIAL_DURATION_MS + 1000);
  assert.equal(expired.isExpired, true);

  const owner = getTrialStatus({...base, email: OWNER_EMAIL, role: 'owner'}, base.createdAtMs + TRIAL_DURATION_MS * 10);
  assert.equal(owner.isOwner, true);
  assert.equal(owner.isExpired, false);
});

test('isSingleAdminEmail enforces exclusive single-admin access', () => {
  assert.equal(isSingleAdminEmail(OWNER_EMAIL), true);
  assert.equal(isSingleAdminEmail(`  ${OWNER_EMAIL.toUpperCase()}  `), true);
  assert.equal(isSingleAdminEmail('user.biasa@gmail.com'), false);
  assert.equal(isSingleAdminEmail(''), false);
  assert.equal(isSingleAdminEmail(null), false);
});

test('computeWellnessRingMetrics computes calibrated ring percentages', () => {
  const summary = computeAnalyticsSummary(
    [
      {date: '2026-11-26', mood: 4, sleepHours: 8, steps: 8000},
      {date: '2026-11-27', mood: 5, sleepHours: 8, steps: 8000},
    ],
    [{id: 'h1', habitName: 'Baca', iconEmoji: 'book', targetDaysPerMonth: 2, completedDates: ['2026-11-26', '2026-11-27'], createdAtMs: 1}],
    [],
    [],
    30
  );
  const rings = computeWellnessRingMetrics(summary);
  assert.equal(rings.sleepPct, 100);
  assert.equal(rings.activityPct, 100);
  assert.equal(rings.habitPct, 100);
  assert.equal(rings.moodPct, 90);
  assert.equal(rings.overallScore, 98);
});

test('computeWeton calculates Javanese weton and neptu accurately', () => {
  const independence = computeWeton('1945-08-17');
  assert.equal(independence.dayName, 'Jumat');
  assert.equal(independence.pasaran, 'Legi');
  assert.equal(independence.label, 'Jumat Legi');
  assert.equal(independence.neptu, 11);

  const epoch = computeWeton('1970-01-01');
  assert.equal(epoch.label, 'Kamis Wage');
  assert.equal(epoch.neptu, 12);
});

test('computeLifePath computes single-digit and master numbers accurately', () => {
  assert.equal(computeLifePath('1999-07-29'), 1); // 1+9+9+9+0+7+2+9=46 -> 10 -> 1
  assert.equal(computeLifePath('1992-07-11'), 3); // 1+9+9+2+0+7+1+1=30 -> 3
  assert.equal(computeLifePath('1984-05-06'), 33); // 1+9+8+4+0+5+0+6=33 (master number)
  assert.equal(computeLifePath(''), null);
});

test('computeFinanceSummary computes monthly totals, wallet balances, and ignores soft-deleted rows', () => {
  const summary = computeFinanceSummary(
    [
      {id: 'f1', type: 'income', amount: 5000000, category: 'Gaji & Honor', wallet: 'Rekening Bank', title: 'Gaji', date: '2026-11-01', createdAtMs: 1},
      {id: 'f2', type: 'expense', amount: 1500000, category: 'Makan & Minum', wallet: 'E-Wallet', title: 'Makan', date: '2026-11-10', createdAtMs: 2},
      {id: 'f3', type: 'expense', amount: 500000, category: 'Transportasi', wallet: 'Tunai', title: 'Bensin', date: '2026-10-20', createdAtMs: 3},
      {id: 'f4', type: 'expense', amount: 900000, category: 'Belanja Harian', wallet: 'Tunai', title: 'Hapus', date: '2026-11-15', deletedAt: '2026-11-16', createdAtMs: 4},
    ],
    '2026-11'
  );
  assert.equal(summary.monthlyIncome, 5000000);
  assert.equal(summary.monthlyExpense, 1500000);
  assert.equal(summary.monthlyNet, 3500000);
  assert.equal(summary.savingsRatePct, 70);
  assert.equal(summary.allTimeBalance, 3000000);
  assert.equal(summary.walletBalances['Rekening Bank'], 5000000);
  assert.equal(summary.walletBalances['E-Wallet'], -1500000);
  assert.equal(summary.walletBalances['Tunai'], -500000);
});

test('shouldTriggerCalendarReminder and shouldTriggerJournalReminder fire once per matching minute', () => {
  const ev: CalendarEvent = {
    id: 'ev-1',
    title: 'Meeting Proyek',
    date: '2026-11-27',
    time: '09:30',
    category: 'reminder',
    completed: false,
    reminderMinutesBefore: 15,
    createdAtMs: 1,
  };
  const nowAt915 = new Date('2026-11-27T09:15:00');
  const seen = new Set<string>();
  assert.equal(shouldTriggerCalendarReminder(ev, nowAt915, seen), true);
  seen.add('ev-1@2026-11-27 09:15');
  assert.equal(shouldTriggerCalendarReminder(ev, nowAt915, seen), false);
  assert.equal(shouldTriggerCalendarReminder({...ev, completed: true}, nowAt915), false);

  const nowAt2030 = new Date('2026-11-27T20:30:00');
  assert.equal(shouldTriggerJournalReminder(true, '20:30', nowAt2030, ''), true);
  assert.equal(shouldTriggerJournalReminder(true, '20:30', nowAt2030, '2026-11-27 20:30'), false);
  assert.equal(shouldTriggerJournalReminder(false, '20:30', nowAt2030, ''), false);
});
