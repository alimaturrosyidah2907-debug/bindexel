import React, {useMemo, useState} from 'react';
import {
  AlarmClock,
  ArrowUpRight,
  Bell,
  BellRing,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Link2,
  Plus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AlarmItem,
  AlarmSoundType,
  CalendarEvent,
  LinkedModuleId,
  MainTabId,
  WorkspaceState,
} from '../types/pixelbind';
import {getEventsForDate, toDateKey} from '../utils/analytics';
import {audioEngine} from '../utils/audio';
import {ModuleIcon} from './ModuleIcon';

interface CalendarAlarmHubProps {
  workspace: WorkspaceState;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onSetCalendarEvents: (events: CalendarEvent[]) => void;
  onSetAlarms: (alarms: AlarmItem[]) => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onNavigateModule: (tab: MainTabId) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
  onNotify: (msg: string) => void;
  onTestTopNotification?: () => void;
  prefillModule?: LinkedModuleId | null;
  prefillLabel?: string | null;
}

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MODULE_LABELS: Record<LinkedModuleId, string> = {
  dashboard: 'Dashboard Analitik',
  calendar: 'Kalender & Alarm',
  todos: 'To-Do List',
  trackers: 'Trackers & Habit',
  study: 'Ruang Belajar',
  finance: 'Manajemen Keuangan',
  scrapbook: 'Scrapbook Jurnal',
  spiritual: 'Ibadah & Spiritual',
  self_discovery: 'Kenali Diri & Dream Board',
};

const CATEGORY_META: Record<
  CalendarEvent['category'],
  {label: string; dotClass: string; badgeClass: string}
> = {
  reminder: {
    label: 'Pengingat',
    dotClass: 'bg-blue-500',
    badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  },
  habit: {
    label: 'Habit',
    dotClass: 'bg-sky-500',
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  study: {
    label: 'Study',
    dotClass: 'bg-indigo-500',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  spiritual: {
    label: 'Spiritual',
    dotClass: 'bg-teal-500',
    badgeClass: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
  },
  dream: {
    label: 'Impian',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
  savings: {
    label: 'Tabungan',
    dotClass: 'bg-emerald-500',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
};

export const CalendarAlarmHub: React.FC<CalendarAlarmHubProps> = ({
  workspace,
  selectedDate,
  onSelectDate,
  onSetCalendarEvents,
  onSetAlarms,
  onUpdateProfile,
  onNavigateModule,
  onSoftDeleteToast,
  onNotify,
  onTestTopNotification,
  prefillModule,
  prefillLabel,
}) => {
  const initialDateObj = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return new Date(y || new Date().getFullYear(), (m || 1) - 1, 1);
  }, [selectedDate]);

  const [viewYear, setViewYear] = useState(initialDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDateObj.getMonth());

  // Notification permission state
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  // Calendar Event Form State (Create + Edit)
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(selectedDate);
  const [evTime, setEvTime] = useState('09:00');
  const [evCategory, setEvCategory] = useState<CalendarEvent['category']>('reminder');
  const [evLinkedModule, setEvLinkedModule] = useState<LinkedModuleId>(prefillModule || 'trackers');
  const [evLinkedItemId, setEvLinkedItemId] = useState('');
  const [evReminderBefore, setEvReminderBefore] = useState<number>(0);
  const [evNote, setEvNote] = useState('');

  // Alarm Form State (Create + Edit)
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [alLabel, setAlLabel] = useState(prefillLabel || '');
  const [alTime, setAlTime] = useState('07:00');
  const [alDays, setAlDays] = useState<number[]>([]);
  const [alOneTimeDate, setAlOneTimeDate] = useState('');
  const [alSound, setAlSound] = useState<AlarmSoundType>('chime');
  const [alLinkedModule, setAlLinkedModule] = useState<LinkedModuleId>(prefillModule || 'trackers');
  const [alLinkedItemId, setAlLinkedItemId] = useState('');

  // Linkable items collected from all workspace modules
  const linkableOptions = useMemo(() => {
    const items: Array<{id: string; label: string; module: LinkedModuleId}> = [];
    workspace.habits
      .filter((h) => !h.deletedAt)
      .forEach((h) => items.push({id: h.id, label: `Habit: ${h.habitName}`, module: 'trackers'}));
    workspace.studyGoals
      .filter((s) => !s.deletedAt)
      .forEach((s) => items.push({id: s.id, label: `Study: ${s.topicName}`, module: 'trackers'}));
    workspace.savingsGoals
      .filter((g) => !g.deletedAt)
      .forEach((g) => items.push({id: g.id, label: `Tabungan: ${g.goalName}`, module: 'trackers'}));
    workspace.dreams
      .filter((d) => !d.deletedAt)
      .forEach((d) => items.push({id: d.id, label: `Impian: ${d.dreamTitle}`, module: 'self_discovery'}));
    workspace.customRituals.forEach((r) =>
      items.push({id: r.id, label: `Ibadah: ${r.title}`, module: 'spiritual'})
    );
    workspace.journalPages
      .filter((p) => !p.deletedAt)
      .slice(0, 10)
      .forEach((p) => items.push({id: p.id, label: `Jurnal: ${p.title}`, module: 'scrapbook'}));
    return items;
  }, [workspace]);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{dateKey: string; dayNum: number} | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dk = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({dateKey: dk, dayNum: d});
    }
    return cells;
  }, [viewYear, viewMonth]);

  const todayKey = toDateKey();
  const selectedEvents = useMemo(
    () => getEventsForDate(workspace.calendarEvents, selectedDate),
    [workspace.calendarEvents, selectedDate]
  );

  // Connected activity on selected date
  const selectedConnectedData = useMemo(() => {
    const log = workspace.logs[selectedDate];
    const doneHabits = workspace.habits.filter(
      (h) => !h.deletedAt && h.completedDates.includes(selectedDate)
    );
    const matchingDreams = workspace.dreams.filter(
      (d) => !d.deletedAt && d.targetDate === selectedDate
    );
    const matchingPages = workspace.journalPages.filter(
      (p) => !p.deletedAt && p.date === selectedDate
    );
    return {log, doneHabits, matchingDreams, matchingPages};
  }, [workspace, selectedDate]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    const tk = toDateKey(now);
    onSelectDate(tk);
    setEvDate(tk);
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify('Browser tidak mendukung Notification API.');
      return;
    }
    const res = await Notification.requestPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      onNotify('Notifikasi browser aktif! Alarm & pengingat akan muncul tepat waktu.');
    } else {
      onNotify('Notifikasi browser belum diizinkan — alarm tetap berbunyi di dalam aplikasi.');
    }
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvTitle('');
    setEvDate(selectedDate);
    setEvTime('09:00');
    setEvCategory('reminder');
    setEvLinkedModule('trackers');
    setEvLinkedItemId('');
    setEvReminderBefore(0);
    setEvNote('');
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    const chosenLink = linkableOptions.find((o) => o.id === evLinkedItemId);

    if (editingEventId) {
      onSetCalendarEvents(
        workspace.calendarEvents.map((ev) =>
          ev.id === editingEventId
            ? {
                ...ev,
                title: evTitle.trim(),
                date: evDate || selectedDate,
                time: evTime || undefined,
                category: evCategory,
                linkedModule: chosenLink ? chosenLink.module : evLinkedModule,
                linkedItemId: chosenLink?.id,
                linkedLabel: chosenLink?.label,
                reminderMinutesBefore: evReminderBefore,
                note: evNote.trim() || undefined,
              }
            : ev
        )
      );
      onNotify('Agenda kalender diperbarui!');
    } else {
      const created: CalendarEvent = {
        id: `evt_${Date.now()}`,
        title: evTitle.trim(),
        date: evDate || selectedDate,
        time: evTime || undefined,
        category: evCategory,
        linkedModule: chosenLink ? chosenLink.module : evLinkedModule,
        linkedItemId: chosenLink?.id,
        linkedLabel: chosenLink?.label,
        reminderMinutesBefore: evReminderBefore,
        note: evNote.trim() || undefined,
        completed: false,
        createdAtMs: Date.now(),
      };
      onSetCalendarEvents([...workspace.calendarEvents, created]);
      onSelectDate(created.date);
      audioEngine.playClick();
      onNotify('Agenda & pengingat kalender ditambahkan!');
    }
    resetEventForm();
  };

  const startEditEvent = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvDate(ev.date);
    setEvTime(ev.time || '09:00');
    setEvCategory(ev.category);
    setEvLinkedModule(ev.linkedModule || 'trackers');
    setEvLinkedItemId(ev.linkedItemId || '');
    setEvReminderBefore(ev.reminderMinutesBefore ?? 0);
    setEvNote(ev.note || '');
  };

  const deleteEvent = (id: string) => {
    const prev = workspace.calendarEvents;
    onSetCalendarEvents(prev.filter((ev) => ev.id !== id));
    if (editingEventId === id) resetEventForm();
    onSoftDeleteToast('Agenda kalender dihapus', () => onSetCalendarEvents(prev));
  };

  const resetAlarmForm = () => {
    setEditingAlarmId(null);
    setAlLabel('');
    setAlTime('07:00');
    setAlDays([]);
    setAlOneTimeDate('');
    setAlSound('chime');
    setAlLinkedModule('trackers');
    setAlLinkedItemId('');
  };

  const handleSaveAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alLabel.trim() || !alTime) return;
    const chosenLink = linkableOptions.find((o) => o.id === alLinkedItemId);

    if (editingAlarmId) {
      onSetAlarms(
        workspace.alarms.map((a) =>
          a.id === editingAlarmId
            ? {
                ...a,
                label: alLabel.trim(),
                time: alTime,
                daysOfWeek: alDays,
                date: alOneTimeDate || undefined,
                soundType: alSound,
                linkedModule: chosenLink ? chosenLink.module : alLinkedModule,
                linkedItemId: chosenLink?.id,
                linkedLabel: chosenLink?.label,
              }
            : a
        )
      );
      onNotify('Pengaturan alarm diperbarui!');
    } else {
      const created: AlarmItem = {
        id: `alm_${Date.now()}`,
        label: alLabel.trim(),
        time: alTime,
        daysOfWeek: alDays,
        date: alOneTimeDate || undefined,
        enabled: true,
        soundType: alSound,
        linkedModule: chosenLink ? chosenLink.module : alLinkedModule,
        linkedItemId: chosenLink?.id,
        linkedLabel: chosenLink?.label,
        createdAtMs: Date.now(),
      };
      onSetAlarms([...workspace.alarms, created]);
      audioEngine.playClick();
      onNotify(`Alarm "${created.label}" pukul ${created.time} diaktifkan!`);
    }
    resetAlarmForm();
  };

  const startEditAlarm = (a: AlarmItem) => {
    setEditingAlarmId(a.id);
    setAlLabel(a.label);
    setAlTime(a.time);
    setAlDays(a.daysOfWeek || []);
    setAlOneTimeDate(a.date || '');
    setAlSound(a.soundType);
    setAlLinkedModule(a.linkedModule);
    setAlLinkedItemId(a.linkedItemId || '');
  };

  const deleteAlarm = (id: string) => {
    const prev = workspace.alarms;
    onSetAlarms(prev.filter((a) => a.id !== id));
    if (editingAlarmId === id) resetAlarmForm();
    onSoftDeleteToast('Alarm dihapus', () => onSetAlarms(prev));
  };

  const toggleAlarmDay = (dayIdx: number) => {
    setAlDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort()
    );
  };

  const upcomingEvents = useMemo(
    () =>
      workspace.calendarEvents
        .filter((ev) => ev.date >= todayKey && !ev.completed)
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
        .slice(0, 6),
    [workspace.calendarEvents, todayKey]
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[var(--primary)]">
            Pusat Jadwal, Pengingat &amp; Alarm Terhubung
          </p>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
            Kalender &amp; Alarm Bindexel
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Setiap jadwal dan alarm dapat ditautkan langsung ke Habit, Target Belajar, Ibadah, Jurnal, atau Dream Board.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleJumpToday}
            className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold hover:border-[var(--primary)]"
          >
            Hari Ini ({todayKey})
          </button>
          {onTestTopNotification && (
            <button
              type="button"
              onClick={onTestTopNotification}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold hover:border-[var(--primary)]"
            >
              <Bell className="w-3.5 h-3.5 text-[var(--primary)]" />
              Tes Notif Atas
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleRequestNotificationPermission()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold ${
              notifPermission === 'granted'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            {notifPermission === 'granted'
              ? 'Notifikasi Bawaan Aktif'
              : 'Aktifkan Notifikasi Bawaan'}
          </button>
        </div>
      </section>

      {/* Daily Journaling Reminder Bar */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold">Pengingat Journaling Harian Otomatis</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Mengirim notifikasi bawaan perangkat &amp; banner pengingat di bagian atas layar setiap hari agar konsisten mengisi jurnal &amp; tracker.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <input
            type="time"
            aria-label="Jam pengingat journaling harian"
            value={workspace.profile.journalReminderTime || '20:30'}
            onChange={(e) => onUpdateProfile({journalReminderTime: e.target.value})}
            className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
          />
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(workspace.profile.journalReminderEnabled)}
            onClick={() => {
              const next = !workspace.profile.journalReminderEnabled;
              onUpdateProfile({
                journalReminderEnabled: next,
                journalReminderTime: workspace.profile.journalReminderTime || '20:30',
              });
              onNotify(
                next
                  ? `Pengingat Journaling harian aktif setiap pukul ${workspace.profile.journalReminderTime || '20:30'}`
                  : 'Pengingat Journaling harian dimatikan'
              );
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              workspace.profile.journalReminderEnabled
                ? 'bg-[var(--primary)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
            }`}
          >
            {workspace.profile.journalReminderEnabled ? 'Pengingat Aktif' : 'Aktifkan'}
          </button>
        </div>
      </section>

      {/* Main Split: Interactive Monthly Calendar + Selected Date Drawer */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Monthly Calendar Grid */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-editorial font-bold">
              {MONTH_NAMES_ID[viewMonth]} {viewYear}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Bulan sebelumnya"
                className="p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Bulan berikutnya"
                className="p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[var(--text-muted)]">
            {DAY_NAMES.map((dn) => (
              <div key={dn} className="py-1">
                {dn}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-16 sm:h-20 rounded-xl opacity-0" />;
              }
              const {dateKey, dayNum} = cell;
              const dayEvents = workspace.calendarEvents.filter((ev) => ev.date === dateKey);
              const hasLog = Boolean(workspace.logs[dateKey]);
              const hasHabit = workspace.habits.some(
                (h) => !h.deletedAt && h.completedDates.includes(dateKey)
              );
              const hasDream = workspace.dreams.some(
                (d) => !d.deletedAt && d.targetDate === dateKey
              );
              const isSelected = dateKey === selectedDate;
              const isToday = dateKey === todayKey;

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => {
                    onSelectDate(dateKey);
                    setEvDate(dateKey);
                  }}
                  aria-label={`Pilih tanggal ${dateKey}`}
                  className={`h-16 sm:h-20 p-1.5 rounded-xl border flex flex-col justify-between text-left transition-all ${
                    isSelected
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] ring-2 ring-[var(--primary)]/20'
                      : isToday
                        ? 'border-sky-400 bg-sky-50/60 dark:bg-sky-950/20'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--primary)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-mono-num font-semibold ${
                        isSelected || isToday ? 'text-[var(--primary)]' : ''
                      }`}
                    >
                      {dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="text-[10px] font-mono-num font-bold text-[var(--primary)]">
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  {/* Connected module indicator dots */}
                  <div className="flex flex-wrap items-center gap-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <span
                        key={ev.id}
                        className={`w-1.5 h-1.5 rounded-full ${CATEGORY_META[ev.category].dotClass} ${
                          ev.completed ? 'opacity-40' : ''
                        }`}
                      />
                    ))}
                    {hasLog && <span className="w-1.5 h-1.5 rounded-full bg-blue-400" title="Tracker tercatat" />}
                    {hasHabit && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Habit selesai" />}
                    {hasDream && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="Target Impian" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-500" /> Agenda/Pengingat
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Habit Selesai
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-400" /> Log Tracker
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Target Impian
            </span>
          </div>
        </div>

        {/* Right: Selected Date Agenda + Connected Form (Create & Edit) */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[var(--primary)]" />
                <h2 className="text-base font-semibold font-mono-num">
                  Agenda {selectedDate}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateModule('trackers')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
              >
                Isi Tracker Hari Ini <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Connected Module Summary on Selected Date */}
            {(selectedConnectedData.log ||
              selectedConnectedData.doneHabits.length > 0 ||
              selectedConnectedData.matchingDreams.length > 0 ||
              selectedConnectedData.matchingPages.length > 0) && (
              <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5 text-xs">
                <p className="font-semibold text-[var(--primary)]">Terhubung pada tanggal ini:</p>
                {selectedConnectedData.log && (
                  <p className="text-[var(--text-muted)]">
                    Tracker: Mood {selectedConnectedData.log.mood || '-'} · Tidur{' '}
                    {selectedConnectedData.log.sleepHours || '-'} jam ·{' '}
                    {(selectedConnectedData.log.steps || 0).toLocaleString('id-ID')} langkah
                  </p>
                )}
                {selectedConnectedData.doneHabits.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[var(--text-muted)]">
                    <span>Habit Selesai:</span>
                    {selectedConnectedData.doneHabits.map((h) => (
                      <span key={h.id} className="inline-flex items-center gap-1 text-[var(--text-main)] font-medium">
                        <ModuleIcon name={h.iconEmoji} className="w-3.5 h-3.5 text-[var(--primary)]" />
                        <span>{h.habitName}</span>
                      </span>
                    ))}
                  </div>
                )}
                {selectedConnectedData.matchingDreams.map((d) => (
                  <p key={d.id} className="text-amber-700 dark:text-amber-300 font-medium">
                    Target Impian: {d.dreamTitle}
                  </p>
                ))}
                {selectedConnectedData.matchingPages.map((p) => (
                  <p key={p.id} className="text-[var(--text-muted)]">
                    Jurnal: &ldquo;{p.title}&rdquo;
                  </p>
                ))}
              </div>
            )}

            {/* Events list on selected date */}
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {selectedEvents.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-3 text-center border border-dashed border-[var(--border-subtle)] rounded-xl">
                  Belum ada jadwal pengingat pada {selectedDate}. Tambahkan di bawah.
                </p>
              ) : (
                selectedEvents.map((ev) => {
                  const meta = CATEGORY_META[ev.category];
                  return (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() =>
                            onSetCalendarEvents(
                              workspace.calendarEvents.map((item) =>
                                item.id === ev.id ? {...item, completed: !item.completed} : item
                              )
                            )
                          }
                          aria-label={`Tandai selesai ${ev.title}`}
                          className="mt-0.5 shrink-0"
                        >
                          <CheckCircle2
                            className={`w-4 h-4 ${
                              ev.completed ? 'text-emerald-600' : 'text-[var(--text-muted)]'
                            }`}
                          />
                        </button>
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold ${ev.completed ? 'line-through opacity-60' : ''}`}>
                            {ev.time && <span className="font-mono-num text-[var(--primary)] mr-1.5">{ev.time}</span>}
                            {ev.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                            {ev.linkedModule && (
                              <button
                                type="button"
                                onClick={() => onNavigateModule(ev.linkedModule!)}
                                className="inline-flex items-center gap-0.5 text-[10px] text-[var(--primary)] hover:underline"
                              >
                                <Link2 className="w-3 h-3" />
                                {ev.linkedLabel || MODULE_LABELS[ev.linkedModule]}
                              </button>
                            )}
                          </div>
                          {ev.note && <p className="text-[11px] text-[var(--text-muted)] mt-1">{ev.note}</p>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditEvent(ev)}
                          aria-label={`Edit agenda ${ev.title}`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--primary)]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEvent(ev.id)}
                          aria-label={`Hapus agenda ${ev.title}`}
                          className="p-1 text-[var(--text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Event Create / Edit Form */}
            <form onSubmit={handleSaveEvent} className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold">
                  {editingEventId ? 'Edit Agenda Kalender' : '+ Tambah Agenda / Pengingat'}
                </h3>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventForm}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  >
                    <X className="w-3 h-3" /> Batal Edit
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Judul agenda atau pengingat..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                />
                <input
                  type="time"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                />
                <select
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value as CalendarEvent['category'])}
                  className="px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                >
                  <option value="reminder">Pengingat</option>
                  <option value="habit">Habit</option>
                  <option value="study">Study</option>
                  <option value="spiritual">Spiritual</option>
                  <option value="dream">Impian</option>
                  <option value="savings">Tabungan</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={evLinkedModule}
                  onChange={(e) => setEvLinkedModule(e.target.value as LinkedModuleId)}
                  aria-label="Hubungkan ke modul"
                  className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                >
                  {Object.entries(MODULE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      Modul: {lbl}
                    </option>
                  ))}
                </select>
                <select
                  value={evLinkedItemId}
                  onChange={(e) => setEvLinkedItemId(e.target.value)}
                  aria-label="Tautkan item spesifik"
                  className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                >
                  <option value="">Tautkan item (opsional)...</option>
                  {linkableOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={evReminderBefore}
                  onChange={(e) => setEvReminderBefore(Number(e.target.value))}
                  aria-label="Waktu notifikasi pengingat"
                  className="px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                >
                  <option value={0}>Notif tepat pada jamnya</option>
                  <option value={5}>Notif 5 menit sebelumnya</option>
                  <option value={10}>Notif 10 menit sebelumnya</option>
                  <option value={15}>Notif 15 menit sebelumnya</option>
                  <option value={30}>Notif 30 menit sebelumnya</option>
                </select>
                <input
                  type="text"
                  value={evNote}
                  onChange={(e) => setEvNote(e.target.value)}
                  placeholder="Catatan singkat (opsional)..."
                  className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                {editingEventId ? 'Simpan Perubahan Agenda' : 'Simpan ke Kalender'}
              </button>
            </form>
          </div>

          {upcomingEvents.length > 0 && (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-2.5">
              <h3 className="text-xs font-semibold text-[var(--text-muted)]">Agenda Mendatang</h3>
              <div className="space-y-1.5">
                {upcomingEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectDate(ev.date)}
                    className="w-full flex items-center justify-between text-left px-3 py-2 rounded-xl bg-[var(--bg-surface)] hover:border-[var(--primary)] border border-[var(--border-subtle)] text-xs"
                  >
                    <span className="font-medium truncate">{ev.title}</span>
                    <span className="font-mono-num text-[11px] text-[var(--primary)] shrink-0 ml-2">
                      {ev.date} {ev.time || ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Connected Alarms CRUD Section */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlarmClock className="w-5 h-5 text-[var(--primary)]" />
            <div>
              <h2 className="text-base font-semibold">Alarm Rutin &amp; Pengingat Otomatis</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Saat jam berbunyi, popup alarm akan memutar nada pilihan &amp; menyediakan pintasan 1-klik ke modul terhubung.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {(['chime', 'bell', 'digital'] as AlarmSoundType[]).map((snd) => (
              <button
                key={snd}
                type="button"
                onClick={() => audioEngine.playAlarmRing(snd, false)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium hover:border-[var(--primary)]"
              >
                <Volume2 className="w-3 h-3 text-[var(--primary)]" />
                Tes {snd === 'chime' ? 'Chime' : snd === 'bell' ? 'Bell' : 'Digital'}
              </button>
            ))}
          </div>
        </div>

        {/* Alarm Create / Edit Form */}
        <form
          onSubmit={handleSaveAlarm}
          className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">
              {editingAlarmId ? 'Edit Alarm Terhubung' : '+ Buat Alarm Baru'}
            </span>
            {editingAlarmId && (
              <button
                type="button"
                onClick={resetAlarmForm}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            <input
              type="text"
              required
              value={alLabel}
              onChange={(e) => setAlLabel(e.target.value)}
              placeholder="Label alarm (mis. Salat Subuh / Fokus Belajar)"
              className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
            />
            <input
              type="time"
              required
              value={alTime}
              onChange={(e) => setAlTime(e.target.value)}
              aria-label="Jam alarm"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-mono-num"
            />
            <select
              value={alSound}
              onChange={(e) => setAlSound(e.target.value as AlarmSoundType)}
              aria-label="Nada dering alarm"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
            >
              <option value="chime">Nada: Chime Lembut</option>
              <option value="bell">Nada: Bell Meditasi</option>
              <option value="digital">Nada: Digital Crisp</option>
            </select>
            <select
              value={alLinkedModule}
              onChange={(e) => setAlLinkedModule(e.target.value as LinkedModuleId)}
              aria-label="Modul tujuan alarm"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
            >
              {Object.entries(MODULE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  Tujuan: {lbl}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)] mr-1">Ulangi Hari:</span>
              {DAY_NAMES.map((dn, idx) => {
                const active = alDays.includes(idx);
                return (
                  <button
                    key={dn}
                    type="button"
                    onClick={() => toggleAlarmDay(idx)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium border ${
                      active
                        ? 'bg-[var(--primary)] text-white border-transparent'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-muted)]'
                    }`}
                  >
                    {dn}
                  </button>
                );
              })}
              <span className="text-[11px] text-[var(--text-muted)] ml-1">
                {alDays.length === 0 ? '(Setiap hari / sesuai tanggal)' : ''}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={alOneTimeDate}
                onChange={(e) => setAlOneTimeDate(e.target.value)}
                title="Kosongkan untuk alarm berulang"
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-mono-num"
              />
              <select
                value={alLinkedItemId}
                onChange={(e) => setAlLinkedItemId(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs max-w-[200px]"
              >
                <option value="">Tautkan item (opsional)...</option>
                {linkableOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingAlarmId ? 'Simpan Alarm' : 'Tambah Alarm'}
              </button>
            </div>
          </div>
        </form>

        {/* Alarm List */}
        {workspace.alarms.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
            Belum ada alarm aktif. Tambahkan alarm harian untuk habit, waktu belajar Pomodoro, atau pengingat ibadah.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {workspace.alarms.map((alarm) => (
              <div
                key={alarm.id}
                className={`rounded-xl border p-4 space-y-3 transition-all ${
                  alarm.enabled
                    ? 'border-[var(--primary)]/40 bg-[var(--bg-surface)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[var(--primary)]" />
                      <span className="text-2xl font-bold font-mono-num">{alarm.time}</span>
                    </div>
                    <p className="text-sm font-semibold mt-1">{alarm.label}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={alarm.enabled}
                    aria-label={`Aktifkan atau matikan alarm ${alarm.label}`}
                    onClick={() =>
                      onSetAlarms(
                        workspace.alarms.map((a) =>
                          a.id === alarm.id ? {...a, enabled: !a.enabled} : a
                        )
                      )
                    }
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      alarm.enabled ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                        alarm.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <span>
                    {alarm.date
                      ? `Tgl ${alarm.date}`
                      : alarm.daysOfWeek.length === 0
                        ? 'Setiap Hari'
                        : alarm.daysOfWeek.map((d) => DAY_NAMES[d]).join(', ')}
                  </span>
                  <span>·</span>
                  <span className="capitalize">Nada {alarm.soundType}</span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => onNavigateModule(alarm.linkedModule)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline truncate"
                  >
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {alarm.linkedLabel || MODULE_LABELS[alarm.linkedModule]}
                    </span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditAlarm(alarm)}
                      aria-label={`Edit alarm ${alarm.label}`}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAlarm(alarm.id)}
                      aria-label={`Hapus alarm ${alarm.label}`}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
