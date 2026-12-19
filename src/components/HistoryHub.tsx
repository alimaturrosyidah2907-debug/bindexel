import React, {useMemo, useState} from 'react';
import {
  Activity,
  BookOpen,
  CheckSquare,
  GraduationCap,
  History as HistoryIcon,
  Lock,
  MoonStar,
  Search,
  Trophy,
  Wallet,
} from 'lucide-react';
import type {
  SpiritualLogRecord,
  StepLogEntry,
  TodoLogEntry,
  WorkspaceState,
} from '../types/pixelbind';
import type {StudyHubData} from '../types/study';
import {toDateKey} from '../utils/analytics';
import {InfoMicroPopover} from './InfoMicroPopover';

interface HistoryHubProps {
  workspace: WorkspaceState;
  studyHub: StudyHubData;
  todoLogs: TodoLogEntry[];
  spiritualLogs: SpiritualLogRecord[];
  stepLogs: StepLogEntry[];
}

type HistoryTab =
  | 'todos'
  | 'spiritual'
  | 'scrapbook'
  | 'trackers'
  | 'finance'
  | 'study'
  | 'league';

type DateRangePreset = 'today' | '7d' | 'month' | 'all';

const TABS: Array<{id: HistoryTab; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'todos', label: 'To-Do List', icon: CheckSquare},
  {id: 'spiritual', label: 'Spiritual & Ibadah', icon: MoonStar},
  {id: 'scrapbook', label: 'Scrapbook & Jurnal', icon: BookOpen},
  {id: 'trackers', label: 'Trackers', icon: Activity},
  {id: 'finance', label: 'Keuangan', icon: Wallet},
  {id: 'study', label: 'Belajar', icon: GraduationCap},
  {id: 'league', label: 'Liga, Streak & Koin', icon: Trophy},
];

function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toDateKey(new Date(y, (m || 1) - 1, (d || 1) + delta));
}

export const HistoryHub: React.FC<HistoryHubProps> = ({
  workspace,
  studyHub,
  todoLogs,
  spiritualLogs,
  stepLogs,
}) => {
  const [activeTab, setActiveTab] = useState<HistoryTab>('todos');
  const [range, setRange] = useState<DateRangePreset>('month');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(20);
  const [spSubTab, setSpSubTab] = useState<'checklist' | 'tilawah' | 'ritual' | 'uzur'>('checklist');
  const [trackerSub, setTrackerSub] = useState<'all' | 'steps' | 'water' | 'sleep' | 'mood'>('all');

  const today = toDateKey();
  const minDate = useMemo(() => {
    if (range === 'today') return today;
    if (range === '7d') return addDays(today, -6);
    if (range === 'month') return `${today.slice(0, 7)}-01`;
    return '0000-01-01';
  }, [range, today]);

  const matchesDate = (dateKey?: string) => !dateKey || dateKey >= minDate;
  const matchesQuery = (text: string) =>
    !search.trim() || text.toLowerCase().includes(search.toLowerCase());

  const filteredTodoLogs = useMemo(
    () =>
      todoLogs
        .filter((l) => matchesDate(l.taskDate) && matchesQuery(`${l.title} ${l.category} ${l.action}`))
        .sort((a, b) => b.loggedAtMs - a.loggedAtMs),
    [todoLogs, minDate, search]
  );

  const filteredSpiritualLogs = useMemo(
    () =>
      spiritualLogs
        .filter((l) => matchesDate(l.date) && matchesQuery(`${l.date} ${l.completedLabels.join(' ')}`))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [spiritualLogs, minDate, search]
  );

  const filteredTilawah = useMemo(
    () =>
      (workspace.tilawahEntries || [])
        .filter((e) => matchesDate(e.date) && matchesQuery(`${e.surah} ${e.note || ''}`))
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [workspace.tilawahEntries, minDate, search]
  );

  const filteredJournalMeta = useMemo(
    () =>
      workspace.journalPages
        .filter((p) => !p.deletedAt && matchesDate(p.date) && matchesQuery(`${p.title} ${p.template} ${p.hashtags.join(' ')}`))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [workspace.journalPages, minDate, search]
  );

  const filteredTrackerDates = useMemo(() => {
    const allLogs = Object.values(workspace.logs)
      .filter((l) => matchesDate(l.date) && matchesQuery(`${l.date} ${l.workoutNote || ''} ${l.anxietyNote || ''} ${l.affirmation || ''}`))
      .sort((a, b) => b.date.localeCompare(a.date));
    return allLogs.filter((l) => {
      if (trackerSub === 'steps') return (l.steps || 0) > 0;
      if (trackerSub === 'water') return (l.veggieServes || 0) > 0;
      if (trackerSub === 'sleep') return (l.sleepHours || 0) > 0;
      if (trackerSub === 'mood') return Boolean(l.mood);
      return true;
    });
  }, [workspace.logs, trackerSub, minDate, search]);

  const filteredFinance = useMemo(
    () =>
      (workspace.financeTransactions || [])
        .filter((f) => !f.deletedAt && matchesDate(f.date) && matchesQuery(`${f.title} ${f.category} ${f.wallet}`))
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [workspace.financeTransactions, minDate, search]
  );

  const filteredStudy = useMemo(() => {
    const subjMap = new Map(studyHub.subjects.map((s) => [s.id, s.name]));
    return studyHub.sessions
      .filter((s) => matchesDate(s.date) && matchesQuery(`${subjMap.get(s.subjectId) || s.subjectNameSnapshot || ''} ${s.note || ''}`))
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .map((s) => ({...s, subjectName: subjMap.get(s.subjectId) || s.subjectNameSnapshot || '(Pelajaran Diarsipkan)'}));
  }, [studyHub, minDate, search]);

  const inboxHistory = useMemo(
    () =>
      workspace.inbox
        .filter((m) => matchesQuery(`${m.title} ${m.body}`))
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [workspace.inbox, search]
  );

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
              Arsip Terpisah per Fitur
            </p>
            <h1 className="font-editorial text-2xl font-bold mt-0.5 flex items-center gap-2">
              <HistoryIcon className="w-5 h-5 text-[var(--primary)]" />
              Riwayat Aktivitas
              <InfoMicroPopover
                title="Arsip Privat"
                body="Semua riwayat dipisahkan per kategori agar mudah dicari. Isi jurnal curhat terkunci tidak pernah ditampilkan."
              />
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={range}
              onChange={(e) => {
                setRange(e.target.value as DateRangePreset);
                setLimit(20);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="today">Hari Ini</option>
              <option value="7d">7 Hari Terakhir</option>
              <option value="month">Bulan Ini</option>
              <option value="all">Semua Waktu</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari riwayat..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs w-40 sm:w-48"
              />
            </div>
          </div>
        </div>

        {/* 7 Separate Category Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {TABS.map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setLimit(20);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                activeTab === id
                  ? 'bg-[var(--primary)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Active Category Panel */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-4">
        {activeTab === 'todos' && (
          <div className="space-y-2.5">
            {filteredTodoLogs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-8">Belum ada log aktivitas To-Do List pada rentang ini.</p>
            ) : (
              filteredTodoLogs.slice(0, limit).map((l) => (
                <div key={l.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold">{l.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                      {l.taskDate} · {l.category} · prioritas {l.priority}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--primary-soft)] text-[var(--primary)] text-[10px] font-bold uppercase">
                    {l.action === 'completed' ? 'Selesai' : l.action === 'moved' ? 'Digeser' : l.action === 'reopened' ? 'Dibuka Ulang' : 'Dibuat'}
                  </span>
                </div>
              ))
            )}
            {filteredTodoLogs.length > limit && (
              <button type="button" onClick={() => setLimit((n) => n + 20)} className="w-full py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold">
                Muat Lebih Banyak
              </button>
            )}
          </div>
        )}

        {activeTab === 'spiritual' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['checklist', 'Checklist Ibadah'],
                  ['tilawah', 'Tilawah'],
                  ['ritual', 'Ritual Kustom'],
                  ['uzur', 'Log Uzur'],
                ] as const
              ).map(([sid, lbl]) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => setSpSubTab(sid)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${
                    spSubTab === sid ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/40' : 'border border-[var(--border-subtle)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {spSubTab === 'checklist' && (
              <div className="space-y-2">
                {filteredSpiritualLogs.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada riwayat checklist ibadah.</p>
                ) : (
                  filteredSpiritualLogs.slice(0, limit).map((r) => (
                    <div key={r.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num font-bold">{r.date}</span>
                        <span className="font-mono-num text-[var(--primary)] font-semibold">
                          {r.completedIds.length}/{r.totalActiveCount} selesai
                        </span>
                      </div>
                      {r.completedLabels.length > 0 && (
                        <p className="text-[11px] text-[var(--text-muted)] mt-1">{r.completedLabels.join(', ')}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {spSubTab === 'tilawah' && (
              <div className="space-y-2">
                {filteredTilawah.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada riwayat tilawah tersimpan.</p>
                ) : (
                  filteredTilawah.slice(0, limit).map((t) => (
                    <div key={t.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold">QS. {t.surah} ({t.ayahStart}-{t.ayahEnd})</p>
                        <p className="text-[11px] text-[var(--text-muted)] font-mono-num">{t.date} · Juz {t.juz}</p>
                      </div>
                      <span className="font-mono-num font-bold text-[var(--primary)]">{t.pages} lbr</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {spSubTab === 'ritual' && (
              <div className="space-y-2">
                {workspace.customRituals.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada ritual kustom.</p>
                ) : (
                  workspace.customRituals.map((r) => (
                    <div key={r.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs flex justify-between">
                      <span className="font-semibold">{r.title}</span>
                      <span className="font-mono-num text-[var(--text-muted)]">{r.completedDates.length} hari tercatat</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {spSubTab === 'uzur' && (
              <div className="space-y-2">
                {Object.values(workspace.logs).filter((l) => l.uzurMode && matchesDate(l.date)).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-6 text-center">Tidak ada catatan Mode Uzur pada rentang ini.</p>
                ) : (
                  Object.values(workspace.logs)
                    .filter((l) => l.uzurMode && matchesDate(l.date))
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .map((l) => (
                      <div key={l.date} className="p-3 rounded-xl border border-pink-200 dark:border-rose-900 bg-pink-50/60 dark:bg-rose-950/20 text-xs flex justify-between">
                        <span className="font-mono-num font-bold">{l.date}</span>
                        <span>Mode Uzur Aktif (streak terjaga)</span>
                      </div>
                    ))
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'scrapbook' && (
          <div className="space-y-2">
            <p className="text-[11px] text-[var(--text-muted)]">
              Demi privasi, hanya metadata halaman yang ditampilkan di sini (isi curhat terkunci tidak pernah dibuka).
            </p>
            {filteredJournalMeta.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada halaman scrapbook pada rentang ini.</p>
            ) : (
              filteredJournalMeta.slice(0, limit).map((p) => (
                <div key={p.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold flex items-center gap-1.5 truncate">
                      {p.isSecretLocked && <Lock className="w-3 h-3 text-[var(--primary)] shrink-0" />}
                      {p.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                      {p.date} · {p.template} · {p.paperTexture}
                    </p>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">{p.hashtags.join(' ')}</span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'trackers' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'Semua'],
                  ['steps', 'Langkah'],
                  ['water', 'Sayur'],
                  ['sleep', 'Tidur'],
                  ['mood', 'Mood'],
                ] as const
              ).map(([sid, lbl]) => (
                <button
                  key={sid}
                  type="button"
                  onClick={() => setTrackerSub(sid)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium ${
                    trackerSub === sid ? 'bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/40' : 'border border-[var(--border-subtle)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {filteredTrackerDates.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada catatan tracker pada rentang ini.</p>
            ) : (
              filteredTrackerDates.slice(0, limit).map((l) => {
                const sLog = stepLogs.find((x) => x.date === l.date);
                return (
                  <div key={l.date} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-num font-bold">{l.date}</span>
                    <div className="flex flex-wrap gap-3 text-[11px] font-mono-num text-[var(--text-muted)]">
                      <span>Langkah: {Math.max(l.steps || 0, sLog?.steps || 0)}</span>
                      <span>Sayur: {l.veggieServes || 0} prs</span>
                      <span>Tidur: {l.sleepHours || 0} jam</span>
                      <span>Mood: {l.mood || '-'}/5</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'finance' && (
          <div className="space-y-2">
            {filteredFinance.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada transaksi keuangan pada rentang ini.</p>
            ) : (
              filteredFinance.slice(0, limit).map((f) => (
                <div key={f.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold">{f.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                      {f.date} · {f.category} · {f.wallet}
                    </p>
                  </div>
                  <span className={`font-mono-num font-bold ${f.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {f.type === 'income' ? '+' : '-'}Rp {f.amount.toLocaleString('id-ID')}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'study' && (
          <div className="space-y-2">
            {filteredStudy.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Belum ada sesi belajar tercatat pada rentang ini.</p>
            ) : (
              filteredStudy.slice(0, limit).map((s) => (
                <div key={s.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold">{s.subjectName}</p>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                      {s.date} · {s.mode || 'Fokus'} {s.note ? `· ${s.note}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-num font-bold text-[var(--primary)]">{s.durationMinutes} mnt</span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'league' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-[var(--primary-soft)] text-center">
                <p className="text-[11px] text-[var(--text-muted)] font-semibold">Streak Aktif</p>
                <p className="text-2xl font-bold font-mono-num text-[var(--primary)] mt-1">{workspace.profile.streakCount} Hari</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center">
                <p className="text-[11px] text-[var(--text-muted)] font-semibold">XP Mingguan</p>
                <p className="text-2xl font-bold font-mono-num mt-1">{workspace.profile.weeklyXP}</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center">
                <p className="text-[11px] text-[var(--text-muted)] font-semibold">Spark Coins</p>
                <p className="text-2xl font-bold font-mono-num mt-1">{workspace.profile.sparkCoins}</p>
              </div>
            </div>
            <div className="space-y-2">
              {inboxHistory.slice(0, limit).map((m) => (
                <div key={m.id} className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
                  <p className="font-semibold">{m.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{m.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
