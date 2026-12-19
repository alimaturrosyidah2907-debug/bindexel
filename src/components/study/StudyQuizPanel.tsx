import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Flag,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Printer,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {auth} from '../../firebase';
import type {UserProfile} from '../../types/pixelbind';
import type {
  StudyAttempt,
  StudyCheatSheet,
  StudyDifficulty,
  StudyMistake,
  StudyQuestion,
  StudyQuiz,
  StudyQuizMode,
  StudySubject,
  StudyVerifyBadge,
} from '../../types/study';
import {toDateKey} from '../../utils/analytics';
import {checkStudyFeature} from '../../utils/featureGate';
import {
  exportQuizToJsonString,
  formatCountdown,
  gradeQuizAttempt,
  parseImportedQuizJson,
  shuffleQuizQuestions,
  validateExtractedPdfText,
} from '../../utils/studyLogic';
import {generateStudyId} from '../../services/studyService';

interface Props {
  profile: UserProfile;
  subject: StudySubject | undefined;
  quizzes: StudyQuiz[];
  attempts: StudyAttempt[];
  cheatSheets: StudyCheatSheet[];
  onUpsertQuiz: (q: StudyQuiz) => void;
  onDeleteQuiz: (id: string) => void;
  onSaveAttempt: (a: StudyAttempt) => void;
  onRecordMistakes: (items: StudyMistake[]) => void;
  onFocusModeChange: (active: boolean) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
  drillMistakeQuestions?: StudyQuestion[] | null;
  onClearDrillMistakes?: () => void;
}

const VERIFY_BADGE_META: Record<StudyVerifyBadge, {label: string; cls: string}> = {
  cocok_pdf: {label: 'Cocok PDF', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'},
  didukung_google: {label: 'Didukung Google', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300'},
  perlu_dicek: {label: 'Perlu Dicek', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300'},
  manual: {label: 'Manual', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300'},
};

const PAGE_SIZE = 12;

export const StudyQuizPanel: React.FC<Props> = ({
  profile,
  subject,
  quizzes,
  attempts,
  cheatSheets,
  onUpsertQuiz,
  onDeleteQuiz,
  onSaveAttempt,
  onRecordMistakes,
  onFocusModeChange,
  onNotify,
  onRequestUpgrade,
  drillMistakeQuestions,
  onClearDrillMistakes,
}) => {
  const [subView, setSubView] = useState<'list' | 'manual' | 'generator' | 'import' | 'runner' | 'result'>('list');
  const [activeQuiz, setActiveQuiz] = useState<StudyQuiz | null>(null);
  const [mode, setMode] = useState<StudyQuizMode>('practice');
  const [shuffleQ, setShuffleQ] = useState(true);
  const [shuffleOpt, setShuffleOpt] = useState(true);
  const [examMinutes, setExamMinutes] = useState(20);
  const [examEndMs, setExamEndMs] = useState<number | null>(null);
  const [examNowMs, setExamNowMs] = useState(() => Date.now());
  const [focusMode, setFocusMode] = useState(false);
  const [warmPaper, setWarmPaper] = useState(false);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [showCheatFloat, setShowCheatFloat] = useState(false);

  // Runner state
  const [runQuestions, setRunQuestions] = useState<StudyQuestion[]>([]);
  const [runIdx, setRunIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [runStartedMs, setRunStartedMs] = useState(0);
  const [resultData, setResultData] = useState<ReturnType<typeof gradeQuizAttempt> | null>(null);

  // List pagination
  const [bankPage, setBankPage] = useState(1);

  // Edit single question modal
  const [editingQ, setEditingQ] = useState<{quiz: StudyQuiz; q: StudyQuestion} | null>(null);

  // Manual quiz builder
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQTopic, setNewQTopic] = useState('');
  const [newOpts, setNewOpts] = useState(['', '', '', '']);
  const [newCorrectIdx, setNewCorrectIdx] = useState(0);
  const [newExplain, setNewExplain] = useState('');

  // JSON import
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState('');

  // PDF / text auto generator
  const [genInputType, setGenInputType] = useState<'pdf_material' | 'pdf_bank'>('pdf_material');
  const [genDocTitle, setGenDocTitle] = useState('');
  const [genPageRange, setGenPageRange] = useState('Hal. 1–10');
  const [genPageCount, setGenPageCount] = useState(10);
  const [genQCount, setGenQCount] = useState(10);
  const [genDiff, setGenDiff] = useState<StudyDifficulty>('sedang');
  const [genOutputMode, setGenOutputMode] = useState<'multiple_choice' | 'checklist' | 'mixed'>('multiple_choice');
  const [genText, setGenText] = useState('');
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState('');

  const aiGate = checkStudyFeature('ai_pdf_generator', profile);

  const subjectQuizzes = useMemo(
    () => (subject ? quizzes.filter((q) => q.subjectId === subject.id) : quizzes),
    [quizzes, subject],
  );
  const subjectAttempts = useMemo(
    () => (subject ? attempts.filter((a) => a.subjectId === subject.id).slice(0, 12).reverse() : []),
    [attempts, subject],
  );
  const subjectCheatSheets = useMemo(
    () => (subject ? cheatSheets.filter((c) => c.subjectId === subject.id) : []),
    [cheatSheets, subject],
  );

  // Handle mistake drill request from Buku Salah
  useEffect(() => {
    if (drillMistakeQuestions && drillMistakeQuestions.length > 0 && subject) {
      const tempQuiz: StudyQuiz = {
        id: 'mistake_drill_temp',
        subjectId: subject.id,
        title: 'Latih Ulang Soal Salah',
        sourceType: 'manual',
        difficulty: 'sedang',
        questions: drillMistakeQuestions,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      startQuizRun(tempQuiz, 'mistake_drill');
      onClearDrillMistakes?.();
    }
  }, [drillMistakeQuestions]);

  // Sync Focus Mode upward to hide shell chrome
  useEffect(() => {
    onFocusModeChange(focusMode && subView === 'runner');
    return () => onFocusModeChange(false);
  }, [focusMode, subView]);

  // Exam countdown timer
  useEffect(() => {
    if (subView !== 'runner' || mode !== 'exam' || !examEndMs) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      setExamNowMs(now);
      if (now >= examEndMs) {
        finishQuizRun();
      }
    }, 500);
    return () => window.clearInterval(t);
  }, [subView, mode, examEndMs, runQuestions, answers]);

  // Keyboard shortcuts during runner
  useEffect(() => {
    if (subView !== 'runner') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const curQ = runQuestions[runIdx];
      if (!curQ) return;
      if (e.key === 'ArrowRight') {
        setRunIdx((i) => Math.min(runQuestions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setRunIdx((i) => Math.max(0, i - 1));
      } else {
        const num = Number(e.key);
        if (num >= 1 && num <= curQ.options.length) {
          const opt = curQ.options[num - 1];
          if (opt) setAnswers((a) => ({...a, [curQ.id]: opt.id}));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subView, runIdx, runQuestions]);

  const startQuizRun = (quiz: StudyQuiz, runMode: StudyQuizMode) => {
    const prepared = shuffleQuizQuestions(quiz.questions, shuffleQ, shuffleOpt);
    setActiveQuiz(quiz);
    setMode(runMode);
    setRunQuestions(prepared);
    setRunIdx(0);
    setAnswers({});
    setFlagged({});
    setSkipped({});
    setResultData(null);
    setRunStartedMs(Date.now());
    setExamEndMs(runMode === 'exam' ? Date.now() + Math.max(1, examMinutes) * 60_000 : null);
    setShowCheatFloat(false);
    setSubView('runner');
  };

  const finishQuizRun = () => {
    if (!activeQuiz) return;
    const graded = gradeQuizAttempt(runQuestions, answers);
    const durationSec = Math.max(1, Math.round((Date.now() - runStartedMs) / 1000));
    const avgPerQ = runQuestions.length > 0 ? Math.round(durationSec / runQuestions.length) : 0;
    setResultData(graded);
    setExamEndMs(null);
    setFocusMode(false);
    setSubView('result');

    onSaveAttempt({
      id: generateStudyId('att'),
      subjectId: activeQuiz.subjectId,
      quizId: activeQuiz.id,
      quizTitle: activeQuiz.title,
      mode,
      date: toDateKey(),
      scorePercent: graded.scorePercent,
      correctCount: graded.correctCount,
      totalCount: graded.totalCount,
      durationSec,
      topicBreakdown: graded.topicStats.map((t) => ({...t, avgSec: avgPerQ})),
      createdAtMs: Date.now(),
    });

    if (graded.wrongQuestions.length > 0) {
      const now = Date.now();
      const mistakeItems: StudyMistake[] = graded.wrongQuestions.map((w) => ({
        id: generateStudyId('mst'),
        subjectId: activeQuiz.subjectId,
        quizId: activeQuiz.id,
        questionId: w.question.id,
        prompt: w.question.prompt,
        topic: w.question.topic || 'Umum',
        selectedOptionText: w.selectedOptionText,
        correctOptionText: w.correctOptionText,
        explanation: w.question.explanation || '',
        reason: 'lupa_konsep',
        wrongCount: 1,
        resolved: false,
        createdAtMs: now,
        updatedAtMs: now,
      }));
      onRecordMistakes(mistakeItems);
    }
    onNotify(`Selesai! Skor ${graded.scorePercent}% (${graded.correctCount}/${graded.totalCount}).`);
  };

  const handleAddManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject) return;
    const prompt = newQPrompt.trim();
    const cleanedOpts = newOpts.map((t, idx) => ({id: `opt_${Date.now()}_${idx}`, text: t.trim()})).filter((o) => o.text);
    if (!prompt || cleanedOpts.length < 2) {
      onNotify('Pertanyaan dan minimal 2 opsi jawaban wajib diisi.');
      return;
    }
    const targetQuiz = activeQuiz && activeQuiz.subjectId === subject.id ? activeQuiz : subjectQuizzes[0];
    const safeCorrectOpt = cleanedOpts[Math.min(newCorrectIdx, cleanedOpts.length - 1)] || cleanedOpts[0];
    const q: StudyQuestion = {
      id: generateStudyId('q'),
      prompt,
      topic: newQTopic.trim() || 'Umum',
      options: cleanedOpts,
      correctOptionId: safeCorrectOpt.id,
      explanation: newExplain.trim(),
      verifyBadge: 'manual',
      citations: [],
      difficulty: 'sedang',
      kind: 'multiple_choice',
    };
    const now = Date.now();
    if (targetQuiz && !newQuizTitle.trim()) {
      const updated = {...targetQuiz, questions: [...targetQuiz.questions, q], updatedAtMs: now};
      onUpsertQuiz(updated);
      setActiveQuiz(updated);
    } else {
      const created: StudyQuiz = {
        id: generateStudyId('qz'),
        subjectId: subject.id,
        title: newQuizTitle.trim() || `Latihan ${subject.name}`,
        sourceType: 'manual',
        difficulty: 'sedang',
        questions: [q],
        createdAtMs: now,
        updatedAtMs: now,
      };
      onUpsertQuiz(created);
      setActiveQuiz(created);
      setNewQuizTitle('');
    }
    setNewQPrompt('');
    setNewOpts(['', '', '', '']);
    setNewExplain('');
    onNotify('Soal tersimpan dengan kunci terikat ID opsi.');
  };

  const handleImportJson = () => {
    if (!subject) return;
    const parsed = parseImportedQuizJson(importJson, subject.id);
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    setImportError('');
    const now = Date.now();
    onUpsertQuiz({
      id: generateStudyId('qz'),
      ...parsed.quiz,
      createdAtMs: now,
      updatedAtMs: now,
    });
    setImportJson('');
    setSubView('list');
    onNotify(`Paket "${parsed.quiz.title}" (${parsed.quiz.questions.length} soal) berhasil diimpor!`);
  };

  const handleGenerateFromPdfText = async () => {
    if (!subject) return;
    if (!aiGate.allowed) {
      onRequestUpgrade?.(aiGate.reason);
      return;
    }
    setGenError('');
    const check = validateExtractedPdfText(genText);
    if (!check.ok) {
      setGenError(check.reason);
      return;
    }
    if (genPageCount > 15) {
      setGenError('Rentang halaman dibatasi maksimal 15 halaman per proses.');
      return;
    }

    setGenLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => '');
      const resp = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
        body: JSON.stringify({
          subjectName: subject.name,
          inputType: genInputType,
          sourceDocTitle: genDocTitle || `Materi ${subject.name}`,
          pageRangeLabel: genPageRange,
          pageCount: genPageCount,
          questionCount: genQCount,
          difficulty: genDiff,
          outputMode: genOutputMode,
          extractedText: check.cleanText,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Endpoint generator /api/generate-quiz belum aktif di deployment ini. Gunakan fitur Import JSON Manual atau aktifkan server API.');
      }
      const data = (await resp.json()) as {error?: string; title?: string; questions?: StudyQuestion[]};
      if (!resp.ok) {
        throw new Error(data.error || 'Gagal membuat soal otomatis.');
      }
      const parsed = parseImportedQuizJson(JSON.stringify({title: data.title || `Kuis ${genDocTitle || subject.name}`, difficulty: genDiff, sourceDocTitle: genDocTitle, questions: data.questions || []}), subject.id);
      if (!parsed.ok) throw new Error(parsed.error);

      const now = Date.now();
      onUpsertQuiz({
        id: generateStudyId('qz'),
        ...parsed.quiz,
        sourceType: genInputType,
        createdAtMs: now,
        updatedAtMs: now,
      });
      setGenText('');
      setSubView('list');
      onNotify(`Berhasil membuat ${parsed.quiz.questions.length} soal dengan verifikasi sumber!`);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Layanan generator belum tersedia. Gunakan Import JSON Manual.');
    } finally {
      setGenLoading(false);
    }
  };

  const handleExportJson = (quiz: StudyQuiz) => {
    const json = exportQuizToJsonString(quiz);
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quiz.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Paket soal JSON berhasil diekspor.');
  };

  const handleSpeak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.slice(0, 800));
    u.lang = 'id-ID';
    window.speechSynthesis.speak(u);
  };

  if (!subject) {
    return (
      <div className="bindexel-card rounded-3xl p-8 text-center">
        <p className="text-sm font-bold">Pilih pelajaran terlebih dahulu</p>
        <p className="mt-1 text-xs text-(--bx-muted)">Bank soal, simulasi ujian, dan generator materi terhubung per pelajaran.</p>
      </div>
    );
  }

  // ---------- RUNNER ----------
  if (subView === 'runner' && activeQuiz) {
    const q = runQuestions[runIdx];
    const selectedId = q ? answers[q.id] || '' : '';
    const isPractice = mode !== 'exam';
    const fontCls = fontScale === 'lg' ? 'text-lg' : fontScale === 'sm' ? 'text-sm' : 'text-base';
    const remainingExamMs = examEndMs ? Math.max(0, examEndMs - examNowMs) : 0;

    return (
      <div
        className={`${focusMode ? 'fixed inset-0 z-50 overflow-y-auto p-4 md:p-8' : ''} ${
          warmPaper ? 'warm-paper text-[#2c251d]' : 'bg-(--bx-surface)'
        } rounded-3xl border border-(--bx-border) p-4 md:p-6 space-y-4`}
      >
        {/* Runner Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--bx-border) pb-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-(--bx-accent)">
              {mode === 'exam' ? 'Simulasi Ujian' : mode === 'mistake_drill' ? 'Latih Ulang Salah' : 'Mode Latihan'}
            </p>
            <h3 className="text-base font-extrabold">{activeQuiz.title}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'exam' && (
              <span className="rounded-xl bg-rose-500/15 px-3 py-1 text-xs font-extrabold text-rose-600" style={{fontVariantNumeric: 'tabular-nums'}}>
                {formatCountdown(remainingExamMs)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setWarmPaper((w) => !w)}
              className="rounded-lg border border-(--bx-border) px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              {warmPaper ? 'Tema Normal' : 'Kertas Hangat'}
            </button>
            <button
              type="button"
              onClick={() => setFontScale((f) => (f === 'sm' ? 'md' : f === 'md' ? 'lg' : 'sm'))}
              className="rounded-lg border border-(--bx-border) px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              Huruf: {fontScale.toUpperCase()}
            </button>
            {isPractice && subjectCheatSheets.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCheatFloat((s) => !s)}
                className="rounded-lg border border-(--bx-border) px-2.5 py-1 text-[11px] font-bold cursor-pointer"
              >
                Contekan
              </button>
            )}
            <button
              type="button"
              onClick={() => setFocusMode((f) => !f)}
              className="inline-flex items-center gap-1 rounded-lg border border-(--bx-border) px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{focusMode ? 'Keluar Fokus' : 'Mode Fokus'}</span>
            </button>
          </div>
        </div>

        {/* Question number grid */}
        <div className="flex flex-wrap gap-1.5">
          {runQuestions.map((item, i) => {
            const answered = Boolean(answers[item.id]);
            const isFlag = Boolean(flagged[item.id]);
            const isSkip = Boolean(skipped[item.id]) && !answered;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRunIdx(i)}
                className={`h-8 w-8 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  i === runIdx
                    ? 'border-(--bx-accent) bg-(--bx-accent) text-white'
                    : isFlag
                      ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200'
                      : answered
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : isSkip
                          ? 'border-slate-400 bg-slate-500/15'
                          : 'border-(--bx-border)'
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>

        {q && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="rounded-lg bg-(--bx-surface-2) px-2 py-0.5">{q.topic}</span>
                {q.pdfPageRef && <span className="text-(--bx-muted)">{q.pdfPageRef}</span>}
                <span className={`rounded-lg px-2 py-0.5 ${VERIFY_BADGE_META[q.verifyBadge].cls}`}>
                  {VERIFY_BADGE_META[q.verifyBadge].label}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSpeak(q.prompt)}
                  className="rounded-lg border border-(--bx-border) p-1.5 text-(--bx-muted) cursor-pointer"
                  title="Baca soal"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(q.prompt.slice(0, 120))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-(--bx-border) px-2 py-1 text-[11px] font-bold text-(--bx-accent)"
                >
                  <Search className="h-3 w-3" /> Cek Google
                </a>
                {activeQuiz.id !== 'mistake_drill_temp' && (
                  <button
                    type="button"
                    onClick={() => setEditingQ({quiz: activeQuiz, q})}
                    className="rounded-lg border border-(--bx-border) p-1.5 text-(--bx-muted) cursor-pointer"
                    title="Edit soal & kunci"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {q.conflictNote && isPractice && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Perlu Cek: {q.conflictNote}</span>
              </div>
            )}

            <p className={`font-bold leading-relaxed ${fontCls}`}>{runIdx + 1}. {q.prompt}</p>

            <div className="space-y-2">
              {q.options.map((opt, idx) => {
                const chosen = selectedId === opt.id;
                const isCorrect = opt.id === q.correctOptionId;
                let cls = 'border-(--bx-border) hover:border-(--bx-accent)/50';
                if (isPractice && selectedId) {
                  if (isCorrect) cls = 'border-emerald-500 bg-emerald-500/12';
                  else if (chosen) cls = 'border-rose-500 bg-rose-500/12';
                } else if (chosen) {
                  cls = 'border-(--bx-accent) bg-(--bx-accent)/12';
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnswers((a) => ({...a, [q.id]: opt.id}))}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${cls}`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-(--bx-surface-2) text-xs font-extrabold">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-medium">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Instant key & explanation in Practice mode */}
            {isPractice && selectedId && (
              <div className="rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/70 p-4 space-y-2 text-xs">
                <p className="font-extrabold">
                  {selectedId === q.correctOptionId ? 'Jawaban Benar!' : 'Kurang Tepat — Cek Pembahasan'}
                </p>
                {q.explanation && <p className="leading-relaxed text-(--bx-muted)">{q.explanation}</p>}
                {q.citations.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {q.citations.map((c, ci) => (
                      <a key={ci} href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-(--bx-accent) font-bold">
                        <ExternalLink className="h-3 w-3" /> {c.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Floating cheat sheet in practice */}
        {isPractice && showCheatFloat && subjectCheatSheets.length > 0 && (
          <div className="rounded-2xl border border-(--bx-accent)/40 bg-(--bx-surface-2) p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-(--bx-accent)">Contekan Cepat</span>
              <button type="button" onClick={() => setShowCheatFloat(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            {subjectCheatSheets.map((c) => (
              <div key={c.id} className="text-xs">
                <p className="font-bold">{c.title}</p>
                <p className="whitespace-pre-wrap text-(--bx-muted)">{c.content}</p>
              </div>
            ))}
          </div>
        )}

        {/* Footer nav */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--bx-border) pt-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => q && setFlagged((f) => ({...f, [q.id]: !f[q.id]}))}
              className="inline-flex items-center gap-1 rounded-xl border border-(--bx-border) px-3 py-2 text-xs font-bold cursor-pointer"
            >
              <Flag className="h-3.5 w-3.5 text-amber-500" /> Ragu-Ragu
            </button>
            <button
              type="button"
              onClick={() => {
                if (q) setSkipped((s) => ({...s, [q.id]: true}));
                setRunIdx((i) => Math.min(runQuestions.length - 1, i + 1));
              }}
              className="rounded-xl border border-(--bx-border) px-3 py-2 text-xs font-bold cursor-pointer"
            >
              Lewati
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={runIdx === 0}
              onClick={() => setRunIdx((i) => Math.max(0, i - 1))}
              className="rounded-xl border border-(--bx-border) px-3 py-2 text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            {runIdx < runQuestions.length - 1 ? (
              <button
                type="button"
                onClick={() => setRunIdx((i) => Math.min(runQuestions.length - 1, i + 1))}
                className="rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Berikutnya
              </button>
            ) : (
              <button
                type="button"
                onClick={finishQuizRun}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Selesai & Nilai
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- RESULT ----------
  if (subView === 'result' && resultData && activeQuiz) {
    const passed = resultData.scorePercent >= (subject.targetPassingScore ?? 75);
    return (
      <div className="bindexel-card rounded-3xl p-6 space-y-5">
        <div className="text-center">
          <CheckCircle2 className={`mx-auto h-10 w-10 ${passed ? 'text-emerald-500' : 'text-amber-500'}`} />
          <h3 className="mt-2 text-3xl font-extrabold">{resultData.scorePercent}%</h3>
          <p className="text-sm font-semibold text-(--bx-muted)">
            {resultData.correctCount} benar dari {resultData.totalCount} soal · Target lulus {subject.targetPassingScore ?? 75}%
          </p>
        </div>

        {/* Printable Packet & Answer Key */}
        <div className="flex flex-wrap justify-center gap-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-(--bx-border) px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" /> Cetak Soal & Kunci
          </button>
          <button
            type="button"
            onClick={() => startQuizRun(activeQuiz, mode)}
            className="rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Ulangi Paket
          </button>
          <button
            type="button"
            onClick={() => setSubView('list')}
            className="rounded-xl border border-(--bx-border) px-4 py-2 text-xs font-bold cursor-pointer"
          >
            Kembali ke Bank Soal
          </button>
        </div>

        {/* Print-only packet */}
        <div className="hidden print:block space-y-4">
          <h2 className="text-xl font-bold">{activeQuiz.title} — Paket Soal</h2>
          {runQuestions.map((q, i) => (
            <div key={q.id} className="break-inside-avoid">
              <p className="font-bold">{i + 1}. {q.prompt}</p>
              <ul className="pl-5 list-disc">
                {q.options.map((o) => <li key={o.id}>{o.text}</li>)}
              </ul>
            </div>
          ))}
          <div className="print-page-break pt-6">
            <h3 className="text-lg font-bold">Kunci Jawaban & Pembahasan</h3>
            {runQuestions.map((q, i) => {
              const ans = q.options.find((o) => o.id === q.correctOptionId);
              return (
                <p key={q.id} className="text-xs mt-1">
                  <strong>{i + 1}. {ans?.text || '-'}</strong> — {q.explanation}
                </p>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ---------- LIST + TABS ----------
  const totalBankPages = Math.max(1, Math.ceil(subjectQuizzes.length / PAGE_SIZE));
  const visibleQuizzes = subjectQuizzes.slice((bankPage - 1) * PAGE_SIZE, bankPage * PAGE_SIZE);

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="bindexel-card flex flex-wrap items-center justify-between gap-2 rounded-3xl p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              {id: 'list', label: `Bank Soal (${subjectQuizzes.length})`},
              {id: 'manual', label: 'Buat Manual'},
              {id: 'import', label: 'Import JSON'},
              {id: 'generator', label: 'Generator PDF'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                subView === tab.id ? 'bg-(--bx-accent) text-white' : 'bg-(--bx-surface-2) text-(--bx-muted)'
              }`}
            >
              {tab.id === 'generator' && !aiGate.allowed && <Lock className="h-3 w-3" />}
              {tab.id === 'generator' && <Sparkles className="h-3 w-3" />}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-(--bx-muted)">
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={shuffleQ} onChange={(e) => setShuffleQ(e.target.checked)} className="accent-(--bx-accent)" />
            <Shuffle className="h-3 w-3" /> Acak Soal
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={shuffleOpt} onChange={(e) => setShuffleOpt(e.target.checked)} className="accent-(--bx-accent)" />
            Acak Opsi
          </label>
          <label className="inline-flex items-center gap-1">
            <span>Ujian:</span>
            <input
              type="number"
              min={1}
              max={180}
              value={examMinutes}
              onChange={(e) => setExamMinutes(Number(e.target.value) || 20)}
              className="w-12 rounded-lg border border-(--bx-border) bg-(--bx-surface-2) px-1.5 py-0.5 text-center font-bold"
            />
            <span>m</span>
          </label>
        </div>
      </div>

      {/* Score trend mini chart */}
      {subView === 'list' && subjectAttempts.length > 0 && (
        <div className="bindexel-card rounded-3xl p-4">
          <div className="flex items-center justify-between text-xs font-bold mb-2">
            <span>Tren Skor Latihan ({subject.name})</span>
            <span className="text-(--bx-muted)">Target lulus: {subject.targetPassingScore ?? 75}%</span>
          </div>
          <div className="flex items-end gap-2 h-20">
            {subjectAttempts.map((a) => (
              <div key={a.id} className="flex flex-1 flex-col items-center gap-1" title={`${a.quizTitle}: ${a.scorePercent}%`}>
                <div
                  className={`w-full max-w-[32px] rounded-t-lg transition-all ${
                    a.scorePercent >= (subject.targetPassingScore ?? 75) ? 'bg-emerald-500' : 'bg-(--bx-accent)'
                  }`}
                  style={{height: `${Math.max(8, Math.round((a.scorePercent / 100) * 60))}px`}}
                />
                <span className="text-[10px] font-bold text-(--bx-muted)">{a.scorePercent}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bank List */}
      {subView === 'list' && (
        <div className="space-y-3">
          {visibleQuizzes.length === 0 ? (
            <div className="bindexel-card rounded-3xl p-8 text-center">
              <p className="text-sm font-bold">Belum ada paket soal di pelajaran ini</p>
              <p className="mt-1 text-xs text-(--bx-muted)">Buat manual, impor file JSON, atau ekstrak soal dari teks PDF.</p>
            </div>
          ) : (
            visibleQuizzes.map((qz) => (
              <div key={qz.id} className="bindexel-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
                <div>
                  <h4 className="text-sm font-extrabold">{qz.title}</h4>
                  <p className="text-[11px] font-semibold text-(--bx-muted)">
                    {qz.questions.length} soal · Tingkat {qz.difficulty}
                    {qz.sourceDocTitle ? ` · ${qz.sourceDocTitle}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startQuizRun(qz, 'practice')}
                    className="inline-flex items-center gap-1 rounded-xl bg-(--bx-accent) px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Play className="h-3 w-3" /> Latihan
                  </button>
                  <button
                    type="button"
                    onClick={() => startQuizRun(qz, 'exam')}
                    className="rounded-xl border border-(--bx-border) px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    Simulasi Ujian
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportJson(qz)}
                    className="rounded-xl border border-(--bx-border) p-1.5 text-(--bx-muted) cursor-pointer"
                    title="Ekspor JSON"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteQuiz(qz.id);
                      onNotify('Paket soal dihapus.');
                    }}
                    className="rounded-xl p-1.5 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                    title="Hapus paket"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
          {totalBankPages > 1 && (
            <div className="flex justify-center gap-2 pt-2">
              {Array.from({length: totalBankPages}, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setBankPage(p)}
                  className={`h-8 w-8 rounded-xl text-xs font-bold cursor-pointer ${p === bankPage ? 'bg-(--bx-accent) text-white' : 'bg-(--bx-surface-2)'}`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Manual Builder */}
      {subView === 'manual' && (
        <form onSubmit={handleAddManualQuestion} className="bindexel-card rounded-3xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold">Tambah Soal Manual</h4>
          <input
            type="text"
            value={newQuizTitle}
            onChange={(e) => setNewQuizTitle(e.target.value)}
            placeholder="Judul paket baru (kosongkan untuk menambah ke paket terakhir)"
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={newQTopic}
            onChange={(e) => setNewQTopic(e.target.value)}
            placeholder="Topik soal (misal: TWK, Bab 2, Tenses)"
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            value={newQPrompt}
            onChange={(e) => setNewQPrompt(e.target.value)}
            placeholder="Tulis pertanyaan..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-3 text-sm"
          />
          <div className="space-y-2">
            {newOpts.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correctOpt"
                  checked={newCorrectIdx === idx}
                  onChange={() => setNewCorrectIdx(idx)}
                  className="h-4 w-4 accent-emerald-600"
                  title="Tandai sebagai kunci jawaban"
                />
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => setNewOpts((arr) => arr.map((x, i) => (i === idx ? e.target.value : x)))}
                  placeholder={`Opsi ${idx + 1}${newCorrectIdx === idx ? ' (Kunci)' : ''}`}
                  className="flex-1 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>
          <textarea
            rows={2}
            value={newExplain}
            onChange={(e) => setNewExplain(e.target.value)}
            placeholder="Pembahasan / alasan jawaban benar..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-5 py-2 text-xs font-bold text-white cursor-pointer">
            <Plus className="h-3.5 w-3.5" /> Simpan Soal
          </button>
        </form>
      )}

      {/* JSON Import */}
      {subView === 'import' && (
        <div className="bindexel-card rounded-3xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold">Import Paket Soal JSON</h4>
          <p className="text-xs text-(--bx-muted)">Cocok untuk berbagi paket kuis antar teman (tanpa chat) atau cadangan bank soal.</p>
          {importError && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600">{importError}</p>}
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-(--bx-border) px-3 py-1.5 text-xs font-bold cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> Pilih File .json
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setImportJson(await f.text());
              }}
            />
          </label>
          <textarea
            rows={8}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder='{"title":"Paket Latihan","questions":[{"prompt":"...","options":[{"id":"o1","text":"A"},{"id":"o2","text":"B"}],"correctOptionId":"o2","explanation":"..."}]}'
            className="w-full rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) p-3 font-mono text-xs"
          />
          <button type="button" onClick={handleImportJson} className="rounded-xl bg-(--bx-accent) px-5 py-2 text-xs font-bold text-white cursor-pointer">
            Validasi & Impor
          </button>
        </div>
      )}

      {/* PDF / Text Generator */}
      {subView === 'generator' && (
        <div className="bindexel-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold">Generator Kuis dari Materi / PDF</h4>
              <p className="text-xs text-(--bx-muted)">
                Teks yang dikirim hanya diproses sementara untuk membuat soal dan tidak disimpan di server.
              </p>
            </div>
            {!aiGate.allowed && <Lock className="h-4 w-4 text-(--bx-muted)" />}
          </div>
          {genError && <p className="rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">{genError}</p>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select value={genInputType} onChange={(e) => setGenInputType(e.target.value as 'pdf_material' | 'pdf_bank')} className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold">
              <option value="pdf_material">PDF Materi</option>
              <option value="pdf_bank">PDF Bank Soal</option>
            </select>
            <select value={genDiff} onChange={(e) => setGenDiff(e.target.value as StudyDifficulty)} className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold">
              <option value="mudah">Mudah</option>
              <option value="sedang">Sedang</option>
              <option value="sulit">Sulit</option>
            </select>
            <select value={genOutputMode} onChange={(e) => setGenOutputMode(e.target.value as 'multiple_choice' | 'checklist' | 'mixed')} className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold">
              <option value="multiple_choice">Pilihan Ganda</option>
              <option value="checklist">Checklist Praktek</option>
              <option value="mixed">Campuran</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input type="text" value={genDocTitle} onChange={(e) => setGenDocTitle(e.target.value)} placeholder="Judul Dokumen..." className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs" />
            <input type="text" value={genPageRange} onChange={(e) => setGenPageRange(e.target.value)} placeholder="Rentang, mis: Hal. 1–10" className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min={1} max={15} value={genPageCount} onChange={(e) => setGenPageCount(Number(e.target.value) || 1)} className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2 py-2 text-xs" title="Jumlah halaman (maks 15)" />
              <input type="number" min={5} max={30} value={genQCount} onChange={(e) => setGenQCount(Number(e.target.value) || 10)} className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2 py-2 text-xs" title="Jumlah soal (5–30)" />
            </div>
          </div>

          <textarea
            rows={7}
            value={genText}
            onChange={(e) => setGenText(e.target.value)}
            placeholder="Tempel teks dari PDF berbasis teks (maks 15 halaman / 45.000 karakter). File scan/gambar otomatis ditolak agar hasil akurat."
            className="w-full rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) p-3 text-xs"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-(--bx-muted)">{genText.length.toLocaleString('id-ID')} / 45.000 karakter</span>
            <button
              type="button"
              disabled={genLoading}
              onClick={handleGenerateFromPdfText}
              className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-5 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{genLoading ? 'Memproses...' : 'Buat Paket Soal'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Edit Soal & Kunci Modal */}
      {editingQ && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="bindexel-card w-full max-w-lg rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-extrabold">Edit Soal & Kunci Jawaban</h4>
              <button type="button" onClick={() => setEditingQ(null)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <textarea
              rows={3}
              value={editingQ.q.prompt}
              onChange={(e) => setEditingQ((st) => (st ? {...st, q: {...st.q, prompt: e.target.value}} : null))}
              className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
            />
            {editingQ.q.options.map((opt) => (
              <div key={opt.id} className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={editingQ.q.correctOptionId === opt.id}
                  onChange={() => setEditingQ((st) => (st ? {...st, q: {...st.q, correctOptionId: opt.id}} : null))}
                  className="accent-emerald-600"
                />
                <input
                  type="text"
                  value={opt.text}
                  onChange={(e) =>
                    setEditingQ((st) =>
                      st ? {...st, q: {...st.q, options: st.q.options.map((o) => (o.id === opt.id ? {...o, text: e.target.value} : o))}} : null,
                    )
                  }
                  className="flex-1 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
            <textarea
              rows={2}
              value={editingQ.q.explanation}
              onChange={(e) => setEditingQ((st) => (st ? {...st, q: {...st.q, explanation: e.target.value}} : null))}
              placeholder="Pembahasan..."
              className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingQ(null)} className="px-3 py-1.5 text-xs font-semibold text-(--bx-muted) cursor-pointer">Batal</button>
              <button
                type="button"
                onClick={() => {
                  const updatedQuiz = {
                    ...editingQ.quiz,
                    questions: editingQ.quiz.questions.map((x) => (x.id === editingQ.q.id ? editingQ.q : x)),
                    updatedAtMs: Date.now(),
                  };
                  onUpsertQuiz(updatedQuiz);
                  setRunQuestions((rq) => rq.map((x) => (x.id === editingQ.q.id ? editingQ.q : x)));
                  setActiveQuiz(updatedQuiz);
                  setEditingQ(null);
                  onNotify('Soal & kunci diperbarui.');
                }}
                className="rounded-xl bg-(--bx-accent) px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
