import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FileUp,
  Flag,
  FlaskConical,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {auth} from '../../firebase';
import type {UserProfile} from '../../types/pixelbind';
import type {
  StudyAttempt,
  StudyCheatSheet,
  StudyDifficulty,
  StudyDoc,
  StudyLab,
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
  applyAnswerKeysToQuestions,
  buildFallbackExtractionPrompt,
  chunkArray,
  clampPageRange,
  formatPageRangeLabel,
  getOptionLetter,
  MAX_PDF_PAGES_PER_BATCH,
  MAX_QUIZ_QUESTIONS,
  mergeVerifiedKeysIntoQuiz,
  MIN_QUIZ_QUESTIONS,
  parseAnswerKeyMapFromText,
  parseBankQuestionsFromText,
  QUIZ_COUNT_PRESETS,
  resolveQuizApiEndpoint,
  type VerifiedQuizKeyResult,
} from '../../utils/quizHelpers';
import {extractTextFromPdfFile, inspectPdfFile, scanPdfForAnswerKeys} from '../../utils/pdfExtractor';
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
  docs?: StudyDoc[];
  initialSubView?: 'list' | 'generator';
  resetSignal?: number;
  onUpsertQuiz: (q: StudyQuiz) => void;
  onDeleteQuiz: (id: string) => void;
  onSaveAttempt: (a: StudyAttempt) => void;
  onRecordMistakes: (items: StudyMistake[]) => void;
  onUpsertDoc?: (d: StudyDoc) => void;
  onUpsertLab?: (l: StudyLab) => void;
  onOpenSubjects?: () => void;
  onOpenLabs?: () => void;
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
  docs = [],
  initialSubView = 'list',
  resetSignal = 0,
  onUpsertQuiz,
  onDeleteQuiz,
  onSaveAttempt,
  onRecordMistakes,
  onUpsertDoc,
  onUpsertLab,
  onOpenSubjects,
  onOpenLabs,
  onFocusModeChange,
  onNotify,
  onRequestUpgrade,
  drillMistakeQuestions,
  onClearDrillMistakes,
}) => {
  const [subView, setSubView] = useState<'list' | 'manual' | 'generator' | 'import' | 'runner' | 'result'>(
    initialSubView,
  );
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
  const [runDurationSec, setRunDurationSec] = useState(0);
  const [resultData, setResultData] = useState<ReturnType<typeof gradeQuizAttempt> | null>(null);
  const [resultFilter, setResultFilter] = useState<'all' | 'wrong' | 'correct'>('all');

  // List pagination
  const [bankPage, setBankPage] = useState(1);

  // Edit single question modal
  const [editingQ, setEditingQ] = useState<{quiz: StudyQuiz; q: StudyQuestion} | null>(null);

  // Manual quiz builder (5 options A-E)
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQPrompt, setNewQPrompt] = useState('');
  const [newQTopic, setNewQTopic] = useState('');
  const [newOpts, setNewOpts] = useState(['', '', '', '', '']);
  const [newCorrectIdx, setNewCorrectIdx] = useState(0);
  const [newExplain, setNewExplain] = useState('');
  const [newPageRef, setNewPageRef] = useState('');

  // JSON import
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState('');

  // Real PDF upload + generator state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState<number>(0);
  const [pdfFromPage, setPdfFromPage] = useState<number>(1);
  const [pdfToPage, setPdfToPage] = useState<number>(10);
  const [pdfExtracting, setPdfExtracting] = useState(false);
  const [pdfScanWarning, setPdfScanWarning] = useState('');

  const [genInputType, setGenInputType] = useState<'pdf_material' | 'pdf_bank'>('pdf_material');
  const [genDocTitle, setGenDocTitle] = useState('');
  const [genQCount, setGenQCount] = useState(10);
  const [genDiff, setGenDiff] = useState<StudyDifficulty>('sedang');
  const [genOutputMode, setGenOutputMode] = useState<'multiple_choice' | 'checklist' | 'mixed'>('multiple_choice');
  const [genText, setGenText] = useState('');
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState('');
  const [backendFallback, setBackendFallback] = useState(false);
  const [verifyingQuizId, setVerifyingQuizId] = useState<string | null>(null);
  const [verifyingQuestionId, setVerifyingQuestionId] = useState<string | null>(null);
  const [verifyProgressLabel, setVerifyProgressLabel] = useState('');

  const aiGate = checkStudyFeature('ai_pdf_generator', profile);

  // Sync top-level tab switches cleanly
  useEffect(() => {
    setSubView((prev) => {
      if (prev === 'runner') return prev;
      return initialSubView;
    });
  }, [initialSubView, resetSignal]);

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
  const subjectDocs = useMemo(
    () => (subject ? docs.filter((d) => d.subjectId === subject.id) : []),
    [docs, subject],
  );
  const localBankPreview = useMemo(
    () =>
      genText.trim().length >= 80
        ? parseBankQuestionsFromText(genText, {
            defaultTopic: genDocTitle.trim() || subject?.name || 'Umum',
            maxQuestions: genQCount,
          })
        : [],
    [genText, genDocTitle, subject?.name, genQCount],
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

  // Keyboard shortcuts during runner (Arrow keys + 1..5 + A..E)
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
        const lower = e.key.toLowerCase();
        const letterIdx = ['a', 'b', 'c', 'd', 'e'].indexOf(lower);
        const num = Number(e.key);
        const targetIdx = letterIdx >= 0 ? letterIdx : num >= 1 && num <= 5 ? num - 1 : -1;
        if (targetIdx >= 0 && targetIdx < curQ.options.length) {
          const opt = curQ.options[targetIdx];
          if (opt) setAnswers((a) => ({...a, [curQ.id]: opt.id}));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subView, runIdx, runQuestions]);

  const startQuizRun = (quiz: StudyQuiz, runMode: StudyQuizMode) => {
    const mcQuestions = quiz.questions.filter((q) => q.kind !== 'checklist' && q.options.length >= 2);
    if (mcQuestions.length === 0) {
      onNotify('Paket ini berisi tugas praktek. Buka tab Lab Praktek untuk mengerjakannya.');
      onOpenLabs?.();
      return;
    }
    const prepared = shuffleQuizQuestions(mcQuestions, shuffleQ, shuffleOpt);
    setActiveQuiz(quiz);
    setMode(runMode);
    setRunQuestions(prepared);
    setRunIdx(0);
    setAnswers({});
    setFlagged({});
    setSkipped({});
    setResultData(null);
    setResultFilter('all');
    setRunStartedMs(Date.now());
    setRunDurationSec(0);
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
    setRunDurationSec(durationSec);
    setExamEndMs(null);
    setFocusMode(false);
    setSubView('result');

    if (graded.totalCount > 0) {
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
    }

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
    if (graded.totalCount === 0 && graded.unkeyedCount > 0) {
      onNotify(`Selesai! ${graded.unkeyedCount} soal belum memiliki kunci terverifikasi (tidak dinilai salah).`);
    } else if (graded.unkeyedCount > 0) {
      onNotify(`Selesai! Skor ${graded.scorePercent}% (${graded.correctCount}/${graded.totalCount}) · ${graded.unkeyedCount} soal belum berkunci dilewati.`);
    } else {
      onNotify(`Selesai! Skor ${graded.scorePercent}% (${graded.correctCount}/${graded.totalCount}).`);
    }
  };

  const handleSelectedPdfFile = async (file: File | null) => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setGenError('Pilih file berformat .pdf yang valid.');
      return;
    }
    setGenError('');
    setPdfScanWarning('');
    setBackendFallback(false);
    setPdfExtracting(true);
    try {
      const info = await inspectPdfFile(file);
      const range = clampPageRange(1, Math.min(10, info.totalPages), info.totalPages, MAX_PDF_PAGES_PER_BATCH);
      setPdfFile(file);
      setPdfTotalPages(info.totalPages);
      setPdfFromPage(range.fromPage);
      setPdfToPage(range.toPage);
      setGenDocTitle(info.title);
      // Immediately extract initial page range so it feels effortless
      const extracted = await extractTextFromPdfFile(file, range.fromPage, range.toPage);
      setGenText(extracted.text);
      if (extracted.isLikelyScanned) {
        setPdfScanWarning(
          'PDF ini tampak berupa hasil scan/gambar dengan teks sangat sedikit. Unggah PDF berbasis teks atau tempel teks materi secara manual.',
        );
      } else {
        onNotify(`PDF dibaca (${info.totalPages} hal). Teks ${formatPageRangeLabel(extracted.fromPage, extracted.toPage)} siap dianalisis.`);
      }
    } catch {
      setGenError('Gagal membaca file PDF. Pastikan file tidak dikunci password atau rusak.');
    } finally {
      setPdfExtracting(false);
    }
  };

  const handleReExtractRange = async () => {
    if (!pdfFile) return;
    setGenError('');
    setPdfScanWarning('');
    setPdfExtracting(true);
    try {
      const range = clampPageRange(pdfFromPage, pdfToPage, pdfTotalPages, MAX_PDF_PAGES_PER_BATCH);
      setPdfFromPage(range.fromPage);
      setPdfToPage(range.toPage);
      const extracted = await extractTextFromPdfFile(pdfFile, range.fromPage, range.toPage);
      setGenText(extracted.text);
      if (extracted.isLikelyScanned) {
        setPdfScanWarning(
          'Rentang halaman ini hampir tidak memiliki teks yang bisa dipilih (kemungkinan gambar/scan). Coba rentang halaman lain atau tempel teks manual.',
        );
      } else {
        onNotify(
          `Berhasil mengekstrak teks ${formatPageRangeLabel(extracted.fromPage, extracted.toPage)}${range.clamped ? ' (dibatasi maks 15 hal/proses).' : '.'}`,
        );
      }
    } catch {
      setGenError('Gagal mengekstrak teks dari rentang halaman yang dipilih.');
    } finally {
      setPdfExtracting(false);
    }
  };

  const handleSavePdfMetadataToLibrary = () => {
    if (!subject || !onUpsertDoc) return;
    const title = genDocTitle.trim() || pdfFile?.name.replace(/\.pdf$/i, '') || `Dokumen ${subject.name}`;
    const now = Date.now();
    onUpsertDoc({
      id: generateStudyId('doc'),
      subjectId: subject.id,
      title,
      author: 'Dokumen Lokal',
      referenceUrl: '',
      totalPages: Math.max(1, pdfTotalPages || pdfToPage),
      lastReadPage: Math.max(1, pdfToPage),
      note: `Metadata saja (file PDF tidak disimpan di cloud). Terakhir diekstrak ${formatPageRangeLabel(pdfFromPage, pdfToPage)}.`,
      createdAtMs: now,
      updatedAtMs: now,
    });
    onNotify(`Metadata "${title}" disimpan ke Pustaka.`);
  };

  const handleGenerateFromPdfText = async () => {
    if (!subject) {
      onNotify('Buat atau pilih pelajaran terlebih dahulu.');
      onOpenSubjects?.();
      return;
    }
    if (!aiGate.allowed) {
      onRequestUpgrade?.(aiGate.reason);
      return;
    }
    setGenError('');
    setBackendFallback(false);
    const check = validateExtractedPdfText(genText);
    if (!check.ok) {
      setGenError(check.reason);
      return;
    }
    const pageRange = clampPageRange(
      pdfFromPage,
      pdfToPage,
      Math.max(pdfTotalPages, pdfToPage, pdfFromPage),
      MAX_PDF_PAGES_PER_BATCH,
    );
    const pageRangeLabel = formatPageRangeLabel(pageRange.fromPage, pageRange.toPage);

    setGenLoading(true);
    try {
      const env = (import.meta as unknown as {env?: {VITE_QUIZ_API_URL?: string}}).env;
      const endpoint = resolveQuizApiEndpoint('/api/generate-quiz', env?.VITE_QUIZ_API_URL);
      const token = await auth.currentUser?.getIdToken().catch(() => '');
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
        body: JSON.stringify({
          subjectName: subject.name,
          inputType: genInputType,
          sourceDocTitle: genDocTitle.trim() || `Materi ${subject.name}`,
          pageRangeLabel,
          pageCount: pageRange.pageCount,
          questionCount: Math.min(MAX_QUIZ_QUESTIONS, Math.max(MIN_QUIZ_QUESTIONS, genQCount)),
          difficulty: genDiff,
          outputMode: genOutputMode,
          extractedText: check.cleanText,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setBackendFallback(true);
        throw new Error(
          'Endpoint server /api/generate-quiz belum aktif di alamat ini (misalnya hosting statis GitHub Pages). Hubungkan backend serverless ber-env GEMINI_API_KEY, atau salin prompt di bawah lalu pakai Import JSON Manual.',
        );
      }
      const data = (await resp.json()) as {error?: string; title?: string; questions?: StudyQuestion[]};
      if (!resp.ok) {
        if (resp.status === 503) setBackendFallback(true);
        throw new Error(data.error || 'Gagal membuat soal otomatis.');
      }

      const parsed = parseImportedQuizJson(
        JSON.stringify({
          title: data.title || `Kuis ${genDocTitle || subject.name}`,
          difficulty: genDiff,
          sourceDocTitle: genDocTitle.trim() || `Materi ${subject.name}`,
          questions: data.questions || [],
        }),
        subject.id,
      );
      if (!parsed.ok) throw new Error(parsed.error);

      const mcItems = parsed.quiz.questions.filter((q) => q.kind !== 'checklist');
      const practiceItems = parsed.quiz.questions.filter((q) => q.kind === 'checklist');
      const now = Date.now();

      if (mcItems.length > 0) {
        const createdQuiz: StudyQuiz = {
          id: generateStudyId('qz'),
          ...parsed.quiz,
          questions: mcItems,
          sourceType: genInputType,
          createdAtMs: now,
          updatedAtMs: now,
        };
        onUpsertQuiz(createdQuiz);
        setActiveQuiz(createdQuiz);
      }

      if (practiceItems.length > 0 && onUpsertLab) {
        practiceItems.forEach((p, idx) => {
          onUpsertLab({
            id: generateStudyId('lab'),
            subjectId: subject.id,
            title: p.prompt.slice(0, 100),
            description: p.explanation || `Tugas praktek dari ${genDocTitle || subject.name} (${p.pdfPageRef || pageRangeLabel})`,
            steps: (p.checklistHint && p.checklistHint.length > 0 ? p.checklistHint : [p.prompt]).map((label, sIdx) => ({
              id: `step_${now}_${idx}_${sIdx}`,
              label,
              done: false,
            })),
            notes: '',
            resultUrl: '',
            completed: false,
            createdAtMs: now + idx,
            updatedAtMs: now + idx,
          });
        });
      }

      if (pdfFile && onUpsertDoc) {
        handleSavePdfMetadataToLibrary();
      }

      setGenText('');
      setSubView(mcItems.length > 0 ? 'list' : 'generator');
      const msgParts: string[] = [];
      if (mcItems.length > 0) msgParts.push(`${mcItems.length} soal PG (A–E)`);
      if (practiceItems.length > 0) msgParts.push(`${practiceItems.length} tugas Lab Praktek`);
      onNotify(`Berhasil membuat ${msgParts.join(' & ')} dengan verifikasi sumber!`);
    } catch (err) {
      setGenError(
        err instanceof Error ? err.message : 'Layanan generator belum tersedia. Gunakan Import JSON Manual.',
      );
    } finally {
      setGenLoading(false);
    }
  };

  const handleCopyFallbackPrompt = async () => {
    if (!subject) return;
    const pageRangeLabel = formatPageRangeLabel(pdfFromPage, pdfToPage);
    const promptText = buildFallbackExtractionPrompt({
      subjectName: subject.name,
      docTitle: genDocTitle.trim() || `Materi ${subject.name}`,
      pageRangeLabel,
      inputType: genInputType,
      questionCount: genQCount,
      difficulty: genDiff,
      outputMode: genOutputMode,
      extractedText: genText,
    });
    try {
      await navigator.clipboard.writeText(promptText);
      onNotify('Prompt ekstraksi disalin! Tempel hasil JSON ke tab Import JSON.');
    } catch {
      onNotify('Gagal menyalin otomatis. Pilih teks secara manual.');
    }
  };

  const handleExtractLocalBankQuestions = async () => {
    if (!subject) {
      onNotify('Buat atau pilih pelajaran terlebih dahulu.');
      onOpenSubjects?.();
      return;
    }
    if (localBankPreview.length === 0) {
      onNotify('Tidak ditemukan pola pilihan ganda A–E pada teks PDF ini.');
      return;
    }

    let resolvedQuestions = applyAnswerKeysToQuestions(
      localBankPreview,
      parseAnswerKeyMapFromText(genText),
    );
    if (pdfFile && resolvedQuestions.some((item) => !item.hasEmbeddedKey)) {
      try {
        const scannedKeyMap = await scanPdfForAnswerKeys(pdfFile);
        if (scannedKeyMap.size > 0) {
          resolvedQuestions = applyAnswerKeysToQuestions(resolvedQuestions, scannedKeyMap);
        }
      } catch {
        // Ignore scan error so extraction still succeeds cleanly
      }
    }

    const now = Date.now();
    const createdQuiz: StudyQuiz = {
      id: generateStudyId('qz'),
      subjectId: subject.id,
      title: genDocTitle.trim() ? `${genDocTitle.trim()} (Ekstrak PDF)` : `Latihan ${subject.name}`,
      sourceType: 'pdf_bank',
      sourceDocTitle: genDocTitle.trim() || pdfFile?.name || `Materi ${subject.name}`,
      difficulty: genDiff,
      questions: resolvedQuestions.map((item) => ({
        id: item.id,
        prompt: item.prompt,
        topic: item.topic,
        options: item.options,
        correctOptionId: item.correctOptionId,
        explanation: item.explanation,
        pdfPageRef: item.pdfPageRef,
        verifyBadge: item.verifyBadge,
        conflictNote: item.conflictNote,
        citations: [],
        difficulty: genDiff,
        kind: 'multiple_choice',
      })),
      createdAtMs: now,
      updatedAtMs: now,
    };
    onUpsertQuiz(createdQuiz);
    setActiveQuiz(createdQuiz);
    if (pdfFile && onUpsertDoc) {
      handleSavePdfMetadataToLibrary();
    }
    setGenError('');
    setBackendFallback(false);
    setSubView('list');
    const embeddedKeys = resolvedQuestions.filter((q) => q.hasEmbeddedKey).length;
    const unkeyedCount = resolvedQuestions.length - embeddedKeys;
    onNotify(
      embeddedKeys > 0 && unkeyedCount === 0
        ? `Berhasil mengekstrak ${resolvedQuestions.length} soal A–E (${embeddedKeys} kunci otomatis cocok dari PDF).`
        : embeddedKeys > 0
          ? `Berhasil mengekstrak ${resolvedQuestions.length} soal (${embeddedKeys} kunci otomatis dari PDF, ${unkeyedCount} perlu dicek dan tidak akan dinilai salah).`
          : `Berhasil mengekstrak ${resolvedQuestions.length} soal A–E dari PDF! Kunci belum ditemukan di PDF sehingga tidak akan dinilai salah.`,
    );
    // Auto-verify extracted keys via Google Search when user is signed in and backend is live
    if (auth.currentUser && createdQuiz.questions.length > 0) {
      void verifyQuestionsWithGoogle(createdQuiz, undefined, {silentIfOffline: true});
    }
  };

  const verifyQuestionsWithGoogle = async (
    targetQuiz: StudyQuiz,
    subset?: StudyQuestion[],
    opts?: {silentIfOffline?: boolean},
  ) => {
    const scope = (subset && subset.length > 0 ? subset : targetQuiz.questions).filter(
      (q) => q.kind !== 'checklist' && q.options.length >= 2,
    );
    if (scope.length === 0) {
      if (!opts?.silentIfOffline) onNotify('Tidak ada soal pilihan ganda untuk diverifikasi.');
      return;
    }
    const token = await auth.currentUser?.getIdToken().catch(() => '');
    if (!token) {
      if (!opts?.silentIfOffline) {
        onNotify('Masuk dengan akun Google terlebih dahulu untuk memverifikasi kunci otomatis.');
      }
      return;
    }

    const env = (import.meta as unknown as {env?: {VITE_QUIZ_API_URL?: string}}).env;
    const endpoint = resolveQuizApiEndpoint('/api/verify-quiz', env?.VITE_QUIZ_API_URL);
    const isSingle = Boolean(subset && subset.length === 1);
    const chunks = chunkArray(scope, 10);

    if (isSingle) setVerifyingQuestionId(scope[0].id);
    else setVerifyingQuizId(targetQuiz.id);

    try {
      const allResults: VerifiedQuizKeyResult[] = [];
      for (let i = 0; i < chunks.length; i++) {
        setVerifyProgressLabel(
          chunks.length > 1
            ? `Memverifikasi Google (${i + 1}/${chunks.length})...`
            : 'Memverifikasi via Google...',
        );
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            subjectName: subject?.name || targetQuiz.title,
            questions: chunks[i].map((q) => ({
              id: q.id,
              prompt: q.prompt,
              topic: q.topic,
              options: q.options,
              currentCorrectOptionId: q.correctOptionId,
            })),
          }),
        });
        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          if (opts?.silentIfOffline) return;
          throw new Error(
            'Server verifikasi Google (/api/verify-quiz) belum aktif di alamat ini. Buka aplikasi dari versi server atau atur VITE_QUIZ_API_URL.',
          );
        }
        const data = (await resp.json()) as {error?: string; results?: VerifiedQuizKeyResult[]};
        if (!resp.ok) {
          if (opts?.silentIfOffline && resp.status === 503) return;
          throw new Error(data.error || 'Gagal memverifikasi kunci melalui Google Search.');
        }
        if (Array.isArray(data.results)) {
          allResults.push(...data.results);
        }
      }

      if (allResults.length === 0) {
        if (!opts?.silentIfOffline) {
          onNotify('Google Search tidak mengembalikan hasil verifikasi yang cocok.');
        }
        return;
      }

      const mergedQuiz = mergeVerifiedKeysIntoQuiz(targetQuiz.questions, allResults);
      const updatedQuiz: StudyQuiz = {
        ...targetQuiz,
        questions: mergedQuiz.questions,
        updatedAtMs: Date.now(),
      };
      onUpsertQuiz(updatedQuiz);

      if (activeQuiz?.id === targetQuiz.id) {
        setActiveQuiz(updatedQuiz);
        const mergedRun = mergeVerifiedKeysIntoQuiz(runQuestions, allResults);
        setRunQuestions(mergedRun.questions);
        if (subView === 'result') {
          setResultData(gradeQuizAttempt(mergedRun.questions, answers));
        }
      }

      onNotify(
        mergedQuiz.correctedCount > 0
          ? `Terverifikasi Google! ${mergedQuiz.updatedCount} kunci dicek (${mergedQuiz.correctedCount} dikoreksi otomatis sesuai referensi Google).`
          : `Terverifikasi Google! ${mergedQuiz.updatedCount} kunci jawaban & pembahasan diperbarui.`,
      );
    } catch (err) {
      if (!opts?.silentIfOffline) {
        onNotify(
          err instanceof Error
            ? err.message
            : 'Gagal memverifikasi kunci via Google. Pastikan koneksi dan server aktif.',
        );
      }
    } finally {
      setVerifyingQuizId(null);
      setVerifyingQuestionId(null);
      setVerifyProgressLabel('');
    }
  };

  const handleSetQuestionKey = (questionId: string, optionId: string) => {
    if (!activeQuiz || activeQuiz.id === 'mistake_drill_temp') return;
    const targetOpt = runQuestions.find((item) => item.id === questionId)?.options.find((o) => o.id === optionId);
    const updateOne = (item: StudyQuestion): StudyQuestion => {
      if (item.id !== questionId) return item;
      const keepExplanation =
        item.explanation && !item.explanation.startsWith('Belum ada kunci terdeteksi');
      return {
        ...item,
        correctOptionId: optionId,
        verifyBadge: 'manual',
        conflictNote: undefined,
        explanation: keepExplanation
          ? item.explanation
          : `Kunci ditetapkan manual${targetOpt ? `: ${targetOpt.text}` : ''}.`,
      };
    };
    const updatedQuiz: StudyQuiz = {
      ...activeQuiz,
      questions: activeQuiz.questions.map(updateOne),
      updatedAtMs: Date.now(),
    };
    const nextRun = runQuestions.map(updateOne);
    onUpsertQuiz(updatedQuiz);
    setActiveQuiz(updatedQuiz);
    setRunQuestions(nextRun);
    if (subView === 'result') {
      setResultData(gradeQuizAttempt(nextRun, answers));
    }
    onNotify('Kunci jawaban disimpan! Soal ini sekarang dinilai otomatis.');
  };

  const handleAddManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject) return;
    const prompt = newQPrompt.trim();
    const cleanedOpts = newOpts
      .map((t, idx) => ({id: `opt_${Date.now()}_${idx}`, text: t.trim()}))
      .filter((o) => o.text);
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
      pdfPageRef: newPageRef.trim() || undefined,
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
    setNewOpts(['', '', '', '', '']);
    setNewExplain('');
    setNewPageRef('');
    onNotify('Soal tersimpan (opsi A–E, kunci terikat ID opsi).');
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
    const mcItems = parsed.quiz.questions.filter((q) => q.kind !== 'checklist');
    const practiceItems = parsed.quiz.questions.filter((q) => q.kind === 'checklist');
    if (mcItems.length > 0) {
      onUpsertQuiz({
        id: generateStudyId('qz'),
        ...parsed.quiz,
        questions: mcItems,
        createdAtMs: now,
        updatedAtMs: now,
      });
    }
    if (practiceItems.length > 0 && onUpsertLab) {
      practiceItems.forEach((p, idx) => {
        onUpsertLab({
          id: generateStudyId('lab'),
          subjectId: subject.id,
          title: p.prompt.slice(0, 100),
          description: p.explanation || `Tugas praktek dari ${parsed.quiz.title}`,
          steps: (p.checklistHint && p.checklistHint.length > 0 ? p.checklistHint : [p.prompt]).map((label, sIdx) => ({
            id: `imp_step_${now}_${idx}_${sIdx}`,
            label,
            done: false,
          })),
          notes: '',
          resultUrl: '',
          completed: false,
          createdAtMs: now + idx,
          updatedAtMs: now + idx,
        });
      });
    }
    setImportJson('');
    setSubView('list');
    onNotify(`Paket "${parsed.quiz.title}" (${mcItems.length} soal PG${practiceItems.length ? ` + ${practiceItems.length} praktek` : ''}) berhasil diimpor!`);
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

  // Friendly empty-subject guide (never a dead end)
  if (!subject) {
    return (
      <div className="bindexel-card rounded-3xl p-8 text-center space-y-3">
        <FileUp className="mx-auto h-10 w-10 text-(--bx-accent)" />
        <p className="text-base font-extrabold">Buat Pelajaran Pertama untuk Upload PDF & Soal</p>
        <p className="mx-auto max-w-md text-xs text-(--bx-muted)">
          Setiap file PDF, paket soal pilihan ganda A–E, pembahasan, dan jadwal ulang disimpan privat di bawah pelajaran milik akunmu.
        </p>
        {onOpenSubjects && (
          <button
            type="button"
            onClick={onOpenSubjects}
            className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Buat Pelajaran Sekarang
          </button>
        )}
      </div>
    );
  }

  // ---------- EDIT QUESTION MODAL (shared across Runner & Result) ----------
  const editModal = editingQ && (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <div className="bindexel-card w-full max-w-xl rounded-3xl p-5 space-y-3 my-8">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold">Edit Soal, Opsi A–E & Kunci Jawaban</h4>
          <button type="button" onClick={() => setEditingQ(null)} className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <textarea
          rows={3}
          value={editingQ.q.prompt}
          onChange={(e) => setEditingQ((st) => (st ? {...st, q: {...st.q, prompt: e.target.value}} : null))}
          className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
        />
        <div className="space-y-2">
          {editingQ.q.options.map((opt, idx) => (
            <div key={opt.id} className="flex items-center gap-2">
              <input
                type="radio"
                checked={editingQ.q.correctOptionId === opt.id}
                onChange={() => setEditingQ((st) => (st ? {...st, q: {...st.q, correctOptionId: opt.id}} : null))}
                className="accent-emerald-600"
                title="Tandai sebagai kunci benar"
              />
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-(--bx-surface-2) text-[11px] font-extrabold">
                {getOptionLetter(idx)}
              </span>
              <input
                type="text"
                value={opt.text}
                onChange={(e) =>
                  setEditingQ((st) =>
                    st
                      ? {
                          ...st,
                          q: {
                            ...st.q,
                            options: st.q.options.map((o) => (o.id === opt.id ? {...o, text: e.target.value} : o)),
                          },
                        }
                      : null,
                  )
                }
                className="flex-1 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={editingQ.q.pdfPageRef || ''}
            onChange={(e) => setEditingQ((st) => (st ? {...st, q: {...st.q, pdfPageRef: e.target.value}} : null))}
            placeholder="Ref halaman PDF (mis: Hal. 4)"
            className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs"
          />
          <select
            value={editingQ.q.verifyBadge}
            onChange={(e) =>
              setEditingQ((st) =>
                st ? {...st, q: {...st.q, verifyBadge: e.target.value as StudyVerifyBadge}} : null,
              )
            }
            className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs font-semibold"
          >
            <option value="manual">Manual</option>
            <option value="cocok_pdf">Cocok PDF</option>
            <option value="didukung_google">Didukung Google</option>
            <option value="perlu_dicek">Perlu Dicek</option>
          </select>
        </div>
        <textarea
          rows={3}
          value={editingQ.q.explanation}
          onChange={(e) => setEditingQ((st) => (st ? {...st, q: {...st.q, explanation: e.target.value}} : null))}
          placeholder="Pembahasan..."
          className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
        />
        <input
          type="text"
          value={editingQ.q.conflictNote || ''}
          onChange={(e) => setEditingQ((st) => (st ? {...st, q: {...st.q, conflictNote: e.target.value}} : null))}
          placeholder="Catatan perbedaan kunci vs Google (opsional)"
          className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setEditingQ(null)} className="px-3 py-1.5 text-xs font-semibold text-(--bx-muted) cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              const updatedQuiz = {
                ...editingQ.quiz,
                questions: editingQ.quiz.questions.map((x) => (x.id === editingQ.q.id ? editingQ.q : x)),
                updatedAtMs: Date.now(),
              };
              onUpsertQuiz(updatedQuiz);
              const nextRun = runQuestions.map((x) => (x.id === editingQ.q.id ? editingQ.q : x));
              setRunQuestions(nextRun);
              setActiveQuiz(updatedQuiz);
              if (subView === 'result') {
                setResultData(gradeQuizAttempt(nextRun, answers));
              }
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
  );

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
              <span
                className="rounded-xl bg-rose-500/15 px-3 py-1 text-xs font-extrabold text-rose-600"
                style={{fontVariantNumeric: 'tabular-nums'}}
              >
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
                {activeQuiz.id !== 'mistake_drill_temp' && (
                  <button
                    type="button"
                    disabled={verifyingQuestionId === q.id || verifyingQuizId === activeQuiz.id}
                    onClick={() => void verifyQuestionsWithGoogle(activeQuiz, [q])}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                    title="Verifikasi kunci soal ini dari Google Search"
                  >
                    <Sparkles className="h-3 w-3" />
                    {verifyingQuestionId === q.id ? 'Mengecek...' : 'Verifikasi Google'}
                  </button>
                )}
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

            <p className={`font-bold leading-relaxed ${fontCls}`}>
              {runIdx + 1}. {q.prompt}
            </p>

            {/* Clickable A / B / C / D / E Options */}
            <div className="space-y-2">
              {(() => {
                const hasKey = Boolean(q.correctOptionId) && q.options.some((o) => o.id === q.correctOptionId);
                return q.options.map((opt, idx) => {
                  const chosen = selectedId === opt.id;
                  const isCorrect = hasKey && opt.id === q.correctOptionId;
                  const letter = getOptionLetter(idx);
                  let cls = 'border-(--bx-border) hover:border-(--bx-accent)/50';
                  let badgeCls = 'bg-(--bx-surface-2) text-(--bx-text)';
                  if (isPractice && selectedId && hasKey) {
                    if (isCorrect) {
                      cls = 'border-emerald-500 bg-emerald-500/12';
                      badgeCls = 'bg-emerald-600 text-white';
                    } else if (chosen) {
                      cls = 'border-rose-500 bg-rose-500/12';
                      badgeCls = 'bg-rose-600 text-white';
                    }
                  } else if (chosen) {
                    cls = 'border-(--bx-accent) bg-(--bx-accent)/12';
                    badgeCls = 'bg-(--bx-accent) text-white';
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnswers((a) => ({...a, [q.id]: opt.id}))}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${cls}`}
                    >
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${badgeCls}`}>
                        {letter}
                      </span>
                      <span className="text-sm font-medium">{opt.text}</span>
                    </button>
                  );
                });
              })()}
            </div>

            <p className="text-[10px] text-(--bx-muted)">
              Tip: Klik opsi A–E (atau tekan tombol keyboard A–E / 1–5) · Panah kiri/kanan untuk pindah nomor.
            </p>

            {/* Instant key & explanation in Practice mode */}
            {isPractice && selectedId && (() => {
              const hasKey = Boolean(q.correctOptionId) && q.options.some((o) => o.id === q.correctOptionId);
              return (
                <div className="rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/70 p-4 space-y-2 text-xs">
                  {hasKey ? (
                    <p className="font-extrabold">
                      {selectedId === q.correctOptionId ? 'Jawaban Benar!' : 'Kurang Tepat — Cek Pembahasan'}
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-extrabold text-(--bx-accent)">
                        Pilihan Tersimpan — Belum Ada Kunci Terverifikasi
                      </p>
                      {activeQuiz.id !== 'mistake_drill_temp' && (
                        <button
                          type="button"
                          onClick={() => handleSetQuestionKey(q.id, selectedId)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Jadikan Jawaban Ini Kunci
                        </button>
                      )}
                    </div>
                  )}
                  {q.explanation && <p className="leading-relaxed text-(--bx-muted)">{q.explanation}</p>}
                  {q.citations.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {q.citations.map((c, ci) => (
                        <a
                          key={ci}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-(--bx-accent) font-bold hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" /> {c.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Floating cheat sheet in practice */}
        {isPractice && showCheatFloat && subjectCheatSheets.length > 0 && (
          <div className="rounded-2xl border border-(--bx-accent)/40 bg-(--bx-surface-2) p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-(--bx-accent)">Contekan Cepat</span>
              <button type="button" onClick={() => setShowCheatFloat(false)} className="cursor-pointer">
                <X className="h-4 w-4" />
              </button>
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
                Selesai & Kumpulkan
              </button>
            )}
          </div>
        </div>
        {editModal}
      </div>
    );
  }

  // ---------- RESULT WITH FULL ANALYSIS & EXPLANATIONS ----------
  if (subView === 'result' && resultData && activeQuiz) {
    const hasKeyForQ = (item: StudyQuestion) =>
      Boolean(item.correctOptionId) && item.options.some((o) => o.id === item.correctOptionId);
    const unkeyedCount = resultData.unkeyedCount;
    const allUnkeyed = resultData.totalCount === 0 && unkeyedCount > 0;
    const passed = !allUnkeyed && resultData.scorePercent >= (subject.targetPassingScore ?? 75);
    const unansweredCount = runQuestions.filter((q) => !answers[q.id]).length;
    const keyedUnansweredCount = runQuestions.filter((q) => hasKeyForQ(q) && !answers[q.id]).length;
    const wrongCount = Math.max(0, resultData.totalCount - resultData.correctCount - keyedUnansweredCount);
    const avgSecPerQ = runQuestions.length > 0 ? Math.round(runDurationSec / runQuestions.length) : 0;

    const filteredReview = runQuestions
      .map((q, idx) => {
        const hasKey = hasKeyForQ(q);
        const selectedId = answers[q.id] || '';
        return {q, idx, hasKey, selectedId, isCorrect: hasKey && selectedId === q.correctOptionId};
      })
      .filter((item) => {
        if (resultFilter === 'wrong') return item.hasKey && !item.isCorrect;
        if (resultFilter === 'correct') return item.hasKey && item.isCorrect;
        return true;
      });

    return (
      <div className="space-y-5">
        {/* Score Summary */}
        <div className="bindexel-card rounded-3xl p-6 space-y-5">
          <div className="text-center">
            {allUnkeyed ? (
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            ) : (
              <CheckCircle2 className={`mx-auto h-10 w-10 ${passed ? 'text-emerald-500' : 'text-amber-500'}`} />
            )}
            <h3 className="mt-2 text-3xl font-extrabold">{allUnkeyed ? 'Perlu Kunci' : `${resultData.scorePercent}%`}</h3>
            <p className="text-sm font-semibold text-(--bx-muted)">
              {allUnkeyed
                ? `${activeQuiz.title} · ${unkeyedCount} soal belum memiliki kunci terverifikasi`
                : `${activeQuiz.title} · Target lulus ${subject.targetPassingScore ?? 75}%${unkeyedCount > 0 ? ` · ${unkeyedCount} soal tanpa kunci dilewati` : ''}`}
            </p>
          </div>

          <div className={`grid grid-cols-2 gap-2.5 text-center ${unkeyedCount > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
            <div className="rounded-2xl bg-emerald-500/10 p-3">
              <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Benar</p>
              <p className="text-xl font-extrabold text-emerald-600">{resultData.correctCount}</p>
            </div>
            <div className="rounded-2xl bg-rose-500/10 p-3">
              <p className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">Salah</p>
              <p className="text-xl font-extrabold text-rose-600">{wrongCount}</p>
            </div>
            {unkeyedCount > 0 && (
              <div className="rounded-2xl bg-amber-500/15 p-3">
                <p className="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-200">Belum Ada Kunci</p>
                <p className="text-xl font-extrabold text-amber-600">{unkeyedCount}</p>
              </div>
            )}
            <div className="rounded-2xl bg-(--bx-surface-2) p-3">
              <p className="text-[10px] font-bold uppercase text-(--bx-muted)">Kosong</p>
              <p className="text-xl font-extrabold">{unansweredCount}</p>
            </div>
            <div className="rounded-2xl bg-(--bx-surface-2) p-3">
              <p className="text-[10px] font-bold uppercase text-(--bx-muted)">Rata-rata / Soal</p>
              <p className="text-xl font-extrabold">{avgSecPerQ} dtk</p>
            </div>
          </div>

          {/* Per-Topic Accuracy Bars */}
          {resultData.topicStats.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-extrabold">Analisis Akurasi per Topik</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {resultData.topicStats.map((t) => {
                  const pct = t.total > 0 ? Math.round((t.correct / t.total) * 100) : 0;
                  return (
                    <div key={t.topic} className="rounded-xl bg-(--bx-surface-2) p-2.5 text-xs space-y-1">
                      <div className="flex justify-between font-bold">
                        <span className="truncate">{t.topic}</span>
                        <span>{t.correct}/{t.total} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                          style={{width: `${pct}%`}}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap justify-center gap-2 no-print">
            {activeQuiz.id !== 'mistake_drill_temp' && (
              <button
                type="button"
                disabled={verifyingQuizId === activeQuiz.id}
                onClick={() => void verifyQuestionsWithGoogle(activeQuiz)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {verifyingQuizId === activeQuiz.id
                  ? verifyProgressLabel || 'Memverifikasi...'
                  : 'Verifikasi Semua via Google'}
              </button>
            )}
            {resultData.wrongQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const wrongOnly = resultData.wrongQuestions.map((w) => w.question);
                  startQuizRun(
                    {
                      ...activeQuiz,
                      id: 'mistake_drill_temp',
                      title: `Latih Ulang (${wrongOnly.length} Soal Salah)`,
                      questions: wrongOnly,
                    },
                    'mistake_drill',
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Latih Ulang Soal Salah ({resultData.wrongQuestions.length})
              </button>
            )}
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
        </div>

        {/* Full On-Screen Review & Analysis Per Question */}
        <div className="bindexel-card rounded-3xl p-5 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-extrabold">Analisis Jawaban & Pembahasan Lengkap</h4>
              <p className="text-xs text-(--bx-muted)">Tinjau setiap opsi A–E, pembahasan, rujukan halaman PDF, dan sumber Google.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `Semua (${runQuestions.length})`],
                  ['wrong', `Salah/Kosong (${Math.max(0, resultData.totalCount - resultData.correctCount)})`],
                  ['correct', `Benar (${resultData.correctCount})`],
                ] as const
              ).map(([fid, lbl]) => (
                <button
                  key={fid}
                  type="button"
                  onClick={() => setResultFilter(fid)}
                  className={`rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                    resultFilter === fid ? 'bg-(--bx-accent) text-white' : 'bg-(--bx-surface-2) text-(--bx-muted)'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {filteredReview.map(({q, idx, hasKey, selectedId, isCorrect}) => {
              const correctOptIdx = hasKey ? q.options.findIndex((o) => o.id === q.correctOptionId) : -1;
              const selectedOptIdx = q.options.findIndex((o) => o.id === selectedId);
              return (
                <div key={q.id} className="rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 ${
                          !hasKey
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
                            : isCorrect
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {!hasKey ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : isCorrect ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {!hasKey ? 'Belum Ada Kunci' : isCorrect ? 'Benar' : selectedId ? 'Salah' : 'Belum Dijawab'}
                      </span>
                      <span className="rounded-lg bg-(--bx-surface) px-2 py-0.5">{q.topic}</span>
                      {q.pdfPageRef && <span className="text-(--bx-muted)">{q.pdfPageRef}</span>}
                      <span className={`rounded-lg px-2 py-0.5 ${VERIFY_BADGE_META[q.verifyBadge].cls}`}>
                        {VERIFY_BADGE_META[q.verifyBadge].label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!hasKey && selectedId && activeQuiz.id !== 'mistake_drill_temp' && (
                        <button
                          type="button"
                          onClick={() => handleSetQuestionKey(q.id, selectedId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Jadikan Kunci
                        </button>
                      )}
                      {activeQuiz.id !== 'mistake_drill_temp' && (
                        <button
                          type="button"
                          disabled={verifyingQuestionId === q.id || verifyingQuizId === activeQuiz.id}
                          onClick={() => void verifyQuestionsWithGoogle(activeQuiz, [q])}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3" />
                          {verifyingQuestionId === q.id ? 'Mengecek...' : 'Verifikasi Google'}
                        </button>
                      )}
                      <a
                        href={`https://www.google.com/search?q=${encodeURIComponent(q.prompt.slice(0, 120))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-(--bx-border) bg-(--bx-surface) px-2 py-1 text-[11px] font-bold text-(--bx-accent)"
                      >
                        <Search className="h-3 w-3" /> Cek di Google
                      </a>
                      {activeQuiz.id !== 'mistake_drill_temp' && (
                        <button
                          type="button"
                          onClick={() => setEditingQ({quiz: activeQuiz, q})}
                          className="inline-flex items-center gap-1 rounded-lg border border-(--bx-border) bg-(--bx-surface) px-2 py-1 text-[11px] font-bold cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm font-bold leading-relaxed">
                    {idx + 1}. {q.prompt}
                  </p>

                  <div className="space-y-1.5">
                    {q.options.map((opt, oi) => {
                      const isKey = hasKey && opt.id === q.correctOptionId;
                      const isPick = opt.id === selectedId;
                      const cls = !hasKey
                        ? isPick
                          ? 'border-(--bx-accent) bg-(--bx-accent)/12 text-(--bx-text)'
                          : 'border-(--bx-border) bg-(--bx-surface)/60 text-(--bx-muted)'
                        : isKey
                          ? 'border-emerald-500 bg-emerald-500/12 text-emerald-900 dark:text-emerald-100'
                          : isPick
                            ? 'border-rose-500 bg-rose-500/12 text-rose-900 dark:text-rose-100'
                            : 'border-(--bx-border) bg-(--bx-surface)/60 text-(--bx-muted)';
                      return (
                        <div key={opt.id} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${cls}`}>
                          <span className="font-extrabold">{getOptionLetter(oi)}.</span>
                          <span className="flex-1 font-medium">{opt.text}</span>
                          {isKey && <span className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">Kunci</span>}
                          {!hasKey && isPick && <span className="text-[10px] font-extrabold uppercase text-(--bx-accent)">Pilihanmu</span>}
                          {hasKey && isPick && !isKey && <span className="text-[10px] font-extrabold uppercase text-rose-700 dark:text-rose-300">Pilihanmu</span>}
                        </div>
                      );
                    })}
                  </div>

                  {q.conflictNote && (
                    <div className="flex items-center gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Perlu Cek: {q.conflictNote}</span>
                    </div>
                  )}

                  <div className="rounded-xl bg-(--bx-surface) p-3 text-xs space-y-1.5">
                    <p className="font-bold">
                      {!hasKey
                        ? `Ringkasan: Belum ada kunci terverifikasi · ${selectedId ? `Jawabanmu ${selectedOptIdx >= 0 ? getOptionLetter(selectedOptIdx) : '-'}` : 'Tidak dijawab'} (tidak dinilai salah)`
                        : `Ringkasan: Jawaban benar ${correctOptIdx >= 0 ? getOptionLetter(correctOptIdx) : '-'}${selectedId ? ` · Jawabanmu ${selectedOptIdx >= 0 ? getOptionLetter(selectedOptIdx) : '-'}` : ' · Tidak dijawab'}`}
                    </p>
                    <p className="leading-relaxed text-(--bx-muted)">
                      {q.explanation || 'Belum ada pembahasan tersimpan untuk soal ini. Klik "Edit" untuk menambahkan pembahasan.'}
                    </p>
                    {q.citations.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {q.citations.map((c, ci) => (
                          <a
                            key={ci}
                            href={c.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-(--bx-accent) hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" /> {c.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Print-only packet */}
        <div className="hidden print:block space-y-4">
          <h2 className="text-xl font-bold">{activeQuiz.title} — Paket Soal</h2>
          {runQuestions.map((q, i) => (
            <div key={q.id} className="break-inside-avoid">
              <p className="font-bold">{i + 1}. {q.prompt}</p>
              <ul className="pl-5 space-y-0.5">
                {q.options.map((o, oi) => (
                  <li key={o.id}>{getOptionLetter(oi)}. {o.text}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className="print-page-break pt-6">
            <h3 className="text-lg font-bold">Kunci Jawaban & Pembahasan</h3>
            {runQuestions.map((q, i) => {
              const ansIdx = q.options.findIndex((o) => o.id === q.correctOptionId);
              const ans = ansIdx >= 0 ? q.options[ansIdx] : undefined;
              return (
                <p key={q.id} className="text-xs mt-1">
                  <strong>{i + 1}. {ansIdx >= 0 ? `${getOptionLetter(ansIdx)}. ` : ''}{ans?.text || '-'}</strong> — {q.explanation}
                </p>
              );
            })}
          </div>
        </div>
        {editModal}
      </div>
    );
  }

  // ---------- LIST + GENERATOR + MANUAL + IMPORT ----------
  const totalBankPages = Math.max(1, Math.ceil(subjectQuizzes.length / PAGE_SIZE));
  const visibleQuizzes = subjectQuizzes.slice((bankPage - 1) * PAGE_SIZE, bankPage * PAGE_SIZE);

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="bindexel-card flex flex-wrap items-center justify-between gap-2 rounded-3xl p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              {id: 'generator', label: 'Generator PDF'},
              {id: 'list', label: `Bank Soal (${subjectQuizzes.length})`},
              {id: 'manual', label: 'Buat Manual (A–E)'},
              {id: 'import', label: 'Import JSON'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                subView === tab.id ? 'bg-(--bx-accent) text-white' : 'bg-(--bx-surface-2) text-(--bx-muted)'
              }`}
            >
              {tab.id === 'generator' && !aiGate.allowed && <Lock className="h-3 w-3" />}
              {tab.id === 'generator' && <FileUp className="h-3.5 w-3.5" />}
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
            <div className="bindexel-card rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm font-bold">Belum ada paket soal di pelajaran ini</p>
              <p className="text-xs text-(--bx-muted)">
                Upload PDF materi/bank soal untuk membuat pilihan ganda A–E otomatis, buat manual, atau impor file JSON.
              </p>
              <button
                type="button"
                onClick={() => setSubView('generator')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5" /> Upload PDF → Buat Soal
              </button>
            </div>
          ) : (
            visibleQuizzes.map((qz) => {
              const verifiedCount = qz.questions.filter((item) => item.verifyBadge === 'didukung_google').length;
              const unkeyedTotal = qz.questions.filter(
                (item) => item.kind !== 'checklist' && (!item.correctOptionId || !item.options.some((o) => o.id === item.correctOptionId)),
              ).length;
              return (
              <div key={qz.id} className="bindexel-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
                <div>
                  <h4 className="text-sm font-extrabold">{qz.title}</h4>
                  <p className="text-[11px] font-semibold text-(--bx-muted)">
                    {qz.questions.length} soal · Tingkat {qz.difficulty}
                    {qz.sourceDocTitle ? ` · ${qz.sourceDocTitle}` : ''}
                    {verifiedCount > 0 ? ` · ${verifiedCount} terverifikasi Google` : ''}
                    {unkeyedTotal > 0 ? ` · ${unkeyedTotal} belum berkunci` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={verifyingQuizId === qz.id}
                    onClick={() => void verifyQuestionsWithGoogle(qz)}
                    className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                    title="Cocokkan & koreksi seluruh kunci jawaban sesuai referensi Google Search"
                  >
                    <Sparkles className="h-3 w-3" />
                    {verifyingQuizId === qz.id
                      ? verifyProgressLabel || 'Memverifikasi...'
                      : 'Verifikasi Google'}
                  </button>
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
              );
            })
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

      {/* Manual Builder (A–E) */}
      {subView === 'manual' && (
        <form onSubmit={handleAddManualQuestion} className="bindexel-card rounded-3xl p-5 space-y-3">
          <div>
            <h4 className="text-sm font-extrabold">Tambah Soal Manual (Pilihan Ganda A–E)</h4>
            <p className="text-xs text-(--bx-muted)">Kunci jawaban terikat pada ID opsi, jadi aman saat urutan opsi diacak. Opsi E boleh dikosongkan.</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={newQuizTitle}
              onChange={(e) => setNewQuizTitle(e.target.value)}
              placeholder="Judul paket baru (kosongkan = tambah ke terakhir)"
              className="sm:col-span-2 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={newPageRef}
              onChange={(e) => setNewPageRef(e.target.value)}
              placeholder="Ref halaman (mis: Hal. 4)"
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
            />
          </div>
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
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${newCorrectIdx === idx ? 'bg-emerald-600 text-white' : 'bg-(--bx-surface-2)'}`}>
                  {getOptionLetter(idx)}
                </span>
                <input
                  type="text"
                  value={opt}
                  onChange={(e) => setNewOpts((arr) => arr.map((x, i) => (i === idx ? e.target.value : x)))}
                  placeholder={`Teks opsi ${getOptionLetter(idx)}${newCorrectIdx === idx ? ' (Kunci Benar)' : idx === 4 ? ' (opsional)' : ''}`}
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
            <Plus className="h-3.5 w-3.5" /> Simpan Soal A–E
          </button>
        </form>
      )}

      {/* JSON Import */}
      {subView === 'import' && (
        <div className="bindexel-card rounded-3xl p-5 space-y-3">
          <h4 className="text-sm font-extrabold">Import Paket Soal JSON</h4>
          <p className="text-xs text-(--bx-muted)">Cocok untuk berbagi paket kuis antar teman, hasil prompt eksternal, atau cadangan bank soal.</p>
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
            placeholder='{"title":"Paket Latihan","questions":[{"prompt":"...","options":[{"id":"opt_1","text":"Opsi A"},{"id":"opt_2","text":"Opsi B"},{"id":"opt_3","text":"Opsi C"},{"id":"opt_4","text":"Opsi D"},{"id":"opt_5","text":"Opsi E"}],"correctOptionId":"opt_2","explanation":"..."}]}'
            className="w-full rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) p-3 font-mono text-xs"
          />
          <button type="button" onClick={handleImportJson} className="rounded-xl bg-(--bx-accent) px-5 py-2 text-xs font-bold text-white cursor-pointer">
            Validasi & Impor
          </button>
        </div>
      )}

      {/* REAL PDF UPLOAD -> AUTO QUIZ GENERATOR (A–E + GOOGLE SEARCH GROUNDING) */}
      {subView === 'generator' && (
        <div className="space-y-4">
          <div className="bindexel-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h4 className="text-base font-extrabold flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-(--bx-accent)" />
                  Upload PDF → Generator Soal Otomatis (A–E)
                </h4>
                <p className="text-xs text-(--bx-muted) mt-0.5">
                  File PDF dibaca langsung di perangkatmu (tidak diunggah mentah ke Firestore). Soal diverifikasi lewat pencarian Google & dilengkapi pembahasan akhir.
                </p>
              </div>
              {!aiGate.allowed && (
                <button
                  type="button"
                  onClick={() => onRequestUpgrade?.(aiGate.reason)}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                >
                  <Lock className="h-3 w-3" /> Akses Penuh Diperlukan
                </button>
              )}
            </div>

            {/* Real PDF File Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleSelectedPdfFile(e.dataTransfer.files?.[0] || null);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
                dragActive ? 'border-(--bx-accent) bg-(--bx-accent)/8' : 'border-(--bx-border) bg-(--bx-surface-2)/50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  void handleSelectedPdfFile(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
              <FileUp className="mx-auto h-8 w-8 text-(--bx-accent)" />
              {pdfFile ? (
                <div className="mt-2 space-y-1">
                  <p className="text-sm font-extrabold flex items-center justify-center gap-1.5">
                    <FileText className="h-4 w-4 text-(--bx-accent)" /> {pdfFile.name}
                  </p>
                  <p className="text-xs text-(--bx-muted)">
                    {(pdfFile.size / 1024 / 1024).toFixed(2)} MB · {pdfTotalPages} halaman terdeteksi
                  </p>
                </div>
              ) : (
                <div className="mt-2 space-y-1">
                  <p className="text-sm font-extrabold">Tarik & lepas file PDF di sini, atau klik pilih file</p>
                  <p className="text-xs text-(--bx-muted)">Mendukung PDF Materi atau PDF Bank Soal (maks {MAX_PDF_PAGES_PER_BATCH} halaman per proses)</p>
                </div>
              )}
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={pdfExtracting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {pdfExtracting ? 'Membaca PDF...' : pdfFile ? 'Ganti File PDF' : 'Pilih File PDF'}
                </button>
                {pdfFile && onUpsertDoc && (
                  <button
                    type="button"
                    onClick={handleSavePdfMetadataToLibrary}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-(--bx-border) bg-(--bx-surface) px-3 py-2 text-xs font-bold cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" /> Simpan Info ke Pustaka
                  </button>
                )}
              </div>
            </div>

            {/* Page Range Controls (shown when PDF is loaded) */}
            {pdfFile && pdfTotalPages > 0 && (
              <div className="rounded-2xl bg-(--bx-surface-2) p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">Rentang Halaman:</span>
                  <input
                    type="number"
                    min={1}
                    max={pdfTotalPages}
                    value={pdfFromPage}
                    onChange={(e) => setPdfFromPage(Number(e.target.value) || 1)}
                    className="w-16 rounded-lg border border-(--bx-border) bg-(--bx-surface) px-2 py-1 text-center font-bold"
                    aria-label="Dari halaman"
                  />
                  <span>s.d.</span>
                  <input
                    type="number"
                    min={1}
                    max={pdfTotalPages}
                    value={pdfToPage}
                    onChange={(e) => setPdfToPage(Number(e.target.value) || pdfTotalPages)}
                    className="w-16 rounded-lg border border-(--bx-border) bg-(--bx-surface) px-2 py-1 text-center font-bold"
                    aria-label="Sampai halaman"
                  />
                  <span className="text-(--bx-muted)">dari {pdfTotalPages} hal (maks {MAX_PDF_PAGES_PER_BATCH})</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleReExtractRange()}
                  disabled={pdfExtracting}
                  className="rounded-xl border border-(--bx-accent)/40 bg-(--bx-surface) px-3 py-1.5 text-xs font-bold text-(--bx-accent) cursor-pointer"
                >
                  {pdfExtracting ? 'Mengekstrak...' : 'Ekstrak Rentang Ini'}
                </button>
              </div>
            )}

            {pdfScanWarning && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{pdfScanWarning}</span>
              </div>
            )}

            {/* Generator Options */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-(--bx-muted)">Tipe Input</label>
                <select
                  value={genInputType}
                  onChange={(e) => setGenInputType(e.target.value as 'pdf_material' | 'pdf_bank')}
                  className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold"
                >
                  <option value="pdf_material">PDF Materi (Buat soal & tugas baru)</option>
                  <option value="pdf_bank">PDF Bank Soal (Ekstrak & cek kunci)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-(--bx-muted)">Tingkat Kesulitan</label>
                <select
                  value={genDiff}
                  onChange={(e) => setGenDiff(e.target.value as StudyDifficulty)}
                  className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold"
                >
                  <option value="mudah">Mudah</option>
                  <option value="sedang">Sedang</option>
                  <option value="sulit">Sulit</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-(--bx-muted)">Bentuk Hasil</label>
                <select
                  value={genOutputMode}
                  onChange={(e) => setGenOutputMode(e.target.value as 'multiple_choice' | 'checklist' | 'mixed')}
                  className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold"
                >
                  <option value="multiple_choice">Pilihan Ganda (A–E)</option>
                  <option value="checklist">Checklist Praktek</option>
                  <option value="mixed">Campuran (PG A–E + Praktek)</option>
                </select>
              </div>
            </div>

            {/* Question Count Selector (5..30 quick picks + numeric input) */}
            <div className="rounded-2xl bg-(--bx-surface-2)/70 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">Pilih Jumlah Soal Pertanyaan ({MIN_QUIZ_QUESTIONS}–{MAX_QUIZ_QUESTIONS})</span>
                <input
                  type="number"
                  min={MIN_QUIZ_QUESTIONS}
                  max={MAX_QUIZ_QUESTIONS}
                  value={genQCount}
                  onChange={(e) =>
                    setGenQCount(Math.min(MAX_QUIZ_QUESTIONS, Math.max(MIN_QUIZ_QUESTIONS, Number(e.target.value) || 10)))
                  }
                  className="w-16 rounded-lg border border-(--bx-border) bg-(--bx-surface) px-2 py-1 text-center text-xs font-extrabold"
                  aria-label="Jumlah soal"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUIZ_COUNT_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGenQCount(n)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer transition ${
                      genQCount === n
                        ? 'bg-(--bx-accent) text-white'
                        : 'bg-(--bx-surface) border border-(--bx-border) text-(--bx-muted)'
                    }`}
                  >
                    {n} Soal
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={genDocTitle}
              onChange={(e) => setGenDocTitle(e.target.value)}
              placeholder="Judul Dokumen (misal: Modul Bab 1 — Hukum Dasar)"
              className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold"
            />

            <textarea
              rows={6}
              value={genText}
              onChange={(e) => setGenText(e.target.value)}
              placeholder="Hasil ekstraksi teks PDF akan muncul otomatis di sini (kamu juga bisa menempel teks materi secara manual)."
              className="w-full rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) p-3 text-xs leading-relaxed"
            />

            {genError && (
              <div className="rounded-2xl bg-amber-500/15 px-3.5 py-3 text-xs font-semibold text-amber-900 dark:text-amber-100 space-y-2">
                <p>{genError}</p>
                {backendFallback && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {localBankPreview.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleExtractLocalBankQuestions()}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Ekstrak {localBankPreview.length} Soal A–E dari PDF (Lokal)
                      </button>
                    )}
                    {genText.trim().length >= 120 && (
                      <button
                        type="button"
                        onClick={() => void handleCopyFallbackPrompt()}
                        className="inline-flex items-center gap-1 rounded-xl bg-(--bx-surface) border border-(--bx-border) px-3 py-1.5 text-[11px] font-bold text-(--bx-text) cursor-pointer"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" /> Salin Prompt Ekstraksi
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSubView('import')}
                      className="inline-flex items-center gap-1 rounded-xl bg-(--bx-accent) px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" /> Buka Import JSON Manual
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-(--bx-muted)">
                {genText.length.toLocaleString('id-ID')} / 45.000 karakter · Hanya menyimpan hasil soal JSON (hemat kuota Firestore)
              </span>
              <button
                type="button"
                disabled={genLoading || pdfExtracting}
                onClick={() => void handleGenerateFromPdfText()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {genLoading ? 'Menganalisis & Cek Google...' : `Analisis & Buat ${genQCount} Soal`}
                </span>
              </button>
            </div>
          </div>

          {/* Saved metadata docs & existing quizzes reminder (avoid wasting API quota) */}
          {(subjectDocs.length > 0 || subjectQuizzes.length > 0) && (
            <div className="bindexel-card rounded-3xl p-4 space-y-2">
              <p className="text-xs font-extrabold flex items-center gap-1.5">
                <FlaskConical className="h-3.5 w-3.5 text-(--bx-accent)" />
                Dokumen & Paket Soal Tersimpan ({subject.name})
              </p>
              <p className="text-[11px] text-(--bx-muted)">
                Hasil generate yang sudah tersimpan tidak perlu diproses ulang agar hemat kuota.
              </p>
              <div className="flex flex-wrap gap-2">
                {subjectQuizzes.slice(0, 6).map((qz) => (
                  <button
                    key={qz.id}
                    type="button"
                    onClick={() => startQuizRun(qz, 'practice')}
                    className="inline-flex items-center gap-1 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                  >
                    <Play className="h-3 w-3 text-(--bx-accent)" /> {qz.title} ({qz.questions.length})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {editModal}
    </div>
  );
};
