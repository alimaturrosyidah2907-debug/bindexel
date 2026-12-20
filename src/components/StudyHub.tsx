import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  CalendarDays,
  Clock,
  FileUp,
  FlaskConical,
  GraduationCap,
  Layers,
  ListChecks,
  Repeat,
  RotateCcw,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import type {StudyPlan, StudyPlanDaySession, UserProfile} from '../types/pixelbind';
import type {
  StudyAttempt,
  StudyCheatSheet,
  StudyCycle,
  StudyDoc,
  StudyFlashcard,
  StudyHubData,
  StudyLab,
  StudyMaterial,
  StudyMistake,
  StudyQuestion,
  StudyQuiz,
  StudySession,
  StudySubject,
} from '../types/study';
import {toDateKey} from '../utils/analytics';
import {formatMinutesReadable} from '../utils/studyLogic';
import {StudyTimerCard} from './study/StudyTimerCard';
import {StudySubjectsPanel} from './study/StudySubjectsPanel';
import {StudyMaterialsPanel} from './study/StudyMaterialsPanel';
import {StudyCalendarPanel} from './study/StudyCalendarPanel';
import {StudyQuizPanel} from './study/StudyQuizPanel';
import {StudyCompanionsPanel} from './study/StudyCompanionsPanel';
import {StudyPlannerPanel} from './study/StudyPlannerPanel';

type StudySubTabId =
  | 'overview'
  | 'subjects'
  | 'materials'
  | 'calendar'
  | 'planner'
  | 'cycles'
  | 'pdf_quiz'
  | 'quiz'
  | 'mistakes'
  | 'labs'
  | 'library'
  | 'flashcards'
  | 'weakness';

interface Props {
  profile: UserProfile;
  data: StudyHubData;
  onUpsertSubject: (s: StudySubject) => void;
  onSoftDeleteSubject: (s: StudySubject) => void;
  onRestoreSubject: (s: StudySubject) => void;
  onHardDeleteSubject: (id: string) => void;
  onUpsertMaterial: (m: StudyMaterial) => void;
  onDeleteMaterial: (id: string) => void;
  onSaveSession: (ses: StudySession) => void;
  onUpsertQuiz: (q: StudyQuiz) => void;
  onDeleteQuiz: (id: string) => void;
  onSaveAttempt: (a: StudyAttempt) => void;
  onUpsertCycle: (c: StudyCycle) => void;
  onDeleteCycle: (id: string) => void;
  onUpsertMistake: (m: StudyMistake) => void;
  onDeleteMistake: (id: string) => void;
  onRecordMistakes: (items: StudyMistake[]) => void;
  onUpsertLab: (l: StudyLab) => void;
  onDeleteLab: (id: string) => void;
  onUpsertCheatSheet: (cs: StudyCheatSheet) => void;
  onDeleteCheatSheet: (id: string) => void;
  onUpsertDoc: (d: StudyDoc) => void;
  onDeleteDoc: (id: string) => void;
  onUpsertFlashcard: (fc: StudyFlashcard) => void;
  onDeleteFlashcard: (id: string) => void;
  onFocusModeChange: (active: boolean) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
  studyPlans?: StudyPlan[];
  onSaveStudyPlan?: (plan: StudyPlan) => void;
  onDeleteStudyPlan?: (planId: string) => void;
  onPushStudyToCalendar?: (sessions: StudyPlanDaySession[]) => void;
  onPushStudyToTodos?: (sessions: StudyPlanDaySession[]) => void;
  undoToast?: {label: string; onUndo: () => void} | null;
}

const SUB_TABS: Array<{id: StudySubTabId; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'overview', label: 'Fokus & Timer', icon: Clock},
  {id: 'subjects', label: 'Pelajaran', icon: BookOpen},
  {id: 'materials', label: 'Materi', icon: ListChecks},
  {id: 'calendar', label: 'Kalender', icon: CalendarDays},
  {id: 'planner', label: 'Manajemen Belajar', icon: Sparkles},
  {id: 'cycles', label: 'Alur Sesi', icon: Repeat},
  {id: 'pdf_quiz', label: 'Upload PDF → Kuis', icon: FileUp},
  {id: 'quiz', label: 'Bank Soal & Ujian', icon: GraduationCap},
  {id: 'mistakes', label: 'Buku Salah', icon: AlertCircle},
  {id: 'labs', label: 'Lab Praktek', icon: FlaskConical},
  {id: 'library', label: 'Contekan & Pustaka', icon: BookMarked},
  {id: 'flashcards', label: 'Kartu Hafalan', icon: Layers},
  {id: 'weakness', label: 'Ulang & Kelemahan', icon: TrendingDown},
];

export const StudyHub: React.FC<Props> = ({
  profile,
  data,
  onUpsertSubject,
  onSoftDeleteSubject,
  onRestoreSubject,
  onHardDeleteSubject,
  onUpsertMaterial,
  onDeleteMaterial,
  onSaveSession,
  onUpsertQuiz,
  onDeleteQuiz,
  onSaveAttempt,
  onUpsertCycle,
  onDeleteCycle,
  onUpsertMistake,
  onDeleteMistake,
  onRecordMistakes,
  onUpsertLab,
  onDeleteLab,
  onUpsertCheatSheet,
  onDeleteCheatSheet,
  onUpsertDoc,
  onDeleteDoc,
  onUpsertFlashcard,
  onDeleteFlashcard,
  onFocusModeChange,
  onNotify,
  onRequestUpgrade,
  studyPlans = [],
  onSaveStudyPlan,
  onDeleteStudyPlan,
  onPushStudyToCalendar,
  onPushStudyToTodos,
  undoToast,
}) => {
  const [subTab, setSubTab] = useState<StudySubTabId>('overview');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [drillQuestions, setDrillQuestions] = useState<StudyQuestion[] | null>(null);
  const [quizPanelResetSeq, setQuizPanelResetSeq] = useState(0);

  const activeSubjects = useMemo(() => data.subjects.filter((s) => !s.deletedAt), [data.subjects]);
  const selectedSubject = useMemo(
    () => activeSubjects.find((s) => s.id === selectedSubjectId) || activeSubjects[0],
    [activeSubjects, selectedSubjectId],
  );

  const todayKey = toDateKey();
  const todayMinutes = useMemo(
    () =>
      data.sessions
        .filter((s) => s.date === todayKey && (s.mode === 'focus' || s.mode === 'manual'))
        .reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
    [data.sessions, todayKey],
  );
  const understoodCount = useMemo(
    () => data.materials.filter((m) => !m.deletedAt && m.mastery === 'understood').length,
    [data.materials],
  );
  const openMistakes = useMemo(
    () => data.mistakes.filter((m) => !m.resolved).length,
    [data.mistakes],
  );

  const handleDrillMistakes = () => {
    const unresolved = data.mistakes.filter((m) => !m.resolved && (!selectedSubject || m.subjectId === selectedSubject.id));
    if (unresolved.length === 0) return;
    const qs: StudyQuestion[] = unresolved.slice(0, 20).map((m) => ({
      id: m.questionId || m.id,
      prompt: m.prompt,
      topic: m.topic || 'Umum',
      options: [
        {id: 'opt_correct', text: m.correctOptionText || 'Jawaban benar'},
        {id: 'opt_wrong', text: m.selectedOptionText && m.selectedOptionText !== m.correctOptionText ? m.selectedOptionText : 'Opsi keliru sebelumnya'},
      ],
      correctOptionId: 'opt_correct',
      explanation: m.explanation,
      verifyBadge: 'manual',
      citations: [],
      difficulty: 'sedang',
      kind: 'multiple_choice',
    }));
    setDrillQuestions(qs);
    setSubTab('quiz');
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Hero Summary Row */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 no-print">
        <div className="bindexel-card rounded-2xl sm:rounded-3xl p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-(--bx-accent)">Belajar Hari Ini</p>
          <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl font-extrabold">{formatMinutesReadable(todayMinutes)}</p>
          <p className="text-[10px] sm:text-[11px] text-(--bx-muted) truncate">Tersinkron privat milik akunmu</p>
        </div>
        <div className="bindexel-card rounded-2xl sm:rounded-3xl p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-(--bx-muted)">Pelajaran Aktif</p>
          <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl font-extrabold">{activeSubjects.filter((s) => s.status === 'active').length}</p>
          <p className="text-[10px] sm:text-[11px] text-(--bx-muted) truncate">{activeSubjects.length} total pelajaran</p>
        </div>
        <div className="bindexel-card rounded-2xl sm:rounded-3xl p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-(--bx-muted)">Materi Paham</p>
          <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{understoodCount}</p>
          <p className="text-[10px] sm:text-[11px] text-(--bx-muted) truncate">dari {data.materials.filter((m) => !m.deletedAt).length} materi</p>
        </div>
        <div className="bindexel-card rounded-2xl sm:rounded-3xl p-3 sm:p-4">
          <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-(--bx-muted)">Buku Salah Aktif</p>
          <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400">{openMistakes}</p>
          <p className="text-[10px] sm:text-[11px] text-(--bx-muted) truncate">Siap dilatih ulang</p>
        </div>
      </div>

      {/* Subject Context Selector + Sub-Tab Navigation */}
      <div className="bindexel-card rounded-3xl p-3 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-(--bx-accent)" />
            <h2 className="text-base font-extrabold tracking-tight">Ruang Belajar</h2>
          </div>
          {activeSubjects.length > 0 && (
            <select
              value={selectedSubject?.id || ''}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs font-bold outline-none focus:border-(--bx-accent)"
              aria-label="Pelajaran aktif"
            >
              {activeSubjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'pdf_quiz' || t.id === 'quiz') {
                    setQuizPanelResetSeq((n) => n + 1);
                  }
                  setSubTab(t.id);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-(--bx-accent) text-white shadow-sm'
                    : 'bg-(--bx-surface-2) text-(--bx-muted) hover:text-(--bx-text)'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-Tab Body */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <StudyTimerCard
              profile={profile}
              subjects={data.subjects}
              materials={data.materials}
              sessions={data.sessions}
              onSaveSession={onSaveSession}
              onNotify={onNotify}
              onRequestUpgrade={onRequestUpgrade}
              initialSubjectId={selectedSubject?.id}
            />
          </div>
          <div className="bindexel-card rounded-3xl p-5 space-y-3 lg:col-span-5">
            <h3 className="text-sm font-extrabold">Riwayat Sesi Terbaru</h3>
            {data.sessions.length === 0 ? (
              <p className="py-8 text-center text-xs text-(--bx-muted)">
                Mulai timer fokus lalu klik "Selesai & Simpan" untuk melihat riwayat belajarmu.
              </p>
            ) : (
              <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
                {data.sessions.slice(0, 15).map((s) => {
                  const sub = data.subjects.find((x) => x.id === s.subjectId);
                  const label = sub
                    ? `${sub.name}${sub.deletedAt ? ' (Dihapus)' : sub.status === 'archived' ? ' (Diarsipkan)' : ''}`
                    : `${s.subjectNameSnapshot || 'Pelajaran'} (Dihapus)`;
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-2xl bg-(--bx-surface-2) px-3.5 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold">{label}</p>
                        <p className="text-[10px] text-(--bx-muted)">{s.date}{s.xpAwarded > 0 ? ` · +${s.xpAwarded} XP` : ''}</p>
                      </div>
                      <span className="shrink-0 font-extrabold text-(--bx-accent)">{s.durationMinutes} mnt</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'subjects' && (
        <StudySubjectsPanel
          profile={profile}
          subjects={data.subjects}
          materials={data.materials}
          sessions={data.sessions}
          selectedSubjectId={selectedSubject?.id || ''}
          onSelectSubject={(id) => {
            setSelectedSubjectId(id);
          }}
          onUpsertSubject={onUpsertSubject}
          onSoftDeleteSubject={onSoftDeleteSubject}
          onRestoreSubject={onRestoreSubject}
          onHardDeleteSubject={onHardDeleteSubject}
          onNotify={onNotify}
          onRequestUpgrade={onRequestUpgrade}
        />
      )}

      {subTab === 'materials' && (
        <StudyMaterialsPanel
          profile={profile}
          subject={selectedSubject}
          materials={data.materials}
          onUpsertMaterial={onUpsertMaterial}
          onDeleteMaterial={onDeleteMaterial}
          onNotify={onNotify}
          onRequestUpgrade={onRequestUpgrade}
        />
      )}

      {subTab === 'calendar' && (
        <StudyCalendarPanel
          profile={profile}
          subjects={data.subjects}
          materials={data.materials}
          sessions={data.sessions}
          onUpsertMaterial={onUpsertMaterial}
          onNotify={onNotify}
          onRequestUpgrade={onRequestUpgrade}
        />
      )}

      {subTab === 'planner' && (
        <StudyPlannerPanel
          plans={studyPlans}
          existingMaterials={data.materials}
          onSavePlan={(p) => onSaveStudyPlan?.(p)}
          onDeletePlan={(id) => onDeleteStudyPlan?.(id)}
          onPushToCalendar={onPushStudyToCalendar}
          onPushToTodos={onPushStudyToTodos}
          onStartSession={() => setSubTab('overview')}
          onNotify={onNotify}
        />
      )}

      {(subTab === 'quiz' || subTab === 'pdf_quiz') && (
        <StudyQuizPanel
          profile={profile}
          subject={selectedSubject}
          quizzes={data.quizzes}
          attempts={data.attempts}
          cheatSheets={data.cheatSheets}
          docs={data.docs}
          initialSubView={subTab === 'pdf_quiz' ? 'generator' : 'list'}
          resetSignal={quizPanelResetSeq}
          onUpsertQuiz={onUpsertQuiz}
          onDeleteQuiz={onDeleteQuiz}
          onSaveAttempt={onSaveAttempt}
          onRecordMistakes={onRecordMistakes}
          onUpsertDoc={onUpsertDoc}
          onUpsertLab={onUpsertLab}
          onOpenSubjects={() => setSubTab('subjects')}
          onOpenLabs={() => setSubTab('labs')}
          onFocusModeChange={onFocusModeChange}
          onNotify={onNotify}
          onRequestUpgrade={onRequestUpgrade}
          drillMistakeQuestions={drillQuestions}
          onClearDrillMistakes={() => setDrillQuestions(null)}
        />
      )}

      {(subTab === 'cycles' || subTab === 'mistakes' || subTab === 'labs' || subTab === 'library' || subTab === 'flashcards' || subTab === 'weakness') && (
        <StudyCompanionsPanel
          view={subTab}
          profile={profile}
          subject={selectedSubject}
          materials={data.materials}
          cycles={data.cycles}
          mistakes={data.mistakes}
          labs={data.labs}
          cheatSheets={data.cheatSheets}
          docs={data.docs}
          flashcards={data.flashcards}
          attempts={data.attempts}
          onUpsertCycle={onUpsertCycle}
          onDeleteCycle={onDeleteCycle}
          onUpsertMistake={onUpsertMistake}
          onDeleteMistake={onDeleteMistake}
          onDrillMistakes={handleDrillMistakes}
          onUpsertLab={onUpsertLab}
          onDeleteLab={onDeleteLab}
          onUpsertCheatSheet={onUpsertCheatSheet}
          onDeleteCheatSheet={onDeleteCheatSheet}
          onUpsertDoc={onUpsertDoc}
          onDeleteDoc={onDeleteDoc}
          onUpsertFlashcard={onUpsertFlashcard}
          onDeleteFlashcard={onDeleteFlashcard}
          onUpsertMaterial={onUpsertMaterial}
          onNotify={onNotify}
          onRequestUpgrade={onRequestUpgrade}
        />
      )}

      {/* 8-second Undo Toast for Soft Delete */}
      {undoToast && (
        <div className="fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white shadow-xl no-print">
          <span>{undoToast.label}</span>
          <button
            type="button"
            onClick={undoToast.onUndo}
            className="inline-flex items-center gap-1 rounded-lg bg-(--bx-accent) px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" /> Urungkan
          </button>
        </div>
      )}
    </div>
  );
};
