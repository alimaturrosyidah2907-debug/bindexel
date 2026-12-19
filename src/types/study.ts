export type StudyMastery = 'not_started' | 'confused' | 'understood';
export type StudySubjectStatus = 'active' | 'archived' | 'completed';
export type StudySessionMode = 'focus' | 'short_break' | 'long_break' | 'manual';
export type StudyDifficulty = 'mudah' | 'sedang' | 'sulit';
export type StudySourceType = 'manual' | 'pdf_material' | 'pdf_bank' | 'json_import';
export type StudyVerifyBadge = 'cocok_pdf' | 'didukung_google' | 'perlu_dicek' | 'manual';
export type StudyMistakeReason = 'kurang_teliti' | 'lupa_konsep' | 'salah_tafsir';
export type StudyQuizMode = 'practice' | 'exam' | 'mistake_drill';
export type StudyFlashcardStatus = 'new' | 'review' | 'known';
export type StudyCycleBlockType = 'material' | 'mini_quiz' | 'practice_lab';

export interface StudySubject {
  id: string;
  name: string;
  category: string;
  color: string;
  targetMinutesPerWeek: number;
  targetPassingScore: number;
  description: string;
  status: StudySubjectStatus;
  deletedAt?: string;
  legacyStudyGoalId?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyMaterial {
  id: string;
  subjectId: string;
  title: string;
  notes: string;
  referenceUrl: string;
  mastery: StudyMastery;
  targetDate: string; // YYYY-MM-DD
  reviewDate?: string; // YYYY-MM-DD
  reviewStage: number; // 0..4 => H+1, H+3, H+7, H+14
  priority: number;
  deletedAt?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudySession {
  id: string;
  subjectId: string;
  subjectNameSnapshot: string;
  materialId?: string;
  date: string; // YYYY-MM-DD local timezone
  startedAtMs: number;
  endedAtMs: number;
  durationMinutes: number;
  mode: StudySessionMode;
  note?: string;
  xpAwarded: number;
  coinsAwarded: number;
  createdAtMs: number;
}

export interface StudyQuestionOption {
  id: string;
  text: string;
}

export interface StudyCitation {
  title: string;
  url: string;
}

export interface StudyQuestion {
  id: string;
  prompt: string;
  topic: string;
  options: StudyQuestionOption[];
  // Strictly bound to option ID, NEVER letter A/B/C/D/E
  correctOptionId: string;
  explanation: string;
  pdfPageRef?: string;
  verifyBadge: StudyVerifyBadge;
  conflictNote?: string;
  citations: StudyCitation[];
  difficulty: StudyDifficulty;
  kind?: 'multiple_choice' | 'checklist';
  checklistHint?: string[];
}

export interface StudyQuiz {
  id: string;
  subjectId: string;
  title: string;
  sourceType: StudySourceType;
  sourceDocTitle?: string;
  difficulty: StudyDifficulty;
  questions: StudyQuestion[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyCycleBlock {
  id: string;
  type: StudyCycleBlockType;
  title: string;
  refId?: string;
  durationMinutes: number;
  completed: boolean;
}

export interface StudyCycle {
  id: string;
  subjectId: string;
  title: string;
  blocks: StudyCycleBlock[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyMistake {
  id: string;
  subjectId: string;
  quizId?: string;
  questionId: string;
  prompt: string;
  topic: string;
  selectedOptionText: string;
  correctOptionText: string;
  explanation: string;
  reason: StudyMistakeReason;
  wrongCount: number;
  resolved: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyLabStep {
  id: string;
  label: string;
  done: boolean;
}

export interface StudyLab {
  id: string;
  subjectId: string;
  title: string;
  description: string;
  steps: StudyLabStep[];
  notes: string;
  resultUrl: string;
  screenshotDataUrl?: string;
  completed: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyCheatSheet {
  id: string;
  subjectId: string;
  title: string;
  content: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyDoc {
  id: string;
  subjectId: string;
  title: string;
  author: string;
  referenceUrl: string;
  totalPages: number;
  lastReadPage: number;
  note: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyFlashcard {
  id: string;
  subjectId: string;
  sourceRef?: string;
  front: string;
  back: string;
  status: StudyFlashcardStatus;
  reviewDate?: string;
  reviewStage: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyTopicBreakdown {
  topic: string;
  correct: number;
  total: number;
  avgSec: number;
}

export interface StudyAttempt {
  id: string;
  subjectId: string;
  quizId: string;
  quizTitle: string;
  mode: StudyQuizMode;
  date: string; // YYYY-MM-DD local
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  durationSec: number;
  topicBreakdown: StudyTopicBreakdown[];
  createdAtMs: number;
}

export interface StudyTimerConfig {
  focusMinutes: number; // 1..240
  shortBreakMinutes: number; // 1..60
  longBreakMinutes: number; // 5..60
  roundsBeforeLongBreak: number; // default 4
  autoStartNext: boolean;
}

export interface StudyTimerRuntime {
  phase: 'focus' | 'short_break' | 'long_break';
  running: boolean;
  endTimeMs: number | null;
  remainingMs: number;
  totalPhaseMs: number;
  elapsedBeforePauseMs: number;
  startedAtMs: number | null;
  currentRound: number;
  subjectId: string;
  materialId: string;
  config: StudyTimerConfig;
}

export interface StudyHubData {
  subjects: StudySubject[];
  materials: StudyMaterial[];
  sessions: StudySession[];
  quizzes: StudyQuiz[];
  cycles: StudyCycle[];
  mistakes: StudyMistake[];
  labs: StudyLab[];
  cheatSheets: StudyCheatSheet[];
  docs: StudyDoc[];
  flashcards: StudyFlashcard[];
  attempts: StudyAttempt[];
}

export const EMPTY_STUDY_HUB: StudyHubData = {
  subjects: [],
  materials: [],
  sessions: [],
  quizzes: [],
  cycles: [],
  mistakes: [],
  labs: [],
  cheatSheets: [],
  docs: [],
  flashcards: [],
  attempts: [],
};
