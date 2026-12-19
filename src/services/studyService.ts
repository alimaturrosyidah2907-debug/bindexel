import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import {
  EMPTY_STUDY_HUB,
  type StudyAttempt,
  type StudyCheatSheet,
  type StudyCycle,
  type StudyDoc,
  type StudyFlashcard,
  type StudyHubData,
  type StudyLab,
  type StudyMaterial,
  type StudyMistake,
  type StudyQuiz,
  type StudySession,
  type StudySubject,
  type StudyTimerConfig,
  type StudyTimerRuntime,
} from '../types/study';
import type {StudyGoal, WorkspaceState} from '../types/pixelbind';
import {DEFAULT_STUDY_TIMER_CONFIG, STUDY_SUBJECT_COLORS, clampTimerConfig, isTrashExpired, sanitizeReferenceUrl} from '../utils/studyLogic';
import {clearOfflineQueue, enqueueOfflineOp, listOfflineOps, removeOfflineOp} from '../utils/offlineQueue';

const STUDY_LOCAL_KEY = 'bindexel_study_hub_v1';
const STUDY_TIMER_RUNTIME_KEY = 'bindexel_study_timer_v1';
const STUDY_TIMER_CONFIG_KEY = 'bindexel_study_timer_cfg_v1';

export const STUDY_SUBCOLLECTIONS = [
  'study_subjects',
  'study_materials',
  'study_sessions',
  'study_quizzes',
  'study_cycles',
  'study_mistakes',
  'study_labs',
  'study_cheatsheets',
  'study_docs',
  'study_flashcards',
  'study_attempts',
] as const;

export type StudySubcollection = (typeof STUDY_SUBCOLLECTIONS)[number];

const knownStudyDocIds = new Map<string, Set<string>>();

function getKnownStudySet(uid: string, col: StudySubcollection): Set<string> {
  const key = `${uid}:${col}`;
  let s = knownStudyDocIds.get(key);
  if (!s) {
    s = new Set<string>();
    knownStudyDocIds.set(key, s);
  }
  return s;
}

function cleanId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned || `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function tsToMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as {toMillis: () => number}).toMillis === 'function') {
    return (val as {toMillis: () => number}).toMillis();
  }
  return Date.now();
}

export function generateStudyId(prefix: string): string {
  return cleanId(`${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
}

// ---------- Local Storage helpers (Spark quota friendly) ----------

export function loadLocalStudyHub(): StudyHubData {
  if (typeof window === 'undefined') return {...EMPTY_STUDY_HUB};
  try {
    const raw = window.localStorage.getItem(STUDY_LOCAL_KEY);
    if (!raw) return {...EMPTY_STUDY_HUB};
    const parsed = JSON.parse(raw) as Partial<StudyHubData>;
    return {
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects.filter((s) => !isTrashExpired(s.deletedAt)) : [],
      materials: Array.isArray(parsed.materials) ? parsed.materials.filter((m) => !isTrashExpired(m.deletedAt)) : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
      cycles: Array.isArray(parsed.cycles) ? parsed.cycles : [],
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
      labs: Array.isArray(parsed.labs) ? parsed.labs : [],
      cheatSheets: Array.isArray(parsed.cheatSheets) ? parsed.cheatSheets : [],
      docs: Array.isArray(parsed.docs) ? parsed.docs : [],
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
    };
  } catch {
    return {...EMPTY_STUDY_HUB};
  }
}

export function saveLocalStudyHub(data: StudyHubData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STUDY_LOCAL_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Study hub localStorage save warning:', err);
  }
}

export function clearLocalStudyHub(): void {
  knownStudyDocIds.clear();
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STUDY_LOCAL_KEY);
    window.localStorage.removeItem(STUDY_TIMER_RUNTIME_KEY);
  } catch {
    // ignore
  }
}

export function loadStudyTimerConfig(): StudyTimerConfig {
  if (typeof window === 'undefined') return {...DEFAULT_STUDY_TIMER_CONFIG};
  try {
    const raw = window.localStorage.getItem(STUDY_TIMER_CONFIG_KEY);
    if (!raw) return {...DEFAULT_STUDY_TIMER_CONFIG};
    return clampTimerConfig(JSON.parse(raw) as Partial<StudyTimerConfig>);
  } catch {
    return {...DEFAULT_STUDY_TIMER_CONFIG};
  }
}

export function saveStudyTimerConfig(cfg: StudyTimerConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STUDY_TIMER_CONFIG_KEY, JSON.stringify(clampTimerConfig(cfg)));
  } catch {
    // ignore
  }
}

export function loadStudyTimerRuntime(): StudyTimerRuntime | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STUDY_TIMER_RUNTIME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudyTimerRuntime;
    if (!parsed || !parsed.config) return null;
    return {...parsed, config: clampTimerConfig(parsed.config)};
  } catch {
    return null;
  }
}

export function saveStudyTimerRuntime(rt: StudyTimerRuntime | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!rt) {
      window.localStorage.removeItem(STUDY_TIMER_RUNTIME_KEY);
    } else {
      window.localStorage.setItem(STUDY_TIMER_RUNTIME_KEY, JSON.stringify(rt));
    }
  } catch {
    // ignore
  }
}

// ---------- Cloud path helper ----------

function privateColRef(uid: string, col: StudySubcollection) {
  return collection(db, 'users', uid, 'private_data', 'hub', col);
}

function privateDocRef(uid: string, col: StudySubcollection, id: string) {
  return doc(db, 'users', uid, 'private_data', 'hub', col, cleanId(id));
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

// ---------- Initial Cloud Load ----------

export async function loadCloudStudyHub(uid: string): Promise<StudyHubData> {
  const out: StudyHubData = {...EMPTY_STUDY_HUB};

  const fetchCol = async (col: StudySubcollection): Promise<Array<{id: string; data: Record<string, unknown>}>> => {
    const path = `users/${uid}/private_data/hub/${col}`;
    try {
      const snap = await getDocs(privateColRef(uid, col));
      const set = getKnownStudySet(uid, col);
      set.clear();
      const rows: Array<{id: string; data: Record<string, unknown>}> = [];
      snap.forEach((d) => {
        set.add(d.id);
        rows.push({id: d.id, data: d.data() as Record<string, unknown>});
      });
      return rows;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
      return [];
    }
  };

  const [
    subjectsRows,
    materialsRows,
    sessionsRows,
    quizzesRows,
    cyclesRows,
    mistakesRows,
    labsRows,
    cheatRows,
    docsRows,
    cardsRows,
    attemptsRows,
  ] = await Promise.all(STUDY_SUBCOLLECTIONS.map((c) => fetchCol(c)));

  out.subjects = subjectsRows
    .map(({id, data}) => ({
      id,
      name: String(data.name || ''),
      category: String(data.category || ''),
      color: String(data.color || STUDY_SUBJECT_COLORS[0]),
      targetMinutesPerWeek: Number(data.targetMinutesPerWeek || 0),
      targetPassingScore: Number(data.targetPassingScore ?? 75),
      description: String(data.description || ''),
      status: (data.status === 'archived' || data.status === 'completed' ? data.status : 'active') as StudySubject['status'],
      deletedAt: typeof data.deletedAt === 'string' ? data.deletedAt : undefined,
      legacyStudyGoalId: typeof data.legacyStudyGoalId === 'string' ? data.legacyStudyGoalId : undefined,
      createdAtMs: tsToMs(data.createdAt),
      updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
    }))
    .filter((s) => !isTrashExpired(s.deletedAt));

  out.materials = materialsRows
    .map(({id, data}) => ({
      id,
      subjectId: String(data.subjectId || ''),
      title: String(data.title || ''),
      notes: String(data.notes || ''),
      referenceUrl: sanitizeReferenceUrl(String(data.referenceUrl || '')),
      mastery: (data.mastery === 'confused' || data.mastery === 'understood' ? data.mastery : 'not_started') as StudyMaterial['mastery'],
      targetDate: String(data.targetDate || ''),
      reviewDate: typeof data.reviewDate === 'string' ? data.reviewDate : undefined,
      reviewStage: Number(data.reviewStage || 0),
      priority: Number(data.priority || 0),
      deletedAt: typeof data.deletedAt === 'string' ? data.deletedAt : undefined,
      createdAtMs: tsToMs(data.createdAt),
      updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
    }))
    .filter((m) => !isTrashExpired(m.deletedAt));

  out.sessions = sessionsRows
    .map(({id, data}) => ({
      id,
      subjectId: String(data.subjectId || ''),
      subjectNameSnapshot: String(data.subjectNameSnapshot || 'Pelajaran'),
      materialId: typeof data.materialId === 'string' ? data.materialId : undefined,
      date: String(data.date || ''),
      startedAtMs: Number(data.startedAtMs || 0),
      endedAtMs: Number(data.endedAtMs || 0),
      durationMinutes: Number(data.durationMinutes || 0),
      mode: (data.mode === 'short_break' || data.mode === 'long_break' || data.mode === 'manual' ? data.mode : 'focus') as StudySession['mode'],
      note: typeof data.note === 'string' ? data.note : undefined,
      xpAwarded: Number(data.xpAwarded || 0),
      coinsAwarded: Number(data.coinsAwarded || 0),
      createdAtMs: tsToMs(data.createdAt),
    }))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  out.quizzes = quizzesRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    sourceType: (data.sourceType === 'pdf_material' || data.sourceType === 'pdf_bank' || data.sourceType === 'json_import' ? data.sourceType : 'manual') as StudyQuiz['sourceType'],
    sourceDocTitle: typeof data.sourceDocTitle === 'string' ? data.sourceDocTitle : undefined,
    difficulty: (data.difficulty === 'mudah' || data.difficulty === 'sulit' ? data.difficulty : 'sedang') as StudyQuiz['difficulty'],
    questions: Array.isArray(data.questions) ? (data.questions as StudyQuiz['questions']) : [],
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.cycles = cyclesRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    blocks: Array.isArray(data.blocks) ? (data.blocks as StudyCycle['blocks']) : [],
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.mistakes = mistakesRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    quizId: typeof data.quizId === 'string' ? data.quizId : undefined,
    questionId: String(data.questionId || ''),
    prompt: String(data.prompt || ''),
    topic: String(data.topic || 'Umum'),
    selectedOptionText: String(data.selectedOptionText || ''),
    correctOptionText: String(data.correctOptionText || ''),
    explanation: String(data.explanation || ''),
    reason: (data.reason === 'kurang_teliti' || data.reason === 'salah_tafsir' ? data.reason : 'lupa_konsep') as StudyMistake['reason'],
    wrongCount: Number(data.wrongCount || 1),
    resolved: Boolean(data.resolved),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.labs = labsRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    description: String(data.description || ''),
    steps: Array.isArray(data.steps) ? (data.steps as StudyLab['steps']) : [],
    notes: String(data.notes || ''),
    resultUrl: sanitizeReferenceUrl(String(data.resultUrl || '')),
    screenshotDataUrl: typeof data.screenshotDataUrl === 'string' ? data.screenshotDataUrl : undefined,
    completed: Boolean(data.completed),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.cheatSheets = cheatRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    content: String(data.content || ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.docs = docsRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    title: String(data.title || ''),
    author: String(data.author || ''),
    referenceUrl: sanitizeReferenceUrl(String(data.referenceUrl || '')),
    totalPages: Number(data.totalPages || 0),
    lastReadPage: Number(data.lastReadPage || 0),
    note: String(data.note || ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.flashcards = cardsRows.map(({id, data}) => ({
    id,
    subjectId: String(data.subjectId || ''),
    sourceRef: typeof data.sourceRef === 'string' ? data.sourceRef : undefined,
    front: String(data.front || ''),
    back: String(data.back || ''),
    status: (data.status === 'review' || data.status === 'known' ? data.status : 'new') as StudyFlashcard['status'],
    reviewDate: typeof data.reviewDate === 'string' ? data.reviewDate : undefined,
    reviewStage: Number(data.reviewStage || 0),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: Number(data.updatedAtMs || tsToMs(data.updatedAt)),
  }));

  out.attempts = attemptsRows
    .map(({id, data}) => ({
      id,
      subjectId: String(data.subjectId || ''),
      quizId: String(data.quizId || ''),
      quizTitle: String(data.quizTitle || ''),
      mode: (data.mode === 'exam' || data.mode === 'mistake_drill' ? data.mode : 'practice') as StudyAttempt['mode'],
      date: String(data.date || ''),
      scorePercent: Number(data.scorePercent || 0),
      correctCount: Number(data.correctCount || 0),
      totalCount: Number(data.totalCount || 0),
      durationSec: Number(data.durationSec || 0),
      topicBreakdown: Array.isArray(data.topicBreakdown) ? (data.topicBreakdown as StudyAttempt['topicBreakdown']) : [],
      createdAtMs: tsToMs(data.createdAt),
    }))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  saveLocalStudyHub(out);
  return out;
}

// ---------- Targeted Single-Doc Write (Spark-Quota Friendly) ----------

export async function upsertStudyDoc(
  uid: string | null,
  col: StudySubcollection,
  id: string,
  payload: Record<string, unknown>,
  hasUpdatedAtField: boolean = true,
): Promise<void> {
  if (!uid) return;
  const safeId = cleanId(id);
  const path = `users/${uid}/private_data/hub/${col}/${safeId}`;
  const known = getKnownStudySet(uid, col);
  const isExisting = known.has(safeId);

  const cleaned = stripUndefined({...payload, uid});
  if (hasUpdatedAtField) {
    cleaned.updatedAt = serverTimestamp();
  }
  if (!isExisting) {
    cleaned.createdAt = serverTimestamp();
  }

  try {
    await setDoc(privateDocRef(uid, col, safeId), cleaned, {merge: isExisting});
    known.add(safeId);
  } catch (err) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await enqueueOfflineOp({collection: col, docId: safeId, op: 'upsert', payload: stripUndefined(payload)});
      return;
    }
    console.warn(`Study upsert fallback queued (${path}):`, err);
    await enqueueOfflineOp({collection: col, docId: safeId, op: 'upsert', payload: stripUndefined(payload)});
  }
}

export async function deleteStudyDoc(
  uid: string | null,
  col: StudySubcollection,
  id: string,
): Promise<void> {
  if (!uid) return;
  const safeId = cleanId(id);
  const known = getKnownStudySet(uid, col);
  try {
    await deleteDoc(privateDocRef(uid, col, safeId));
    known.delete(safeId);
  } catch {
    await enqueueOfflineOp({collection: col, docId: safeId, op: 'delete'});
  }
}

export async function flushStudyOfflineQueue(uid: string | null): Promise<number> {
  if (!uid || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  const ops = await listOfflineOps();
  if (ops.length === 0) return 0;
  let flushed = 0;
  for (const op of ops) {
    const col = op.collection as StudySubcollection;
    if (!STUDY_SUBCOLLECTIONS.includes(col)) {
      await removeOfflineOp(op.id);
      continue;
    }
    try {
      if (op.op === 'delete') {
        await deleteDoc(privateDocRef(uid, col, op.docId));
        getKnownStudySet(uid, col).delete(op.docId);
      } else if (op.payload) {
        const known = getKnownStudySet(uid, col);
        const isExisting = known.has(op.docId);
        const hasUpdated = col !== 'study_sessions' && col !== 'study_attempts';
        const data: Record<string, unknown> = {...stripUndefined(op.payload), uid};
        if (hasUpdated) data.updatedAt = serverTimestamp();
        if (!isExisting) data.createdAt = serverTimestamp();
        await setDoc(privateDocRef(uid, col, op.docId), data, {merge: isExisting});
        known.add(op.docId);
      }
      await removeOfflineOp(op.id);
      flushed += 1;
    } catch {
      // Keep in queue for next online flush
    }
  }
  return flushed;
}

// ---------- Legacy studyGoals unification (non-duplicating) ----------

export function buildMigratedSubjectsFromLegacyGoals(
  legacyGoals: StudyGoal[],
  existingSubjects: StudySubject[],
): {newSubjects: StudySubject[]; initialSessions: StudySession[]} {
  const mappedLegacyIds = new Set(existingSubjects.map((s) => s.legacyStudyGoalId).filter(Boolean));
  const newSubjects: StudySubject[] = [];
  const initialSessions: StudySession[] = [];
  const today = new Date();
  const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  legacyGoals.forEach((g, idx) => {
    if (g.deletedAt || mappedLegacyIds.has(g.id)) return;
    const subId = cleanId(`leg_${g.id}`);
    const now = Date.now();
    newSubjects.push({
      id: subId,
      name: g.topicName.slice(0, 100),
      category: (g.category || 'Umum').slice(0, 50),
      color: STUDY_SUBJECT_COLORS[idx % STUDY_SUBJECT_COLORS.length],
      targetMinutesPerWeek: Math.max(30, g.targetMinutes || 60),
      targetPassingScore: 75,
      description: 'Terhubung dari Study Tracker',
      status: g.completed ? 'completed' : 'active',
      legacyStudyGoalId: g.id,
      createdAtMs: g.createdAtMs || now,
      updatedAtMs: now,
    });
    if (g.completedMinutes > 0) {
      initialSessions.push({
        id: cleanId(`legses_${g.id}`),
        subjectId: subId,
        subjectNameSnapshot: g.topicName.slice(0, 100),
        date: dateKey,
        startedAtMs: g.createdAtMs || now,
        endedAtMs: g.createdAtMs || now,
        durationMinutes: g.completedMinutes,
        mode: 'manual',
        note: 'Migrasi otomatis dari Study Tracker',
        xpAwarded: 0,
        coinsAwarded: 0,
        createdAtMs: now,
      });
    }
  });

  return {newSubjects, initialSessions};
}

// ---------- Personal JSON Backup & Restore ----------

export interface BindexelPersonalBackup {
  schema: 'bindexel-backup-v1';
  exportedAt: string;
  workspace: WorkspaceState;
  studyHub: StudyHubData;
}

export function createPersonalBackupJson(workspace: WorkspaceState, studyHub: StudyHubData): string {
  const payload: BindexelPersonalBackup = {
    schema: 'bindexel-backup-v1',
    exportedAt: new Date().toISOString(),
    workspace,
    studyHub,
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePersonalBackupJson(
  raw: string,
): {ok: true; backup: BindexelPersonalBackup} | {ok: false; error: string} {
  try {
    const parsed = JSON.parse(raw) as Partial<BindexelPersonalBackup>;
    if (!parsed || parsed.schema !== 'bindexel-backup-v1' || !parsed.workspace || !parsed.studyHub) {
      return {ok: false, error: 'File backup tidak dikenali atau bukan cadangan Bindexel v1.'};
    }
    if (!parsed.workspace.profile || typeof parsed.workspace.profile.nickname !== 'string') {
      return {ok: false, error: 'Data profil pada file backup tidak lengkap.'};
    }
    return {ok: true, backup: parsed as BindexelPersonalBackup};
  } catch {
    return {ok: false, error: 'File JSON rusak atau gagal dibaca.'};
  }
}

// ---------- Self-Service Permanent Account Data Wipe ----------

export async function deleteAllUserCloudData(uid: string): Promise<void> {
  const deleteSubcollection = async (colPath: string[]) => {
    const colRef = collection(db, colPath[0], ...colPath.slice(1));
    const snap = await getDocs(colRef);
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  };

  const mainCols = [
    'journalPages',
    'trackerLogs',
    'habits',
    'savingsGoals',
    'dreams',
    'studyGoals',
    'customRituals',
    'tilawahEntries',
    'inbox',
    'calendarEvents',
    'alarms',
    'financeTransactions',
    'financeBudgets',
  ];

  for (const col of mainCols) {
    try {
      await deleteSubcollection(['users', uid, col]);
    } catch {
      // continue wiping remaining collections
    }
  }
  for (const col of STUDY_SUBCOLLECTIONS) {
    try {
      await deleteSubcollection(['users', uid, 'private_data', 'hub', col]);
    } catch {
      // continue wiping remaining collections
    }
  }
  await deleteDoc(doc(db, 'users', uid));
  await clearOfflineQueue();
  clearLocalStudyHub();
}

export function subjectToFirestorePayload(s: StudySubject): Record<string, unknown> {
  return {
    name: s.name.slice(0, 100),
    category: s.category.slice(0, 50),
    color: s.color.slice(0, 24),
    targetMinutesPerWeek: Math.max(0, Math.min(10080, Math.round(s.targetMinutesPerWeek))),
    targetPassingScore: Math.max(0, Math.min(100, Math.round(s.targetPassingScore))),
    description: s.description.slice(0, 500),
    status: s.status,
    deletedAt: s.deletedAt,
    legacyStudyGoalId: s.legacyStudyGoalId,
    updatedAtMs: s.updatedAtMs,
  };
}

export function materialToFirestorePayload(m: StudyMaterial): Record<string, unknown> {
  return {
    subjectId: m.subjectId,
    title: m.title.slice(0, 160),
    notes: m.notes.slice(0, 30000),
    referenceUrl: sanitizeReferenceUrl(m.referenceUrl),
    mastery: m.mastery,
    targetDate: m.targetDate.slice(0, 20),
    reviewDate: m.reviewDate,
    reviewStage: m.reviewStage,
    priority: m.priority,
    deletedAt: m.deletedAt,
    updatedAtMs: m.updatedAtMs,
  };
}
