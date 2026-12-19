import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import type {
  SpiritualChecklistItem,
  SpiritualLogRecord,
  StepLogEntry,
  StudyPlan,
  TodoItem,
  TodoLogEntry,
} from '../types/pixelbind';

export interface ExtraPrivateData {
  spiritualItems: SpiritualChecklistItem[];
  spiritualLogs: SpiritualLogRecord[];
  todos: TodoItem[];
  todoLogs: TodoLogEntry[];
  stepLogs: StepLogEntry[];
  studyPlans: StudyPlan[];
}

export const EMPTY_EXTRA_PRIVATE: ExtraPrivateData = {
  spiritualItems: [],
  spiritualLogs: [],
  todos: [],
  todoLogs: [],
  stepLogs: [],
  studyPlans: [],
};

const STORAGE_KEY = 'bindexel_extra_private_v1';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function loadLocalExtraPrivate(): ExtraPrivateData {
  if (typeof window === 'undefined') return EMPTY_EXTRA_PRIVATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_EXTRA_PRIVATE;
    const parsed = JSON.parse(raw) as Partial<ExtraPrivateData>;
    return {
      spiritualItems: Array.isArray(parsed.spiritualItems) ? parsed.spiritualItems : [],
      spiritualLogs: Array.isArray(parsed.spiritualLogs) ? parsed.spiritualLogs : [],
      todos: Array.isArray(parsed.todos) ? parsed.todos : [],
      todoLogs: Array.isArray(parsed.todoLogs) ? parsed.todoLogs : [],
      stepLogs: Array.isArray(parsed.stepLogs) ? parsed.stepLogs : [],
      studyPlans: Array.isArray(parsed.studyPlans) ? parsed.studyPlans : [],
    };
  } catch {
    return EMPTY_EXTRA_PRIVATE;
  }
}

export function saveLocalExtraPrivate(data: ExtraPrivateData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('localStorage extra private save warning:', err);
  }
}

export function clearLocalExtraPrivate(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

async function readCol<T>(uid: string, subcol: string, maxDocs = 200): Promise<T[]> {
  const path = `users/${uid}/private_data/hub/${subcol}`;
  try {
    const q = query(collection(db, 'users', uid, 'private_data', 'hub', subcol), limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({id: d.id, ...(d.data() as Record<string, unknown>)}) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function loadCloudExtraPrivate(uid: string): Promise<ExtraPrivateData> {
  const [spiritualItems, spiritualLogs, todos, todoLogs, stepLogs, studyPlans] = await Promise.all([
    readCol<SpiritualChecklistItem>(uid, 'spiritual_checklist_items', 120),
    readCol<SpiritualLogRecord>(uid, 'spiritual_logs', 180),
    readCol<TodoItem>(uid, 'todos', 250),
    readCol<TodoLogEntry>(uid, 'todo_logs', 250),
    readCol<StepLogEntry>(uid, 'step_logs', 180),
    readCol<StudyPlan>(uid, 'study_plans', 40),
  ]);
  const data: ExtraPrivateData = {
    spiritualItems,
    spiritualLogs,
    todos,
    todoLogs,
    stepLogs,
    studyPlans,
  };
  saveLocalExtraPrivate(data);
  return data;
}

export async function upsertExtraDoc(
  uid: string,
  subcol:
    | 'spiritual_checklist_items'
    | 'spiritual_logs'
    | 'todos'
    | 'todo_logs'
    | 'step_logs'
    | 'study_plans',
  docId: string,
  payload: Record<string, unknown>,
  options: {hasCreatedAt?: boolean; isUpdate?: boolean} = {}
): Promise<void> {
  const id = sanitizeId(docId);
  if (!uid || !id) return;
  const path = `users/${uid}/private_data/hub/${subcol}/${id}`;
  try {
    const body = stripUndefined({
      ...payload,
      uid,
      ...(options.hasCreatedAt !== false && !options.isUpdate ? {createdAt: serverTimestamp()} : {}),
      ...(subcol !== 'todo_logs' ? {updatedAt: serverTimestamp()} : {}),
    });
    await setDoc(doc(db, 'users', uid, 'private_data', 'hub', subcol, id), body, {merge: true});
  } catch (err) {
    handleFirestoreError(err, options.isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExtraDoc(
  uid: string,
  subcol:
    | 'spiritual_checklist_items'
    | 'spiritual_logs'
    | 'todos'
    | 'todo_logs'
    | 'step_logs'
    | 'study_plans',
  docId: string
): Promise<void> {
  const id = sanitizeId(docId);
  if (!uid || !id) return;
  const path = `users/${uid}/private_data/hub/${subcol}/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'private_data', 'hub', subcol, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
