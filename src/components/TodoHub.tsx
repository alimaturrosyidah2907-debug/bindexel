import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckSquare,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {TodoItem, TodoLogEntry, TodoPriority} from '../types/pixelbind';
import {toDateKey} from '../utils/analytics';
import {audioEngine} from '../utils/audio';
import {InfoMicroPopover} from './InfoMicroPopover';

interface TodoHubProps {
  selectedDate: string;
  todos: TodoItem[];
  onUpsertTodo: (item: TodoItem) => void;
  onDeleteTodo: (id: string) => void;
  onAppendTodoLog: (log: TodoLogEntry) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
  onNotify?: (msg: string) => void;
}

const PRIORITY_META: Record<TodoPriority, {label: string; badge: string}> = {
  high: {label: 'Tinggi', badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900'},
  medium: {label: 'Sedang', badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'},
  low: {label: 'Rendah', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'},
};

function addDaysLocal(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  return toDateKey(dt);
}

export const TodoHub: React.FC<TodoHubProps> = ({
  selectedDate,
  todos,
  onUpsertTodo,
  onDeleteTodo,
  onAppendTodoLog,
  onSoftDeleteToast,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TodoPriority>('all');
  const [search, setSearch] = useState('');

  // Quick Add / Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Harian');
  const [priority, setPriority] = useState<TodoPriority>('medium');
  const [targetTime, setTargetTime] = useState('');
  const [note, setNote] = useState('');

  const todayKey = selectedDate || toDateKey();
  const yesterdayKey = addDaysLocal(todayKey, -1);
  const tomorrowKey = addDaysLocal(todayKey, 1);

  const dayTodos = useMemo(
    () => todos.filter((t) => !t.deletedAt && t.targetDate === todayKey),
    [todos, todayKey]
  );

  const yesterdayPending = useMemo(
    () => todos.filter((t) => !t.deletedAt && t.targetDate <= yesterdayKey && !t.completed),
    [todos, yesterdayKey]
  );

  const filteredTodos = useMemo(() => {
    const orderRank: Record<TodoPriority, number> = {high: 0, medium: 1, low: 2};
    return dayTodos
      .filter((t) => {
        if (statusFilter === 'pending' && t.completed) return false;
        if (statusFilter === 'done' && !t.completed) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (
          search.trim() &&
          !t.title.toLowerCase().includes(search.toLowerCase()) &&
          !t.category.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return orderRank[a.priority] - orderRank[b.priority];
      });
  }, [dayTodos, statusFilter, priorityFilter, search]);

  const doneCount = dayTodos.filter((t) => t.completed).length;
  const pct = dayTodos.length ? Math.round((doneCount / dayTodos.length) * 100) : 0;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Harian');
    setPriority('medium');
    setTargetTime('');
    setNote('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const now = Date.now();
    if (editingId) {
      const existing = todos.find((x) => x.id === editingId);
      if (existing) {
        onUpsertTodo({
          ...existing,
          title: clean,
          category: category.trim() || 'Harian',
          priority,
          targetTime: targetTime.trim() || undefined,
          note: note.trim() || undefined,
          updatedAtMs: now,
        });
        onNotify?.(`Tugas "${clean}" diperbarui.`);
      }
    } else {
      const newTodo: TodoItem = {
        id: `todo_${now}_${Math.random().toString(36).slice(2, 6)}`,
        targetDate: todayKey,
        title: clean,
        category: category.trim() || 'Harian',
        priority,
        targetTime: targetTime.trim() || undefined,
        note: note.trim() || undefined,
        completed: false,
        createdAtMs: now,
        updatedAtMs: now,
      };
      onUpsertTodo(newTodo);
      onAppendTodoLog({
        id: `tlog_${now}_${Math.random().toString(36).slice(2, 5)}`,
        todoId: newTodo.id,
        title: newTodo.title,
        category: newTodo.category,
        priority: newTodo.priority,
        action: 'created',
        taskDate: todayKey,
        loggedAtMs: now,
      });
      onNotify?.(`Tugas "${clean}" ditambahkan.`);
    }
    audioEngine.playClick();
    resetForm();
  };

  const handleToggleDone = (t: TodoItem) => {
    const now = Date.now();
    const nextDone = !t.completed;
    onUpsertTodo({
      ...t,
      completed: nextDone,
      completedAtMs: nextDone ? now : undefined,
      updatedAtMs: now,
    });
    onAppendTodoLog({
      id: `tlog_${now}_${Math.random().toString(36).slice(2, 5)}`,
      todoId: t.id,
      title: t.title,
      category: t.category,
      priority: t.priority,
      action: nextDone ? 'completed' : 'reopened',
      taskDate: todayKey,
      loggedAtMs: now,
    });
    audioEngine.playClick();
  };

  const handleMoveToTomorrow = (t: TodoItem) => {
    const now = Date.now();
    onUpsertTodo({...t, targetDate: tomorrowKey, updatedAtMs: now});
    onAppendTodoLog({
      id: `tlog_${now}_${Math.random().toString(36).slice(2, 5)}`,
      todoId: t.id,
      title: t.title,
      category: t.category,
      priority: t.priority,
      action: 'moved',
      taskDate: todayKey,
      loggedAtMs: now,
    });
    onNotify?.(`"${t.title}" digeser ke besok (${tomorrowKey}).`);
  };

  const handleBringToToday = (t: TodoItem) => {
    const now = Date.now();
    onUpsertTodo({...t, targetDate: todayKey, updatedAtMs: now});
    onNotify?.(`"${t.title}" dibawa ke hari ini.`);
  };

  return (
    <div className="space-y-5">
      {/* Header & Progress Bar */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
              Rencana Harian
            </p>
            <h1 className="font-editorial text-2xl font-bold mt-0.5 flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-[var(--primary)]" />
              To-Do List
              <InfoMicroPopover
                title="Rencana Harian"
                body="Tambahkan tugas harian, atur prioritas, dan geser tugas yang belum selesai ke besok dengan satu klik."
              />
            </h1>
          </div>
          <span className="text-xs font-mono-num px-3 py-1.5 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
            {doneCount}/{dayTodos.length} selesai ({pct}%) · {todayKey}
          </span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden">
          <div
            className="h-full bg-[var(--primary)] transition-all duration-300 rounded-full"
            style={{width: `${pct}%`}}
          />
        </div>
      </section>

      {/* Yesterday's Pending Banner */}
      {yesterdayPending.length > 0 && (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/75 dark:bg-amber-950/25 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-amber-900 dark:text-amber-200">
              Tugas Tertunda Sebelumnya ({yesterdayPending.length})
            </h2>
            <button
              type="button"
              onClick={() => yesterdayPending.forEach((t) => handleBringToToday(t))}
              className="px-3 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700"
            >
              Bawa Semua ke Hari Ini
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {yesterdayPending.slice(0, 6).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-card)] border border-amber-200/70 dark:border-amber-900/40 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold truncate">{t.title}</p>
                  <p className="text-[10px] font-mono-num text-[var(--text-muted)]">{t.targetDate}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleBringToToday(t)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] text-[11px] font-semibold shrink-0"
                >
                  <ArrowRight className="w-3 h-3" /> Bawa
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 text-xs">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tulis tugas baru hari ini..."
            className="lg:col-span-4 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Kategori / Tag"
            className="lg:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TodoPriority)}
            className="lg:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <option value="high">Prioritas Tinggi</option>
            <option value="medium">Prioritas Sedang</option>
            <option value="low">Prioritas Rendah</option>
          </select>
          <input
            type="time"
            value={targetTime}
            onChange={(e) => setTargetTime(e.target.value)}
            aria-label="Jam target opsional"
            className="lg:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num"
          />
          <button
            type="submit"
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white font-semibold hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            {editingId ? 'Simpan' : 'Tambah'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan singkat (opsional)..."
            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
          />
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs"
            >
              <X className="w-3.5 h-3.5" /> Batal Edit
            </button>
          )}
        </div>
      </form>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'Semua'],
              ['pending', 'Belum Selesai'],
              ['done', 'Selesai'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                statusFilter === id
                  ? 'bg-[var(--primary)] text-white'
                  : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {lbl}
            </button>
          ))}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TodoPriority)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
          >
            <option value="all">Semua Prioritas</option>
            <option value="high">Tinggi</option>
            <option value="medium">Sedang</option>
            <option value="low">Rendah</option>
          </select>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tugas..."
            className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs w-48"
          />
        </div>
      </div>

      {/* Responsive List: Table on Desktop, Cards on Mobile */}
      {filteredTodos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-10 text-center text-xs text-[var(--text-muted)]">
          Belum ada tugas yang cocok dengan filter ini.
        </div>
      ) : (
        <>
          <div className="hidden md:block rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-inset)] text-[var(--text-muted)]">
                <tr>
                  <th className="w-12 p-3 text-center">Cek</th>
                  <th className="p-3 text-left">Tugas</th>
                  <th className="p-3 text-left">Kategori</th>
                  <th className="p-3 text-left">Prioritas</th>
                  <th className="p-3 text-left">Jam</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredTodos.map((t) => (
                  <tr key={t.id} className="border-t border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]">
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleDone(t)}
                        aria-label={`Tandai ${t.title}`}
                        className={`w-6 h-6 rounded-md border inline-flex items-center justify-center ${
                          t.completed
                            ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                        }`}
                      >
                        {t.completed && <Check className="w-3.5 h-3.5" />}
                      </button>
                    </td>
                    <td className="p-3">
                      <p className={`font-semibold ${t.completed ? 'line-through opacity-60' : ''}`}>
                        {t.title}
                      </p>
                      {t.note && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{t.note}</p>}
                    </td>
                    <td className="p-3 text-[var(--text-muted)]">{t.category}</td>
                    <td className="p-3">
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${PRIORITY_META[t.priority].badge}`}>
                        {PRIORITY_META[t.priority].label}
                      </span>
                    </td>
                    <td className="p-3 font-mono-num text-[var(--text-muted)]">{t.targetTime || '—'}</td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveToTomorrow(t)}
                          title="Geser ke Besok"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(t.id);
                            setTitle(t.title);
                            setCategory(t.category);
                            setPriority(t.priority);
                            setTargetTime(t.targetTime || '');
                            setNote(t.note || '');
                          }}
                          aria-label={`Edit ${t.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTodo(t.id);
                            onSoftDeleteToast(`"${t.title}" dihapus`, () =>
                              onUpsertTodo({...t, deletedAt: undefined, updatedAtMs: Date.now()})
                            );
                          }}
                          aria-label={`Hapus ${t.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-2.5">
            {filteredTodos.map((t) => (
              <div
                key={t.id}
                className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleDone(t)}
                    className={`w-6 h-6 mt-0.5 rounded-md border flex items-center justify-center shrink-0 ${
                      t.completed
                        ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    {t.completed && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold ${t.completed ? 'line-through opacity-60' : ''}`}>
                      {t.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {t.category}
                      {t.targetTime ? ` · ${t.targetTime}` : ''}
                    </p>
                    {t.note && <p className="text-xs text-[var(--text-muted)] mt-1">{t.note}</p>}
                  </div>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${PRIORITY_META[t.priority].badge}`}>
                    {PRIORITY_META[t.priority].label}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => handleMoveToTomorrow(t)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-medium"
                  >
                    <CalendarClock className="w-3 h-3" /> Besok
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(t.id);
                      setTitle(t.title);
                      setCategory(t.category);
                      setPriority(t.priority);
                      setTargetTime(t.targetTime || '');
                      setNote(t.note || '');
                    }}
                    className="p-1.5 text-[var(--text-muted)]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTodo(t.id);
                      onSoftDeleteToast(`"${t.title}" dihapus`, () =>
                        onUpsertTodo({...t, deletedAt: undefined, updatedAtMs: Date.now()})
                      );
                    }}
                    className="p-1.5 text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
