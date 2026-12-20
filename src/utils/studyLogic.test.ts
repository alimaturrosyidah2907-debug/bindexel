import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateKey,
  buildWeaknessMap,
  clampTimerConfig,
  computeNextSpacedReview,
  computeStudyReward,
  computeSubjectProgress,
  formatCountdown,
  getNextTimerPhase,
  gradeQuizAttempt,
  hasEditConflict,
  isMaterialOverdue,
  isValidReferenceUrl,
  parseImportedQuizJson,
  shuffleQuizQuestions,
  validateExtractedPdfText,
} from './studyLogic';
import type {StudyAttempt, StudyMaterial, StudyQuestion, StudySession, StudySubject} from '../types/study';

test('addDaysToDateKey handles month/year rollover safely in local timezone', () => {
  assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToDateKey('2026-02-28', 1), '2026-03-01');
  assert.equal(addDaysToDateKey('2026-05-10', -1), '2026-05-09');
});

test('isValidReferenceUrl allows only http(s) or empty string', () => {
  assert.equal(isValidReferenceUrl(''), true);
  assert.equal(isValidReferenceUrl('https://developer.mozilla.org/id'), true);
  assert.equal(isValidReferenceUrl('http://example.com/modul'), true);
  assert.equal(isValidReferenceUrl('javascript:alert(1)'), false);
  assert.equal(isValidReferenceUrl('data:text/html,hi'), false);
  assert.equal(isValidReferenceUrl('ftp://files.local/a'), false);
});

test('clampTimerConfig clamps values within spec bounds', () => {
  const clamped = clampTimerConfig({
    focusMinutes: 999,
    shortBreakMinutes: 0,
    longBreakMinutes: 2,
    roundsBeforeLongBreak: 50,
    autoStartNext: true,
  });
  assert.equal(clamped.focusMinutes, 240);
  assert.equal(clamped.shortBreakMinutes, 1);
  assert.equal(clamped.longBreakMinutes, 5);
  assert.equal(clamped.roundsBeforeLongBreak, 12);
  assert.equal(clamped.autoStartNext, true);
});

test('getNextTimerPhase transitions cleanly to long break on final round', () => {
  const cfg = clampTimerConfig({roundsBeforeLongBreak: 4});
  assert.deepEqual(getNextTimerPhase('focus', 2, cfg), {phase: 'short_break', nextRound: 2});
  assert.deepEqual(getNextTimerPhase('short_break', 2, cfg), {phase: 'focus', nextRound: 3});
  assert.deepEqual(getNextTimerPhase('focus', 4, cfg), {phase: 'long_break', nextRound: 4});
  assert.deepEqual(getNextTimerPhase('long_break', 4, cfg), {phase: 'focus', nextRound: 1});
});

test('formatCountdown formats mm:ss and hh:mm:ss', () => {
  assert.equal(formatCountdown(25 * 60_000), '25:00');
  assert.equal(formatCountdown(65_000), '01:05');
  assert.equal(formatCountdown(3661_000), '01:01:01');
});

test('computeStudyReward enforces >=15 min minimum and daily cap', () => {
  assert.equal(computeStudyReward(10, []).eligible, false);
  const first = computeStudyReward(25, []);
  assert.equal(first.eligible, true);
  assert.ok(first.xp > 0 && first.coins > 0);

  const cappedSessions: StudySession[] = [
    {
      id: 's1',
      subjectId: 'sub1',
      subjectNameSnapshot: 'Test',
      date: '2026-05-10',
      startedAtMs: 0,
      endedAtMs: 0,
      durationMinutes: 120,
      mode: 'focus',
      xpAwarded: 150,
      coinsAwarded: 30,
      createdAtMs: 0,
    },
  ];
  assert.equal(computeStudyReward(45, cappedSessions).eligible, false);
});

test('shuffleQuizQuestions and gradeQuizAttempt stay bound to correctOptionId', () => {
  const questions: StudyQuestion[] = [
    {
      id: 'q1',
      prompt: 'Apa ibu kota Indonesia?',
      topic: 'Geografi',
      options: [
        {id: 'opt_a', text: 'Bandung'},
        {id: 'opt_b', text: 'Jakarta'},
        {id: 'opt_c', text: 'Surabaya'},
      ],
      correctOptionId: 'opt_b',
      explanation: 'Jakarta adalah ibu kota.',
      verifyBadge: 'manual',
      citations: [],
      difficulty: 'mudah',
    },
  ];

  // Reverse rng forces options to move positions
  const shuffled = shuffleQuizQuestions(questions, true, true, () => 0.1);
  assert.equal(shuffled[0].correctOptionId, 'opt_b');
  const gradedCorrect = gradeQuizAttempt(shuffled, {q1: 'opt_b'});
  assert.equal(gradedCorrect.correctCount, 1);
  assert.equal(gradedCorrect.scorePercent, 100);

  const gradedWrong = gradeQuizAttempt(shuffled, {q1: 'opt_a'});
  assert.equal(gradedWrong.correctCount, 0);
  assert.equal(gradedWrong.wrongQuestions[0].correctOptionText, 'Jakarta');
});

test('computeSubjectProgress blends mastery percentage and logged weekly minutes', () => {
  const subject: StudySubject = {
    id: 'sub1',
    name: 'Bahasa Inggris',
    category: 'Bahasa',
    color: '#2563eb',
    targetMinutesPerWeek: 120,
    targetPassingScore: 75,
    description: '',
    status: 'active',
    createdAtMs: 0,
    updatedAtMs: 0,
  };
  const materials: StudyMaterial[] = [
    {id: 'm1', subjectId: 'sub1', title: 'Tenses', notes: '', referenceUrl: '', mastery: 'understood', targetDate: '2026-05-10', reviewStage: 0, priority: 1, createdAtMs: 0, updatedAtMs: 0},
    {id: 'm2', subjectId: 'sub1', title: 'Passive', notes: '', referenceUrl: '', mastery: 'confused', targetDate: '2026-05-08', reviewStage: 0, priority: 2, createdAtMs: 0, updatedAtMs: 0},
  ];
  const sessions: StudySession[] = [
    {id: 's1', subjectId: 'sub1', subjectNameSnapshot: 'Bahasa Inggris', date: '2026-05-09', startedAtMs: 0, endedAtMs: 0, durationMinutes: 60, mode: 'focus', xpAwarded: 0, coinsAwarded: 0, createdAtMs: 0},
  ];

  const progress = computeSubjectProgress(subject, materials, sessions, '2026-05-10');
  assert.equal(progress.materialPct, 50);
  assert.equal(progress.timePct, 50);
  assert.equal(progress.overallPct, 50);
  assert.equal(isMaterialOverdue(materials[1], '2026-05-10'), true);
  assert.equal(isMaterialOverdue(materials[0], '2026-05-10'), false);
});

test('computeNextSpacedReview follows H+1, H+3, H+7, H+14 schedule', () => {
  assert.equal(computeNextSpacedReview(0, '2026-05-10').reviewDate, '2026-05-11');
  assert.equal(computeNextSpacedReview(1, '2026-05-10').reviewDate, '2026-05-13');
  assert.equal(computeNextSpacedReview(2, '2026-05-10').reviewDate, '2026-05-17');
  assert.equal(computeNextSpacedReview(3, '2026-05-10').reviewDate, '2026-05-24');
});

test('buildWeaknessMap sorts weakest topics first', () => {
  const attempts: StudyAttempt[] = [
    {
      id: 'a1',
      subjectId: 'sub1',
      quizId: 'qz1',
      quizTitle: 'Tryout 1',
      mode: 'practice',
      date: '2026-05-10',
      scorePercent: 50,
      correctCount: 2,
      totalCount: 4,
      durationSec: 120,
      topicBreakdown: [
        {topic: 'TWK', correct: 2, total: 2, avgSec: 20},
        {topic: 'TIU', correct: 0, total: 2, avgSec: 45},
      ],
      createdAtMs: 0,
    },
  ];
  const map = buildWeaknessMap(attempts, 'sub1');
  assert.equal(map[0].topic, 'TIU');
  assert.equal(map[0].accuracyPct, 0);
  assert.equal(map[1].topic, 'TWK');
  assert.equal(map[1].accuracyPct, 100);
});

test('parseImportedQuizJson validates schema and rejects malformed payloads', () => {
  const bad = parseImportedQuizJson('{broken', 'sub1');
  assert.equal(bad.ok, false);

  const validJson = JSON.stringify({
    title: 'Latihan CPNS Mini',
    difficulty: 'sedang',
    questions: [
      {
        prompt: '2 + 2 = ?',
        topic: 'Aritmatika',
        options: [{id: 'o1', text: '3'}, {id: 'o2', text: '4'}],
        correctOptionId: 'o2',
        explanation: 'Penjumlahan dasar.',
        citations: [{title: 'Ref', url: 'javascript:alert(1)'}],
      },
    ],
  });
  const parsed = parseImportedQuizJson(validJson, 'sub1');
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.quiz.questions[0].correctOptionId, 'o2');
    assert.equal(parsed.quiz.questions[0].citations.length, 0);
  }
});

test('hasEditConflict and validateExtractedPdfText catch stale edits and scanned PDFs', () => {
  assert.equal(hasEditConflict(1000, 2500), true);
  assert.equal(hasEditConflict(1000, 1200), false);
  assert.equal(validateExtractedPdfText('Pendek').ok, false);
  assert.equal(validateExtractedPdfText('A'.repeat(200)).ok, true);
});

test('gradeQuizAttempt skips unkeyed questions from wrongQuestions and tracks unkeyedCount', () => {
  const questions: StudyQuestion[] = [
    {
      id: 'q_unkeyed',
      prompt: 'Nilai utama integritas ASN?',
      topic: 'TWK',
      options: [
        {id: 'opt_1', text: 'Bertanggung jawab'},
        {id: 'opt_2', text: 'Kejujuran'},
      ],
      correctOptionId: '',
      explanation: 'Belum ada kunci terverifikasi.',
      verifyBadge: 'perlu_dicek',
      citations: [],
      difficulty: 'sedang',
    },
  ];
  const graded = gradeQuizAttempt(questions, {q_unkeyed: 'opt_2'});
  assert.equal(graded.totalCount, 0);
  assert.equal(graded.correctCount, 0);
  assert.equal(graded.unkeyedCount, 1);
  assert.equal(graded.scorePercent, 0);
  assert.equal(graded.wrongQuestions.length, 0);
  assert.equal(graded.topicStats.length, 0);
});
