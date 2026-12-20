import type {
  StudyAttempt,
  StudyMaterial,
  StudyQuestion,
  StudyQuiz,
  StudySession,
  StudySubject,
  StudyTimerConfig,
  StudyTimerRuntime,
} from '../types/study';
import {toDateKey} from './analytics';

export const DEFAULT_STUDY_TIMER_CONFIG: StudyTimerConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  roundsBeforeLongBreak: 4,
  autoStartNext: false,
};

export const STUDY_TIMER_PRESETS: Array<{label: string; focus: number; shortBreak: number; longBreak: number}> = [
  {label: '25 / 5', focus: 25, shortBreak: 5, longBreak: 15},
  {label: '50 / 10', focus: 50, shortBreak: 10, longBreak: 20},
  {label: '45 / 15', focus: 45, shortBreak: 15, longBreak: 25},
];

export const SPACED_REVIEW_INTERVALS_DAYS = [1, 3, 7, 14];
export const MIN_REWARD_MINUTES = 15;
export const DAILY_MAX_REWARD_XP = 150;
export const DAILY_MAX_REWARD_COINS = 30;
export const TRASH_RETENTION_DAYS = 30;

export const STUDY_SUBJECT_COLORS = [
  '#2563eb', // Ocean Blue
  '#0d9488', // Teal
  '#7c3aed', // Royal Violet
  '#e11d48', // Rose
  '#d97706', // Amber
  '#059669', // Emerald
  '#4f46e5', // Indigo
  '#0284c7', // Sky
];

/** Add days to a local YYYY-MM-DD key safely without UTC drift */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  base.setDate(base.getDate() + days);
  return toDateKey(base);
}

/** Strict URL validator: accepts empty string or http(s):// only */
export function isValidReferenceUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeReferenceUrl(raw: string): string {
  const trimmed = raw.trim();
  return isValidReferenceUrl(trimmed) ? trimmed : '';
}

/** Clamp timer config values within safe specification limits */
export function clampTimerConfig(input: Partial<StudyTimerConfig>): StudyTimerConfig {
  const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  return {
    focusMinutes: clampInt(input.focusMinutes, 1, 240, DEFAULT_STUDY_TIMER_CONFIG.focusMinutes),
    shortBreakMinutes: clampInt(input.shortBreakMinutes, 1, 60, DEFAULT_STUDY_TIMER_CONFIG.shortBreakMinutes),
    longBreakMinutes: clampInt(input.longBreakMinutes, 5, 60, DEFAULT_STUDY_TIMER_CONFIG.longBreakMinutes),
    roundsBeforeLongBreak: clampInt(input.roundsBeforeLongBreak, 1, 12, DEFAULT_STUDY_TIMER_CONFIG.roundsBeforeLongBreak),
    autoStartNext: Boolean(input.autoStartNext),
  };
}

export function getPhaseDurationMs(
  phase: StudyTimerRuntime['phase'],
  config: StudyTimerConfig,
): number {
  const safe = clampTimerConfig(config);
  if (phase === 'focus') return safe.focusMinutes * 60_000;
  if (phase === 'short_break') return safe.shortBreakMinutes * 60_000;
  return safe.longBreakMinutes * 60_000;
}

export function computeRemainingMs(runtime: StudyTimerRuntime, nowMs: number = Date.now()): number {
  if (!runtime.running || runtime.endTimeMs === null) {
    return Math.max(0, runtime.remainingMs);
  }
  return Math.max(0, runtime.endTimeMs - nowMs);
}

export function computeElapsedMs(runtime: StudyTimerRuntime, nowMs: number = Date.now()): number {
  const remaining = computeRemainingMs(runtime, nowMs);
  const currentRunElapsed = Math.max(0, runtime.totalPhaseMs - remaining);
  return Math.max(0, runtime.elapsedBeforePauseMs + currentRunElapsed);
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function getNextTimerPhase(
  currentPhase: StudyTimerRuntime['phase'],
  currentRound: number,
  config: StudyTimerConfig,
): {phase: StudyTimerRuntime['phase']; nextRound: number} {
  const safe = clampTimerConfig(config);
  if (currentPhase === 'focus') {
    if (currentRound >= safe.roundsBeforeLongBreak) {
      return {phase: 'long_break', nextRound: currentRound};
    }
    return {phase: 'short_break', nextRound: currentRound};
  }
  if (currentPhase === 'long_break') {
    return {phase: 'focus', nextRound: 1};
  }
  return {phase: 'focus', nextRound: currentRound + 1};
}

/** Anti-cheat reward calculation for completed focus session */
export function computeStudyReward(
  elapsedMinutes: number,
  sessionsToday: StudySession[],
): {xp: number; coins: number; eligible: boolean; reason: string} {
  const mins = Math.floor(elapsedMinutes);
  if (mins < MIN_REWARD_MINUTES) {
    return {
      xp: 0,
      coins: 0,
      eligible: false,
      reason: `Minimal ${MIN_REWARD_MINUTES} menit fokus untuk mendapat XP & Koin.`,
    };
  }
  const xpAlready = sessionsToday.reduce((sum, s) => sum + (s.xpAwarded || 0), 0);
  const coinsAlready = sessionsToday.reduce((sum, s) => sum + (s.coinsAwarded || 0), 0);

  const rawXp = Math.min(80, Math.round(mins * 1.6));
  const rawCoins = Math.min(12, Math.max(2, Math.floor(mins / 10) * 3));

  const xp = Math.max(0, Math.min(rawXp, DAILY_MAX_REWARD_XP - xpAlready));
  const coins = Math.max(0, Math.min(rawCoins, DAILY_MAX_REWARD_COINS - coinsAlready));
  if (xp === 0 && coins === 0) {
    return {
      xp: 0,
      coins: 0,
      eligible: false,
      reason: 'Batas bonus XP & Koin harian belajar sudah tercapai.',
    };
  }
  return {xp, coins, eligible: true, reason: ''};
}

/** Compute subject progress percentage from mastery + logged focus minutes */
export function computeSubjectProgress(
  subject: StudySubject,
  materials: StudyMaterial[],
  sessions: StudySession[],
  referenceDateKey: string = toDateKey(),
): {
  totalMaterials: number;
  understoodMaterials: number;
  materialPct: number;
  totalMinutesAll: number;
  weekMinutes: number;
  timePct: number;
  overallPct: number;
} {
  const activeMaterials = materials.filter((m) => m.subjectId === subject.id && !m.deletedAt);
  const totalMaterials = activeMaterials.length;
  const understoodMaterials = activeMaterials.filter((m) => m.mastery === 'understood').length;
  const materialPct = totalMaterials > 0 ? Math.round((understoodMaterials / totalMaterials) * 100) : 0;

  const weekStartKey = addDaysToDateKey(referenceDateKey, -6);
  const subjectSessions = sessions.filter((s) => s.subjectId === subject.id && (s.mode === 'focus' || s.mode === 'manual'));
  const totalMinutesAll = subjectSessions.reduce((sum, s) => sum + Math.max(0, s.durationMinutes || 0), 0);
  const weekMinutes = subjectSessions
    .filter((s) => s.date >= weekStartKey && s.date <= referenceDateKey)
    .reduce((sum, s) => sum + Math.max(0, s.durationMinutes || 0), 0);

  const timePct = subject.targetMinutesPerWeek > 0
    ? Math.min(100, Math.round((weekMinutes / subject.targetMinutesPerWeek) * 100))
    : 0;

  let overallPct = 0;
  if (totalMaterials > 0 && subject.targetMinutesPerWeek > 0) {
    overallPct = Math.round(materialPct * 0.6 + timePct * 0.4);
  } else if (totalMaterials > 0) {
    overallPct = materialPct;
  } else {
    overallPct = timePct;
  }

  return {totalMaterials, understoodMaterials, materialPct, totalMinutesAll, weekMinutes, timePct, overallPct};
}

export function isMaterialOverdue(material: StudyMaterial, todayKey: string = toDateKey()): boolean {
  if (material.deletedAt || material.mastery === 'understood') return false;
  return Boolean(material.targetDate && material.targetDate < todayKey);
}

export function getTomorrowDateKey(todayKey: string = toDateKey()): string {
  return addDaysToDateKey(todayKey, 1);
}

/** Next spaced repetition date (H+1, H+3, H+7, H+14) */
export function computeNextSpacedReview(
  currentStage: number,
  todayKey: string = toDateKey(),
): {nextStage: number; reviewDate: string; label: string} {
  const safeIdx = Math.min(SPACED_REVIEW_INTERVALS_DAYS.length - 1, Math.max(0, Math.floor(currentStage)));
  const days = SPACED_REVIEW_INTERVALS_DAYS[safeIdx];
  return {
    nextStage: Math.min(SPACED_REVIEW_INTERVALS_DAYS.length, safeIdx + 1),
    reviewDate: addDaysToDateKey(todayKey, days),
    label: `H+${days}`,
  };
}

/** Deterministic-capable Fisher-Yates shuffle */
export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** Shuffle questions & options while preserving correctOptionId integrity */
export function shuffleQuizQuestions(
  questions: StudyQuestion[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean,
  rng: () => number = Math.random,
): StudyQuestion[] {
  const qList = shuffleQuestions ? shuffleArray(questions, rng) : questions.slice();
  return qList.map((q) => ({
    ...q,
    options: shuffleOptions ? shuffleArray(q.options, rng) : q.options.slice(),
  }));
}

export function gradeQuizAttempt(
  questions: StudyQuestion[],
  answersByQuestionId: Record<string, string>,
): {
  correctCount: number;
  totalCount: number;
  unkeyedCount: number;
  scorePercent: number;
  wrongQuestions: Array<{question: StudyQuestion; selectedOptionId: string; selectedOptionText: string; correctOptionText: string}>;
  topicStats: Array<{topic: string; correct: number; total: number}>;
} {
  const allChoice = questions.filter((q) => q.kind !== 'checklist' && q.options.length > 0);
  const gradable = allChoice.filter((q) => Boolean(q.correctOptionId) && q.options.some((o) => o.id === q.correctOptionId));
  const unkeyedCount = allChoice.length - gradable.length;
  let correctCount = 0;
  const wrongQuestions: Array<{question: StudyQuestion; selectedOptionId: string; selectedOptionText: string; correctOptionText: string}> = [];
  const topicMap = new Map<string, {correct: number; total: number}>();

  for (const q of gradable) {
    const topic = (q.topic || 'Umum').trim() || 'Umum';
    const current = topicMap.get(topic) || {correct: 0, total: 0};
    current.total += 1;

    const selectedOptionId = answersByQuestionId[q.id] || '';
    const isCorrect = Boolean(selectedOptionId && selectedOptionId === q.correctOptionId);
    if (isCorrect) {
      correctCount += 1;
      current.correct += 1;
    } else {
      const selectedOpt = q.options.find((o) => o.id === selectedOptionId);
      const correctOpt = q.options.find((o) => o.id === q.correctOptionId);
      wrongQuestions.push({
        question: q,
        selectedOptionId,
        selectedOptionText: selectedOpt?.text || '(Tidak dijawab)',
        correctOptionText: correctOpt?.text || '-',
      });
    }
    topicMap.set(topic, current);
  }

  const totalCount = gradable.length;
  const scorePercent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const topicStats = Array.from(topicMap.entries()).map(([topic, stat]) => ({
    topic,
    correct: stat.correct,
    total: stat.total,
  }));

  return {correctCount, totalCount, unkeyedCount, scorePercent, wrongQuestions, topicStats};
}

export function buildWeaknessMap(
  attempts: StudyAttempt[],
  subjectId?: string,
): Array<{topic: string; accuracyPct: number; correct: number; total: number; avgSec: number}> {
  const filtered = subjectId ? attempts.filter((a) => a.subjectId === subjectId) : attempts;
  const agg = new Map<string, {correct: number; total: number; weightedSec: number}>();

  for (const attempt of filtered) {
    for (const item of attempt.topicBreakdown || []) {
      const topic = (item.topic || 'Umum').trim() || 'Umum';
      const cur = agg.get(topic) || {correct: 0, total: 0, weightedSec: 0};
      cur.correct += item.correct || 0;
      cur.total += item.total || 0;
      cur.weightedSec += (item.avgSec || 0) * Math.max(1, item.total || 1);
      agg.set(topic, cur);
    }
  }

  return Array.from(agg.entries())
    .map(([topic, v]) => ({
      topic,
      correct: v.correct,
      total: v.total,
      accuracyPct: v.total > 0 ? Math.round((v.correct / v.total) * 100) : 0,
      avgSec: v.total > 0 ? Math.round(v.weightedSec / v.total) : 0,
    }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct);
}

/** Detect simple timestamp conflict when remote updatedAtMs is newer than editor base */
export function hasEditConflict(baseUpdatedAtMs: number, latestUpdatedAtMs: number): boolean {
  return latestUpdatedAtMs > baseUpdatedAtMs + 500;
}

/** Check if soft-deleted record has expired (> 30 days) */
export function isTrashExpired(deletedAtIso: string | undefined, nowMs: number = Date.now()): boolean {
  if (!deletedAtIso) return false;
  const parsed = Date.parse(deletedAtIso);
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed > TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
}

/** Guard against image-only / scanned PDFs with too little selectable text */
export function validateExtractedPdfText(text: string): {ok: boolean; reason: string; cleanText: string} {
  const cleanText = text.replace(/\s+/g, ' ').trim();
  if (cleanText.length < 120) {
    return {
      ok: false,
      reason: 'Teks terlalu sedikit atau file PDF tampak berupa hasil scan/gambar. Gunakan PDF berbasis teks atau tempel teks materi secara manual.',
      cleanText,
    };
  }
  const maxChars = 45_000;
  return {
    ok: true,
    reason: '',
    cleanText: cleanText.slice(0, maxChars),
  };
}

/** Parse and strictly validate an imported JSON quiz package */
export function parseImportedQuizJson(
  rawJson: string,
  fallbackSubjectId: string,
): {ok: true; quiz: Omit<StudyQuiz, 'id' | 'createdAtMs' | 'updatedAtMs'>} | {ok: false; error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {ok: false, error: 'Format JSON tidak valid. Pastikan tanda kutip dan kurung benar.'};
  }
  if (!parsed || typeof parsed !== 'object') {
    return {ok: false, error: 'Isi JSON harus berupa objek paket kuis.'};
  }
  const obj = parsed as Record<string, unknown>;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 160) : '';
  if (!title) {
    return {ok: false, error: 'Field "title" paket kuis wajib diisi.'};
  }
  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  if (rawQuestions.length === 0) {
    return {ok: false, error: 'Field "questions" harus berisi minimal 1 soal.'};
  }

  const questions: StudyQuestion[] = [];
  for (let i = 0; i < Math.min(rawQuestions.length, 100); i++) {
    const rq = rawQuestions[i];
    if (!rq || typeof rq !== 'object') continue;
    const q = rq as Record<string, unknown>;
    const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
    if (!prompt) continue;

    const isChecklist = q.kind === 'checklist';
    const rawChecklist = Array.isArray(q.checklistHint)
      ? q.checklistHint
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
          .slice(0, 12)
      : [];

    if (isChecklist) {
      questions.push({
        id: typeof q.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(q.id) ? q.id : `q_${i + 1}`,
        prompt: prompt.slice(0, 2000),
        topic: typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim().slice(0, 120) : 'Praktek',
        options: [],
        correctOptionId: '',
        explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 2000) : '',
        pdfPageRef: typeof q.pdfPageRef === 'string' ? q.pdfPageRef.trim().slice(0, 40) : undefined,
        verifyBadge: q.verifyBadge === 'cocok_pdf' || q.verifyBadge === 'didukung_google' || q.verifyBadge === 'perlu_dicek' ? q.verifyBadge : 'manual',
        conflictNote: typeof q.conflictNote === 'string' ? q.conflictNote.trim().slice(0, 300) : undefined,
        citations: [],
        difficulty: q.difficulty === 'mudah' || q.difficulty === 'sulit' ? q.difficulty : 'sedang',
        kind: 'checklist',
        checklistHint: rawChecklist.length > 0 ? rawChecklist : [prompt.slice(0, 200)],
      });
      continue;
    }

    const rawOptions = Array.isArray(q.options) ? q.options : [];
    const options = rawOptions
      .map((o, idx) => {
        if (typeof o === 'string') {
          return {id: `opt_${i + 1}_${idx + 1}`, text: o.trim()};
        }
        if (o && typeof o === 'object') {
          const oo = o as Record<string, unknown>;
          const id = typeof oo.id === 'string' && oo.id.trim() ? oo.id.trim() : `opt_${i + 1}_${idx + 1}`;
          const text = typeof oo.text === 'string' ? oo.text.trim() : '';
          return {id, text};
        }
        return {id: '', text: ''};
      })
      .filter((o) => o.id && o.text)
      .slice(0, 6);

    if (options.length < 2) continue;
    const rawCorrectId = typeof q.correctOptionId === 'string' ? q.correctOptionId.trim() : '';
    const validCorrect = options.some((o) => o.id === rawCorrectId)
      ? rawCorrectId
      : q.verifyBadge === 'perlu_dicek' && !rawCorrectId
        ? ''
        : options[0].id;

    const citations = Array.isArray(q.citations)
      ? q.citations
          .map((c) => {
            if (!c || typeof c !== 'object') return null;
            const cc = c as Record<string, unknown>;
            const url = sanitizeReferenceUrl(typeof cc.url === 'string' ? cc.url : '');
            if (!url) return null;
            return {title: typeof cc.title === 'string' && cc.title.trim() ? cc.title.trim() : url, url};
          })
          .filter((c): c is {title: string; url: string} => c !== null)
      : [];

    questions.push({
      id: typeof q.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(q.id) ? q.id : `q_${i + 1}`,
      prompt: prompt.slice(0, 2000),
      topic: typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim().slice(0, 120) : 'Umum',
      options,
      correctOptionId: validCorrect,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 2000) : '',
      pdfPageRef: typeof q.pdfPageRef === 'string' ? q.pdfPageRef.trim().slice(0, 40) : undefined,
      verifyBadge: q.verifyBadge === 'cocok_pdf' || q.verifyBadge === 'didukung_google' || q.verifyBadge === 'perlu_dicek' ? q.verifyBadge : 'manual',
      conflictNote: typeof q.conflictNote === 'string' ? q.conflictNote.trim().slice(0, 300) : undefined,
      citations,
      difficulty: q.difficulty === 'mudah' || q.difficulty === 'sulit' ? q.difficulty : 'sedang',
      kind: 'multiple_choice',
    });
  }

  if (questions.length === 0) {
    return {ok: false, error: 'Tidak ada soal pilihan ganda atau checklist praktek valid yang ditemukan.'};
  }

  const diff = obj.difficulty === 'mudah' || obj.difficulty === 'sulit' ? obj.difficulty : 'sedang';
  return {
    ok: true,
    quiz: {
      subjectId: fallbackSubjectId,
      title,
      sourceType: 'json_import',
      sourceDocTitle: typeof obj.sourceDocTitle === 'string' ? obj.sourceDocTitle.trim().slice(0, 160) : undefined,
      difficulty: diff,
      questions,
    },
  };
}

export function exportQuizToJsonString(quiz: StudyQuiz): string {
  const payload = {
    schema: 'bindexel-quiz-v1',
    title: quiz.title,
    difficulty: quiz.difficulty,
    sourceDocTitle: quiz.sourceDocTitle || '',
    questions: quiz.questions,
  };
  return JSON.stringify(payload, null, 2);
}

/** Format minutes neatly as Indonesian readable duration */
export function formatMinutesReadable(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} mnt`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} mnt`;
}
