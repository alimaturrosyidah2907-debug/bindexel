import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLazyMode,
  autoRescheduleOverdue,
  buildStudyPlanSchedule,
  generateStudyPlanIcs,
  parseQuickPasteTopics,
  suggestNextDurationFromCheckIn,
} from './studyPlannerEngine';
import {getDailyQuote} from '../data/dailyQuotes';
import {estimateStepsFromAccelMagnitude, haversineDistanceMeters} from './stepBridge';

test('parseQuickPasteTopics strips bullet numbers and ignores blanks', () => {
  const raw = '1. Bab 1 Grammar\n- Bab 2 Reading\n\n* Latihan Soal 1\n';
  const topics = parseQuickPasteTopics(raw);
  assert.equal(topics.length, 3);
  assert.equal(topics[0].title, 'Bab 1 Grammar');
  assert.equal(topics[1].title, 'Bab 2 Reading');
  assert.equal(topics[2].title, 'Latihan Soal 1');
  assert.equal(topics[0].difficulty, 'sedang');
});

test('buildStudyPlanSchedule adds buffer, Review Kilat, and computes burnout load', () => {
  const heavyTopics = Array.from({length: 10}, (_, i) => ({
    id: `t_${i}`,
    title: `Materi Sulit ${i + 1}`,
    difficulty: i % 3 === 0 ? ('mudah' as const) : i % 3 === 1 ? ('sulit' as const) : ('sedang' as const),
    length: 'panjang' as const,
    estimatedMinutes: 60,
  }));
  const analysis = buildStudyPlanSchedule({
    title: 'Sprint Ujian',
    startDate: '2026-05-01',
    endDate: '2026-05-02',
    restDays: [],
    preferredTime: 'malam',
    maxSessionMinutes: 25,
    breakMinutes: 5,
    includeBufferDays: true,
    topics: heavyTopics,
  });
  assert.equal(analysis.loadLevel, 'Rawan Burnout');
  assert.ok(analysis.totalBufferedMinutes > analysis.totalRawMinutes);
  assert.ok(analysis.suggestedExtraDays > 0);
  assert.ok(analysis.sessions.some((s) => s.slotLabel === 'Review Kilat'));
});

test('applyLazyMode keeps only 1 shortest pending task capped at 10 minutes today', () => {
  const sessions = [
    {id: 'a', date: '2026-05-10', slotLabel: 'Inti' as const, title: 'Berat', durationMinutes: 35, breakMinutes: 5, completed: false},
    {id: 'b', date: '2026-05-10', slotLabel: 'Pemanasan' as const, title: 'Ringan', durationMinutes: 20, breakMinutes: 5, completed: false},
  ];
  const updated = applyLazyMode(sessions, '2026-05-10');
  const todayPending = updated.filter((s) => s.date === '2026-05-10');
  const tomorrowPending = updated.filter((s) => s.date === '2026-05-11');
  assert.equal(todayPending.length, 1);
  assert.equal(todayPending[0].id, 'b');
  assert.equal(todayPending[0].durationMinutes, 10);
  assert.equal(tomorrowPending.length, 1);
  assert.equal(tomorrowPending[0].id, 'a');
});

test('autoRescheduleOverdue shifts unfinished past sessions to today or later', () => {
  const sessions = [
    {id: 'p1', date: '2026-05-01', slotLabel: 'Inti' as const, title: 'Terlewat 1', durationMinutes: 25, breakMinutes: 5, completed: false},
    {id: 'p2', date: '2026-05-01', slotLabel: 'Inti' as const, title: 'Sudah Selesai', durationMinutes: 25, breakMinutes: 5, completed: true},
  ];
  const updated = autoRescheduleOverdue(sessions, '2026-05-10');
  assert.equal(updated.find((s) => s.id === 'p1')?.date, '2026-05-10');
  assert.equal(updated.find((s) => s.id === 'p2')?.date, '2026-05-01');
});

test('suggestNextDurationFromCheckIn clamps between 15 and 45 minutes', () => {
  assert.equal(suggestNextDurationFromCheckIn(15, 'kepanjangan'), 15);
  assert.equal(suggestNextDurationFromCheckIn(25, 'kepanjangan'), 20);
  assert.equal(suggestNextDurationFromCheckIn(45, 'kurang_lama'), 45);
  assert.equal(suggestNextDurationFromCheckIn(25, 'pas'), 25);
});

test('generateStudyPlanIcs emits valid RFC-5545 calendar with VALARM', () => {
  const ics = generateStudyPlanIcs({
    id: 'plan_1',
    title: 'Belajar Uji',
    startDate: '2026-05-10',
    endDate: '2026-05-12',
    restDays: [],
    preferredTime: 'malam',
    maxSessionMinutes: 25,
    includeBufferDays: true,
    loadLevel: 'Santai',
    recommendedDays: 2,
    totalMinutes: 30,
    topics: [],
    sessions: [
      {
        id: 's1',
        date: '2026-05-10',
        slotLabel: 'Inti',
        title: 'Algoritma, Graf; Dasar',
        durationMinutes: 25,
        breakMinutes: 5,
        completed: false,
      },
    ],
    createdAtMs: 0,
    updatedAtMs: 0,
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('BEGIN:VEVENT'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('DTSTART:20260510T193000'));
  assert.ok(ics.includes('Algoritma\\, Graf\\; Dasar'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('getDailyQuote rotates deterministically per local date and faith', () => {
  const q1 = getDailyQuote('islam', '2026-05-10', 0);
  const q1Repeat = getDailyQuote('islam', '2026-05-10', 0);
  const qNext = getDailyQuote('islam', '2026-05-10', 1);
  const qKristen = getDailyQuote('kristen', '2026-05-10', 0);
  assert.deepEqual(q1, q1Repeat);
  assert.notEqual(q1.text, qNext.text);
  assert.ok(qKristen.source.length > 0);
});

test('stepBridge Haversine distance and accelerometer peak detection work cleanly', () => {
  const d = haversineDistanceMeters(-6.2, 106.8, -6.201, 106.8);
  assert.ok(d > 100 && d < 120, `Expected ~111m, got ${d}`);

  const peak1 = estimateStepsFromAccelMagnitude(12.1, 9.8, 0, 1000);
  assert.equal(peak1.detected, true);
  const bounce = estimateStepsFromAccelMagnitude(12.2, 9.8, peak1.nextPeakMs, 1100);
  assert.equal(bounce.detected, false);
});
