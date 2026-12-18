import React, {useMemo, useState} from 'react';
import {
  Activity,
  AlarmClock,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CalendarDays,
  Check,
  Flame,
  Footprints,
  Frown,
  Heart,
  Meh,
  Moon,
  PiggyBank,
  Plus,
  Smile,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {TRACKER_PALETTES} from '../data/palettes';
import type {TrackerLog, WorkspaceState} from '../types/pixelbind';
import {
  calculateSavingsStats,
  computeAnalyticsSummary,
  computePearsonCorrelation,
  computeWellnessRingMetrics,
  getEventsForDate,
  toDateKey,
} from '../utils/analytics';
import {ModuleIcon} from './ModuleIcon';

interface AnalyticsDashboardProps {
  workspace: WorkspaceState;
  todayKey?: string;
  onJumpToTrackerDate: (dateKey: string) => void;
  onFilterByTag: (tag: string) => void;
  onDeleteLog: (dateKey: string) => void;
  onJumpToCalendar: () => void;
  onJumpToScrapbook: () => void;
  onQuickLogToday?: (patch: Partial<TrackerLog>) => void;
}

const TodayPinIcon: React.FC<{className?: string}> = ({className = 'w-3 h-3'}) => (
  <svg
    viewBox="0 0 18 18"
    aria-label="Penanda hari ini"
    className={`pointer-events-none drop-shadow-sm ${className}`}
  >
    <circle cx="6.5" cy="5.5" r="4.2" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.2" />
    <circle cx="5.2" cy="4.2" r="1.2" fill="#FCA5A5" />
    <path d="M9.2 8.2 L14.5 13.5" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="14.5" cy="13.5" r="1.1" fill="#0F172A" />
  </svg>
);

type RangeFilter = 7 | 30 | 90 | 'all';
type CorrelationPair = 'sleep_mood' | 'steps_mood' | 'sleep_anxiety' | 'veggie_mood';
type MosaicLayer = 'mood' | 'workout' | 'selfCare' | 'anxiety' | 'veggie';
type RhythmViewMode = 'area' | 'bars';
type RingKey = 'mood' | 'sleep' | 'habit' | 'activity';

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const MOOD_LEVELS: Array<{lvl: 1 | 2 | 3 | 4 | 5; label: string; tint: string}> = [
  {lvl: 1, label: 'Lelah', tint: '#64748B'},
  {lvl: 2, label: 'Kurang', tint: '#0284C7'},
  {lvl: 3, label: 'Netral', tint: '#3B82F6'},
  {lvl: 4, label: 'Baik', tint: '#10B981'},
  {lvl: 5, label: 'Prima', tint: '#F59E0B'},
];

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  workspace,
  todayKey: todayKeyProp,
  onJumpToTrackerDate,
  onFilterByTag,
  onDeleteLog,
  onJumpToCalendar,
  onJumpToScrapbook,
  onQuickLogToday,
}) => {
  const todayKey = todayKeyProp || toDateKey();
  const [range, setRange] = useState<RangeFilter>(30);
  const [corrPair, setCorrPair] = useState<CorrelationPair>('sleep_mood');
  const [mosaicLayer, setMosaicLayer] = useState<MosaicLayer>('mood');
  const [rhythmMode, setRhythmMode] = useState<RhythmViewMode>('area');
  const [activeRing, setActiveRing] = useState<RingKey | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>(todayKey);
  const [hoveredPoint, setHoveredPoint] = useState<{
    date: string;
    xLabel: string;
    yLabel: string;
  } | null>(null);

  const palette = TRACKER_PALETTES[workspace.profile.trackerPalette || 'default'].colors;

  const logsList = useMemo(
    () => Object.values(workspace.logs).sort((a, b) => a.date.localeCompare(b.date)),
    [workspace.logs]
  );

  const rangedLogs = useMemo(() => {
    if (range === 'all') return logsList;
    return logsList.slice(Math.max(0, logsList.length - range));
  }, [logsList, range]);

  const summary = useMemo(
    () =>
      computeAnalyticsSummary(
        logsList,
        workspace.habits,
        workspace.savingsGoals,
        workspace.journalPages,
        range
      ),
    [logsList, workspace.habits, workspace.savingsGoals, workspace.journalPages, range]
  );

  const rings = useMemo(() => computeWellnessRingMetrics(summary), [summary]);

  // Correlation dataset builder
  const correlationData = useMemo(() => {
    const anxietyToNum = (a?: TrackerLog['anxiety']) =>
      a === 'none' ? 1 : a === 'low' ? 2 : a === 'medium' ? 3 : a === 'high' ? 4 : null;

    const points: Array<{date: string; x: number; y: number}> = [];
    for (const l of rangedLogs) {
      if (corrPair === 'sleep_mood' && l.sleepHours && l.mood) {
        points.push({date: l.date, x: l.sleepHours, y: l.mood});
      } else if (corrPair === 'steps_mood' && l.steps && l.mood) {
        points.push({date: l.date, x: Math.round((l.steps / 1000) * 10) / 10, y: l.mood});
      } else if (corrPair === 'sleep_anxiety' && l.sleepHours) {
        const anx = anxietyToNum(l.anxiety);
        if (anx !== null) points.push({date: l.date, x: l.sleepHours, y: anx});
      } else if (corrPair === 'veggie_mood' && l.veggieServes !== undefined && l.mood) {
        points.push({date: l.date, x: l.veggieServes, y: l.mood});
      }
    }

    const r = computePearsonCorrelation(points.map((p) => [p.x, p.y]));
    const meta = {
      sleep_mood: {
        title: 'Durasi Tidur vs Mood Harian',
        xName: 'Tidur (jam)',
        yName: 'Mood (1-5)',
        xMin: 4,
        xMax: 10,
        yMin: 1,
        yMax: 5,
      },
      steps_mood: {
        title: 'Langkah Harian (rb) vs Mood',
        xName: 'Langkah (k)',
        yName: 'Mood (1-5)',
        xMin: 1,
        xMax: 20,
        yMin: 1,
        yMax: 5,
      },
      sleep_anxiety: {
        title: 'Durasi Tidur vs Tingkat Stres',
        xName: 'Tidur (jam)',
        yName: 'Stres (1-4)',
        xMin: 4,
        xMax: 10,
        yMin: 1,
        yMax: 4,
      },
      veggie_mood: {
        title: 'Porsi Sayur & Buah vs Mood',
        xName: 'Porsi/hari',
        yName: 'Mood (1-5)',
        xMin: 0,
        xMax: 6,
        yMin: 1,
        yMax: 5,
      },
    }[corrPair];

    return {points, r, meta};
  }, [rangedLogs, corrPair]);

  const inspectedLog = workspace.logs[selectedDay];

  const activeYear = useMemo(() => {
    const last = logsList[logsList.length - 1];
    return last ? Number(last.date.slice(0, 4)) : new Date().getFullYear();
  }, [logsList]);

  const getMosaicColor = (dateKey: string): string | null => {
    const log = workspace.logs[dateKey];
    if (!log) return null;
    if (mosaicLayer === 'mood' && log.mood) {
      return palette.mood[Math.max(0, Math.min(4, log.mood - 1))];
    }
    if (mosaicLayer === 'workout' && log.workout) {
      return palette.workout[log.workout];
    }
    if (mosaicLayer === 'selfCare' && log.selfCare) {
      return palette.selfCare[log.selfCare];
    }
    if (mosaicLayer === 'anxiety' && log.anxiety) {
      return palette.anxiety[log.anxiety];
    }
    if (mosaicLayer === 'veggie' && log.veggieServes !== undefined) {
      return palette.veggie[Math.max(0, Math.min(6, log.veggieServes))];
    }
    return null;
  };

  const recent14 = useMemo(() => logsList.slice(-14), [logsList]);
  const activeHabits = workspace.habits.filter((h) => !h.deletedAt);
  const activeSavings = workspace.savingsGoals.filter((g) => !g.deletedAt);
  const activePages = workspace.journalPages.filter((p) => !p.deletedAt);
  const todayLog = workspace.logs[todayKey];
  const todayEvents = useMemo(
    () => getEventsForDate(workspace.calendarEvents, todayKey),
    [workspace.calendarEvents, todayKey]
  );
  const enabledAlarms = useMemo(
    () => workspace.alarms.filter((a) => a.enabled),
    [workspace.alarms]
  );
  const isCompletelyEmpty =
    logsList.length === 0 &&
    activeHabits.length === 0 &&
    activeSavings.length === 0 &&
    activePages.length === 0 &&
    workspace.calendarEvents.length === 0 &&
    workspace.alarms.length === 0;

  const ringItems: Array<{
    key: RingKey;
    label: string;
    pct: number;
    valueLabel: string;
    radius: number;
    color: string;
  }> = [
    {
      key: 'mood',
      label: 'Mood Harian',
      pct: rings.moodPct,
      valueLabel: summary.avgMood ? `${summary.avgMood} / 5` : 'Kosong',
      radius: 68,
      color: 'var(--primary)',
    },
    {
      key: 'sleep',
      label: 'Kualitas Tidur',
      pct: rings.sleepPct,
      valueLabel: summary.avgSleep ? `${summary.avgSleep} jam` : 'Kosong',
      radius: 54,
      color: '#0EA5E9',
    },
    {
      key: 'habit',
      label: 'Konsistensi Habit',
      pct: rings.habitPct,
      valueLabel: `${summary.habitRate}%`,
      radius: 40,
      color: '#10B981',
    },
    {
      key: 'activity',
      label: 'Langkah Harian',
      pct: rings.activityPct,
      valueLabel: summary.avgSteps ? `${summary.avgSteps.toLocaleString('id-ID')}` : 'Kosong',
      radius: 26,
      color: '#F59E0B',
    },
  ];

  const activeRingDetail = activeRing ? ringItems.find((item) => item.key === activeRing) : null;

  // Dual SVG Area Chart builder for recent 14 days
  const areaChart = useMemo(() => {
    if (recent14.length === 0) return null;
    const w = 520;
    const h = 165;
    const padX = 28;
    const padY = 18;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;
    const count = recent14.length;

    const coords = recent14.map((log, i) => {
      const x = count === 1 ? padX + innerW / 2 : padX + (i / (count - 1)) * innerW;
      const moodNorm = log.mood ? (log.mood - 1) / 4 : 0;
      const sleepNorm = log.sleepHours ? Math.min(1, log.sleepHours / 10) : 0;
      const moodY = padY + innerH - moodNorm * innerH;
      const sleepY = padY + innerH - sleepNorm * innerH;
      return {log, x, moodY, sleepY};
    });

    const moodPoints = coords.map((c) => `${c.x.toFixed(1)},${c.moodY.toFixed(1)}`).join(' ');
    const sleepPoints = coords.map((c) => `${c.x.toFixed(1)},${c.sleepY.toFixed(1)}`).join(' ');
    const moodArea =
      coords.length > 1
        ? `M ${coords[0].x.toFixed(1)},${(padY + innerH).toFixed(1)} L ${coords
            .map((c) => `${c.x.toFixed(1)},${c.moodY.toFixed(1)}`)
            .join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)},${(padY + innerH).toFixed(1)} Z`
        : '';

    return {w, h, padX, padY, innerH, coords, moodPoints, sleepPoints, moodArea};
  }, [recent14]);

  const renderMoodGlyph = (lvl: number) => {
    if (lvl <= 2) return <Frown className="w-4 h-4" />;
    if (lvl === 3) return <Meh className="w-4 h-4" />;
    if (lvl === 4) return <Smile className="w-4 h-4" />;
    return <Sparkles className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6">
      {/* Header & Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Bindexel Personal Workspace · <span className="font-mono-num">{rangedLogs.length}</span> hari tercatat
          </p>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-balance mt-1">
            Dashboard Visual &amp; Korelasi Kebiasaan
          </h1>
        </div>

        <div
          role="group"
          aria-label="Filter rentang waktu analitik"
          className="inline-flex items-center gap-1 p-1 rounded-2xl bindexel-inset self-start"
        >
          {([7, 30, 90, 'all'] as RangeFilter[]).map((opt) => (
            <button
              key={String(opt)}
              type="button"
              onClick={() => setRange(opt)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                range === opt
                  ? 'bindexel-btn-primary text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {opt === 'all' ? 'Semua' : `${opt} Hari`}
            </button>
          ))}
        </div>
      </div>

      {/* Dimensional Empty-Slate Welcome Cover */}
      {isCompletelyEmpty && (
        <section className="relative overflow-hidden rounded-3xl bindexel-card p-6 sm:p-7 border border-[var(--primary)]/20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full opacity-20"
            style={{background: 'radial-gradient(circle, var(--accent) 0%, var(--primary) 35%, transparent 72%)'}}
          />
          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
                <Sparkles className="w-3.5 h-3.5" /> Ruang Kosong Siap Diisi
              </span>
              <h2 className="font-editorial text-xl sm:text-2xl font-bold tracking-tight">
                Selamat datang di Bindexel, {workspace.profile.nickname}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                Mulai dari Check-In Cepat di bawah atau masuk dengan akun Google agar catatan mood, habit, kalender, alarm, dan scrapbook tersinkron otomatis.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onJumpToTrackerDate(todayKey)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bindexel-btn-primary text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Buka Trackers
              </button>
              <button
                type="button"
                onClick={onJumpToCalendar}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-sm text-xs font-semibold hover:border-[var(--primary)]/50 transition-colors cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[var(--primary)]" /> Kalender &amp; Alarm
              </button>
              <button
                type="button"
                onClick={onJumpToScrapbook}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-sm text-xs font-semibold hover:border-[var(--primary)]/50 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--primary)]" /> Tulis Jurnal
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Asymmetric Interactive Hero Bento: Tactile Check-in Deck + Luminous Wellness Stage */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Elevated Command & Check-In Deck */}
        <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bindexel-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-45 dark:opacity-20"
            style={{background: 'linear-gradient(180deg, color-mix(in srgb, var(--primary) 16%, transparent), transparent)'}}
          />

          <div className="relative space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold tracking-tight">Check-In Cepat Hari Ini</h2>
                <p className="text-xs text-[var(--text-muted)] font-mono-num mt-0.5">
                  {todayKey} · Klik langsung untuk memperbarui grafik analitik
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToTrackerDate(todayKey)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-xs text-xs font-semibold text-[var(--primary)] hover:border-[var(--primary)]/50 transition-colors cursor-pointer"
              >
                Tracker Lengkap <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tactile 3D Mood Tiles */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-muted)]">Mood Hari Ini</span>
                <span className="font-mono-num font-bold text-[var(--primary)]">
                  {todayLog?.mood ? `${todayLog.mood} / 5` : 'Belum dipilih'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                {MOOD_LEVELS.map((m) => {
                  const active = todayLog?.mood === m.lvl;
                  return (
                    <button
                      key={m.lvl}
                      type="button"
                      onClick={() => {
                        onQuickLogToday?.({mood: m.lvl});
                        setSelectedDay(todayKey);
                      }}
                      className={`group flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-2xl border text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bindexel-btn-primary border-transparent text-white -translate-y-0.5'
                          : 'bindexel-inset text-[var(--text-muted)] hover:text-[var(--text-main)] hover:-translate-y-0.5 hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--bg-card)] text-[var(--primary)] shadow-xs border border-[var(--border-subtle)]'
                        }`}
                      >
                        {renderMoodGlyph(m.lvl)}
                      </span>
                      <span className="text-[11px] font-semibold">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Steps Presets */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <span className="w-7 h-7 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
                  <Footprints className="w-3.5 h-3.5" />
                </span>
                <span>Langkah Hari Ini:</span>
                <span className="font-mono-num font-bold text-[var(--text-main)]">
                  {(todayLog?.steps || 0).toLocaleString('id-ID')}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[3000, 8000, 12000].map((val) => {
                  const active = todayLog?.steps === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        onQuickLogToday?.({steps: val});
                        setSelectedDay(todayKey);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono-num font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bindexel-btn-primary text-white'
                          : 'bindexel-inset text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-[var(--primary)]/50'
                      }`}
                    >
                      {val / 1000}k
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recessed Connected Calendar & Alarm Tray */}
          <div className="relative rounded-2xl bindexel-inset p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-xs text-[var(--primary)] flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    Agenda Hari Ini (<span className="font-mono-num">{todayEvents.length}</span>)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[185px]">
                    {todayEvents.length === 0
                      ? 'Belum ada agenda terjadwal'
                      : todayEvents.slice(0, 2).map((ev) => `${ev.time ? `${ev.time} ` : ''}${ev.title}`).join(' · ')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-xs text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <AlarmClock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    Alarm Aktif (<span className="font-mono-num">{enabledAlarms.length}</span>)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[185px]">
                    {enabledAlarms.length === 0
                      ? 'Belum ada alarm terhubung'
                      : enabledAlarms.slice(0, 2).map((al) => `${al.time} ${al.label}`).join(' · ')}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onJumpToCalendar}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-xs text-[var(--primary)] text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center hover:border-[var(--primary)]/50 transition-colors cursor-pointer"
            >
              Kalender &amp; Alarm <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Luminous Multi-Ring Wellness Stage */}
        <div className="lg:col-span-5 relative overflow-hidden rounded-3xl bindexel-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 -right-16 w-52 h-52 rounded-full opacity-20"
            style={{background: 'radial-gradient(circle, var(--primary) 0%, transparent 72%)'}}
          />

          <div className="relative flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold tracking-tight">Indeks Keseimbangan</h2>
              <p className="text-xs text-[var(--text-muted)]">Klik cincin metrik untuk detail</p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[var(--primary)] px-2.5 py-1 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/20">
              {rings.overallScore}% Skor
            </span>
          </div>

          <div className="relative flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-3.5">
            {/* Sculpted Circular Pedestal for Concentric SVG Rings */}
            <div className="relative w-36 h-36 shrink-0 rounded-full bindexel-inset flex items-center justify-center p-2">
              <svg viewBox="0 0 160 160" className="w-32 h-32 -rotate-90 drop-shadow-sm" role="img" aria-label="Indeks Keseimbangan Wellness Rings">
                {ringItems.map((ring) => {
                  const circ = 2 * Math.PI * ring.radius;
                  const dashOffset = circ - (ring.pct / 100) * circ;
                  const isFocused = activeRing === null || activeRing === ring.key;
                  return (
                    <g key={ring.key}>
                      <circle
                        cx={80}
                        cy={80}
                        r={ring.radius}
                        fill="none"
                        stroke="currentColor"
                        strokeOpacity={0.09}
                        strokeWidth={9}
                      />
                      <circle
                        cx={80}
                        cy={80}
                        r={ring.radius}
                        fill="none"
                        stroke={ring.color}
                        strokeOpacity={isFocused ? 1 : 0.25}
                        strokeWidth={activeRing === ring.key ? 11 : 9}
                        strokeLinecap="round"
                        strokeDasharray={circ}
                        strokeDashoffset={dashOffset}
                        className="transition-all duration-500 cursor-pointer"
                        onClick={() => setActiveRing((prev) => (prev === ring.key ? null : ring.key))}
                      />
                    </g>
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-mono-num text-xl font-bold">
                  {activeRingDetail ? `${activeRingDetail.pct}%` : `${rings.overallScore}%`}
                </span>
                <span className="text-[10px] text-[var(--text-muted)] font-semibold">
                  {activeRingDetail ? activeRingDetail.label.split(' ')[0] : 'Harmoni'}
                </span>
              </div>
            </div>

            {/* Interactive Ring Breakdown */}
            <div className="w-full min-w-0 space-y-2">
              {ringItems.map((ring) => {
                const selected = activeRing === ring.key;
                return (
                  <button
                    key={ring.key}
                    type="button"
                    onClick={() => setActiveRing((prev) => (prev === ring.key ? null : ring.key))}
                    className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-sm'
                        : 'bindexel-inset hover:border-[var(--primary)]/40'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                        style={{backgroundColor: ring.color}}
                      />
                      <span className="text-[11px] font-semibold truncate">{ring.label}</span>
                    </span>
                    <span className="font-mono-num text-[11px] font-medium text-[var(--text-muted)] shrink-0">
                      {ring.valueLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Dimensional KPI Strip */}
      <section aria-label="Metrik Utama" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="relative overflow-hidden rounded-2xl bindexel-card bindexel-card-interactive p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Rata-rata Mood</span>
            <span className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/15 flex items-center justify-center shadow-xs">
              <Heart className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold font-mono-num">{summary.avgMood || '-'}</span>
              <span className="text-xs text-[var(--text-muted)]">/ 5.0</span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {summary.highSleepMoodAvg ? `Tidur >=7.5j: ${summary.highSleepMoodAvg}` : 'Isi Year in Pixels'}
            </p>
          </div>
          <div className="h-1.5 rounded-full bindexel-inset overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.round(((summary.avgMood || 0) / 5) * 100))}%`,
                background: 'linear-gradient(90deg, var(--primary), var(--accent))',
              }}
            />
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl bindexel-card bindexel-card-interactive p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Rata-rata Tidur</span>
            <span className="w-8 h-8 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/20 flex items-center justify-center shadow-xs">
              <Moon className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold font-mono-num">{summary.avgSleep || '-'}</span>
              <span className="text-xs text-[var(--text-muted)]">jam / malam</span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Langkah: <span className="font-mono-num">{summary.avgSteps.toLocaleString('id-ID')}</span>
            </p>
          </div>
          <div className="h-1.5 rounded-full bindexel-inset overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-sky-500 to-cyan-400"
              style={{width: `${Math.min(100, Math.round(((summary.avgSleep || 0) / 9) * 100))}%`}}
            />
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl bindexel-card bindexel-card-interactive p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Konsistensi Habit</span>
            <span className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shadow-xs">
              <Flame className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold font-mono-num">{summary.habitRate}%</span>
              <span className="text-xs text-[var(--text-muted)]">target tercapai</span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Streak: <span className="font-mono-num">{workspace.profile.streakCount}</span> hari ·{' '}
              <span className="font-mono-num">{workspace.profile.weeklyXP}</span> XP
            </p>
          </div>
          <div className="h-1.5 rounded-full bindexel-inset overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-amber-500 to-orange-400"
              style={{width: `${Math.min(100, summary.habitRate)}%`}}
            />
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl bindexel-card bindexel-card-interactive p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-semibold">Total Tabungan</span>
            <span className="w-8 h-8 rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-400 border border-teal-500/20 flex items-center justify-center shadow-xs">
              <PiggyBank className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl sm:text-2xl font-bold font-mono-num boss-blur-target">
                Rp {summary.totalSavedRp.toLocaleString('id-ID')}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              <span className="font-mono-num">{activeSavings.length}</span> target aktif
            </p>
          </div>
          <div className="h-1.5 rounded-full bindexel-inset overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-teal-500 to-emerald-400"
              style={{width: `${summary.totalSavedRp > 0 ? 100 : 12}%`}}
            />
          </div>
        </div>
      </section>

      {/* Main Analytical Grid: Correlation Scatter + Automated Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-3xl bindexel-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">{correlationData.meta.title}</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Koefisien Pearson r ={' '}
                  <span className="font-mono-num font-semibold text-[var(--text-main)]">
                    {correlationData.r !== null ? correlationData.r : 'Data belum cukup'}
                  </span>{' '}
                  · <span className="font-mono-num">{correlationData.points.length}</span> titik data
                </p>
              </div>

              <div className="flex flex-wrap gap-1 bindexel-inset p-1 rounded-xl">
                {(
                  [
                    ['sleep_mood', 'Tidur × Mood'],
                    ['steps_mood', 'Langkah × Mood'],
                    ['sleep_anxiety', 'Tidur × Stres'],
                    ['veggie_mood', 'Nutrisi × Mood'],
                  ] as Array<[CorrelationPair, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCorrPair(id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      corrPair === id
                        ? 'bindexel-btn-primary text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive SVG Scatter Plot inside Recessed Tray */}
            <div className="mt-5 relative rounded-2xl bindexel-inset p-4">
              {correlationData.points.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-sm text-[var(--text-muted)] text-center px-4">
                  Belum ada pasangan data yang cukup pada rentang waktu ini.
                </div>
              ) : (
                <svg
                  viewBox="0 0 560 220"
                  className="w-full h-56 overflow-visible"
                  role="img"
                  aria-label={`Grafik korelasi ${correlationData.meta.title}`}
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                    const y = 180 - t * 150;
                    const val =
                      Math.round(
                        (correlationData.meta.yMin +
                          t * (correlationData.meta.yMax - correlationData.meta.yMin)) *
                          10
                      ) / 10;
                    return (
                      <g key={t}>
                        <line x1={46} y1={y} x2={540} y2={y} stroke="currentColor" strokeOpacity={0.08} />
                        <text x={38} y={y + 4} textAnchor="end" className="fill-[var(--text-muted)] text-[10px] font-mono-num">
                          {val}
                        </text>
                      </g>
                    );
                  })}

                  {[0, 0.5, 1].map((t) => {
                    const x = 46 + t * 494;
                    const val =
                      Math.round(
                        (correlationData.meta.xMin +
                          t * (correlationData.meta.xMax - correlationData.meta.xMin)) *
                          10
                      ) / 10;
                    return (
                      <text key={t} x={x} y={204} textAnchor="middle" className="fill-[var(--text-muted)] text-[10px] font-mono-num">
                        {val}
                      </text>
                    );
                  })}

                  <text x={295} y={218} textAnchor="middle" className="fill-[var(--text-muted)] text-[10px]">
                    {correlationData.meta.xName}
                  </text>

                  {correlationData.r !== null && (
                    <line
                      x1={56}
                      y1={correlationData.r >= 0 ? 155 : 55}
                      x2={530}
                      y2={correlationData.r >= 0 ? 55 : 155}
                      stroke="var(--primary)"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      strokeOpacity={0.5}
                    />
                  )}

                  {correlationData.points.map((pt, idx) => {
                    const nx = Math.max(
                      0,
                      Math.min(
                        1,
                        (pt.x - correlationData.meta.xMin) /
                          (correlationData.meta.xMax - correlationData.meta.xMin)
                      )
                    );
                    const ny = Math.max(
                      0,
                      Math.min(
                        1,
                        (pt.y - correlationData.meta.yMin) /
                          (correlationData.meta.yMax - correlationData.meta.yMin)
                      )
                    );
                    const cx = 46 + nx * 494;
                    const cy = 180 - ny * 150;
                    const isSelected = pt.date === selectedDay;
                    return (
                      <circle
                        key={`${pt.date}-${idx}`}
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 7.5 : 5.5}
                        fill="var(--primary)"
                        fillOpacity={isSelected ? 1 : 0.78}
                        stroke="var(--bg-card)"
                        strokeWidth={2}
                        className="cursor-pointer transition-transform hover:scale-125"
                        onMouseEnter={() =>
                          setHoveredPoint({
                            date: pt.date,
                            xLabel: `${correlationData.meta.xName}: ${pt.x}`,
                            yLabel: `${correlationData.meta.yName}: ${pt.y}`,
                          })
                        }
                        onMouseLeave={() => setHoveredPoint(null)}
                        onClick={() => setSelectedDay(pt.date)}
                      />
                    );
                  })}
                </svg>
              )}
              {hoveredPoint && (
                <div className="mt-2 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-xs text-xs text-[var(--text-muted)] inline-flex items-center gap-3">
                  <span className="font-mono-num font-semibold text-[var(--text-main)]">{hoveredPoint.date}</span>
                  <span>·</span>
                  <span className="font-mono-num">{hoveredPoint.xLabel}</span>
                  <span>·</span>
                  <span className="font-mono-num">{hoveredPoint.yLabel}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Automated Deep Insights & Hashtags */}
        <div className="lg:col-span-5 rounded-3xl bindexel-card p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/15 flex items-center justify-center shadow-xs">
                <TrendingUp className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold tracking-tight">Temuan Analisis Mendalam</h2>
            </div>
            <ul className="mt-4 space-y-2.5">
              {summary.insights.length === 0 ? (
                <li className="p-3.5 rounded-2xl bindexel-inset text-sm text-[var(--text-muted)]">
                  Catat minimal 3 hari tracker untuk melihat temuan korelasi otomatis.
                </li>
              ) : (
                summary.insights.map((ins, i) => (
                  <li
                    key={i}
                    className="p-3 rounded-2xl bindexel-inset text-xs sm:text-sm leading-relaxed flex items-start gap-2.5"
                  >
                    <span className="w-5 h-5 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{ins}</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-semibold text-[var(--text-muted)] mb-2.5">
              Topik &amp; Tagar Jurnal Paling Sering
            </p>
            <div className="flex flex-wrap gap-2">
              {summary.topTags.length === 0 ? (
                <span className="text-xs text-[var(--text-muted)]">Belum ada tagar jurnal.</span>
              ) : (
                summary.topTags.map((t) => (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => onFilterByTag(t.tag)}
                    className="text-xs px-3 py-1.5 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/20 text-[var(--primary)] font-semibold shadow-xs hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    {t.tag} <span className="font-mono-num opacity-75">({t.count})</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 12-Month Pixel Mosaic + Day Inspector */}
      <section className="rounded-3xl bindexel-card p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Mozaik Piksel Tahunan ({activeYear}) — Klik Tanggal untuk Inspeksi
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Menggunakan palet piksel senada ({TRACKER_PALETTES[workspace.profile.trackerPalette || 'default'].label})
            </p>
          </div>

          <div className="flex flex-wrap gap-1 bindexel-inset p-1 rounded-2xl">
            {(
              [
                ['mood', 'Mood'],
                ['workout', 'Workout'],
                ['selfCare', 'Self-Care'],
                ['anxiety', 'Stres'],
                ['veggie', 'Sayur & Buah'],
              ] as Array<[MosaicLayer, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMosaicLayer(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  mosaicLayer === id
                    ? 'bindexel-btn-primary text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Tactile Beveled 12x31 Grid */}
          <div className="xl:col-span-8 rounded-2xl bindexel-inset p-3.5 sm:p-4 overflow-x-auto">
            <div className="min-w-[320px]">
              <div className="grid grid-cols-[28px_repeat(12,minmax(18px,1fr))] gap-1.5 mb-1.5">
                <span />
                {MONTH_LETTERS.map((m, idx) => (
                  <span key={idx} className="text-center text-[11px] font-bold text-[var(--text-muted)]">
                    {m}
                  </span>
                ))}
              </div>
              <div className="space-y-1.5">
                {Array.from({length: 31}, (_, dIdx) => {
                  const dayNum = dIdx + 1;
                  return (
                    <div key={dayNum} className="grid grid-cols-[28px_repeat(12,minmax(18px,1fr))] gap-1.5 items-center">
                      <span className="text-[10px] font-mono-num text-[var(--text-muted)] text-right pr-1">
                        {dayNum}
                      </span>
                      {MONTH_LETTERS.map((_, mIdx) => {
                        const daysInMonth = new Date(activeYear, mIdx + 1, 0).getDate();
                        if (dayNum > daysInMonth) {
                          return <span key={mIdx} className="h-4 rounded-[4px] opacity-0" />;
                        }
                        const dk = `${activeYear}-${String(mIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                        const color = getMosaicColor(dk);
                        const isSel = selectedDay === dk;
                        const isToday = dk === todayKey;
                        return (
                          <button
                            key={dk}
                            type="button"
                            onClick={() => setSelectedDay(dk)}
                            aria-label={`Inspeksi tanggal ${dk}${isToday ? ' (Hari Ini)' : ''}`}
                            title={`${dk}${isToday ? ' — Hari Ini' : ''}${color ? ' (Tercatat)' : ' (Kosong)'}`}
                            style={{backgroundColor: color || undefined}}
                            className={`relative overflow-visible h-4 w-full rounded-[4px] bindexel-pixel transition-transform hover:scale-125 hover:z-10 cursor-pointer ${
                              color ? '' : 'bg-[var(--bg-card)]/90'
                            } ${isSel ? 'ring-2 ring-[var(--primary)] ring-offset-1 z-10' : ''} ${
                              isToday ? 'ring-1 ring-rose-500/80' : ''
                            }`}
                          >
                            {isToday && (
                              <span className="absolute -top-1.5 -left-1.5 z-10 pointer-events-none">
                                <TodayPinIcon className="w-3 h-3" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Elevated Day Inspector Card */}
          <div className="xl:col-span-4 rounded-2xl bindexel-card bg-gradient-to-b from-[var(--primary-soft)]/45 to-[var(--bg-card)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[var(--primary)] text-white flex items-center justify-center shadow-xs">
                  <Calendar className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold font-mono-num">{selectedDay}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToTrackerDate(selectedDay)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--primary-soft)] text-xs font-semibold text-[var(--primary)] hover:opacity-85 cursor-pointer"
                >
                  Edit <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                {inspectedLog && (
                  <button
                    type="button"
                    onClick={() => onDeleteLog(selectedDay)}
                    aria-label={`Hapus catatan tanggal ${selectedDay}`}
                    title="Hapus catatan tanggal ini"
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {!inspectedLog ? (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Belum ada catatan tracker pada tanggal ini. Klik &ldquo;Edit&rdquo; untuk mulai mengisi.
              </p>
            ) : (
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Mood</dt>
                  <dd className="font-mono-num font-semibold">{inspectedLog.mood ? `${inspectedLog.mood} / 5` : '-'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Durasi Tidur</dt>
                  <dd className="font-mono-num font-semibold">
                    {inspectedLog.sleepHours
                      ? `${inspectedLog.sleepHours} jam (${inspectedLog.sleepStart}–${inspectedLog.sleepEnd})`
                      : '-'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Langkah</dt>
                  <dd className="font-mono-num font-semibold">
                    {inspectedLog.steps ? inspectedLog.steps.toLocaleString('id-ID') : '-'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Workout</dt>
                  <dd className="font-semibold capitalize">{inspectedLog.workout || '-'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Self-Care</dt>
                  <dd className="font-semibold capitalize">{inspectedLog.selfCare || '-'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Tingkat Stres</dt>
                  <dd className="font-semibold capitalize">{inspectedLog.anxiety || '-'}</dd>
                </div>
                {inspectedLog.affirmation && (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)]">
                    <dt className="text-xs text-[var(--text-muted)]">Afirmasi Hari Itu</dt>
                    <dd className="mt-1 text-sm italic font-editorial boss-blur-target">
                      &ldquo;{inspectedLog.affirmation}&rdquo;
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Row: Interactive 14-Day Dual-Mode Rhythm Chart + Habit & Savings Progress */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 14-Day Dual-Mode Chart */}
        <div className="rounded-3xl bindexel-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-tight">Ritme 14 Hari Terakhir</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Target ideal: 7.5 jam tidur &amp; 8.000 langkah
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bindexel-inset">
              <button
                type="button"
                onClick={() => setRhythmMode('area')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  rhythmMode === 'area'
                    ? 'bindexel-btn-primary text-white'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Area Mood &amp; Tidur
              </button>
              <button
                type="button"
                onClick={() => setRhythmMode('bars')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  rhythmMode === 'bars'
                    ? 'bindexel-btn-primary text-white'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Batang Tidur &amp; Langkah
              </button>
            </div>
          </div>

          {recent14.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)] bindexel-inset rounded-2xl px-4">
              Belum ada log tidur, mood, atau langkah. Gunakan Check-In Cepat di atas atau menu Trackers.
            </div>
          ) : rhythmMode === 'area' && areaChart ? (
            <div className="space-y-3 rounded-2xl bindexel-inset p-4">
              <svg
                viewBox={`0 0 ${areaChart.w} ${areaChart.h}`}
                className="w-full h-44 overflow-visible"
                role="img"
                aria-label="Grafik area mood dan tidur 14 hari terakhir"
              >
                <defs>
                  <linearGradient id="bindexelAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                {[0, 0.5, 1].map((t) => {
                  const y = areaChart.padY + t * areaChart.innerH;
                  return (
                    <line
                      key={t}
                      x1={areaChart.padX}
                      y1={y}
                      x2={areaChart.w - areaChart.padX}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity={0.08}
                    />
                  );
                })}
                {areaChart.moodArea && <path d={areaChart.moodArea} fill="url(#bindexelAreaGrad)" />}
                {areaChart.coords.length > 1 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#0EA5E9"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      points={areaChart.sleepPoints}
                    />
                    <polyline
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth={2.5}
                      points={areaChart.moodPoints}
                    />
                  </>
                )}
                {areaChart.coords.map((c) => {
                  const isSel = c.log.date === selectedDay;
                  return (
                    <g key={c.log.date}>
                      <circle
                        cx={c.x}
                        cy={c.moodY}
                        r={isSel ? 6 : 4.5}
                        fill="var(--primary)"
                        stroke="var(--bg-card)"
                        strokeWidth={1.75}
                        className="cursor-pointer"
                        onClick={() => setSelectedDay(c.log.date)}
                      />
                      <circle
                        cx={c.x}
                        cy={c.sleepY}
                        r={isSel ? 5 : 3.5}
                        fill="#0EA5E9"
                        stroke="var(--bg-card)"
                        strokeWidth={1.25}
                        className="cursor-pointer"
                        onClick={() => setSelectedDay(c.log.date)}
                      />
                    </g>
                  );
                })}
              </svg>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--primary)]" /> Mood (1-5)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> Tidur (0-10j)
                  </span>
                </div>
                <span className="font-mono-num">
                  Terpilih: <strong className="text-[var(--text-main)]">{selectedDay}</strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {recent14.map((log, i) => {
                const stepPct = Math.min(100, Math.round(((log.steps || 0) / 20000) * 100));
                const sleepPct = Math.min(100, Math.round(((log.sleepHours || 0) / 10) * 100));
                return (
                  <button
                    key={log.date}
                    type="button"
                    onClick={() => setSelectedDay(log.date)}
                    className={`w-full grid grid-cols-[58px_1fr_64px] items-center gap-3 text-xs text-left rounded-xl p-1.5 transition-colors cursor-pointer ${
                      log.date === selectedDay ? 'bg-[var(--primary-soft)] shadow-xs' : 'hover:bg-[var(--bg-inset)]'
                    }`}
                  >
                    <span className="font-mono-num text-[var(--text-muted)]">{log.date.slice(5)}</span>
                    <div className="space-y-1">
                      <div className="h-2 rounded-full bindexel-inset overflow-hidden">
                        <div
                          style={{
                            width: `${sleepPct}%`,
                            backgroundColor: i % 2 === 0 ? palette.sleepBar : palette.sleepBarAlt,
                          }}
                          className="h-full rounded-full transition-all"
                        />
                      </div>
                      <div className="h-2 rounded-full bindexel-inset overflow-hidden">
                        <div
                          style={{
                            width: `${stepPct}%`,
                            backgroundColor: i % 2 === 0 ? palette.stepBar : palette.stepBarAlt,
                          }}
                          className="h-full rounded-full transition-all"
                        />
                      </div>
                    </div>
                    <span className="font-mono-num text-right text-[var(--text-muted)]">
                      {log.sleepHours || 0}j · {Math.round((log.steps || 0) / 1000)}k
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Habit Completion + Savings Projection */}
        <div className="rounded-3xl bindexel-card p-6 space-y-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold tracking-tight">Performa Habit Mini-Calendars</h2>
              <span className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/15 flex items-center justify-center shadow-xs">
                <Activity className="w-4 h-4" />
              </span>
            </div>
            {activeHabits.length === 0 ? (
              <p className="mt-3 p-4 rounded-2xl bindexel-inset text-xs text-[var(--text-muted)]">
                Belum ada habit aktif. Tambahkan kebiasaan pertamamu di tab Trackers.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {activeHabits.map((h) => {
                  const pct = Math.min(
                    100,
                    Math.round((h.completedDates.length / Math.max(1, h.targetDaysPerMonth)) * 100)
                  );
                  return (
                    <div key={h.id} className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold inline-flex items-center gap-1.5">
                          <ModuleIcon name={h.iconEmoji} className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                          <span>{h.habitName}</span>
                        </span>
                        <span className="font-mono-num text-[var(--text-muted)]">
                          {h.completedDates.length}/{h.targetDaysPerMonth} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bindexel-inset overflow-hidden">
                        <div
                          style={{
                            width: `${pct}%`,
                            background: 'linear-gradient(90deg, var(--primary), var(--accent))',
                          }}
                          className="h-full rounded-full transition-all"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)]">
            <h3 className="text-sm font-bold tracking-tight">Proyeksi Target Tabungan</h3>
            {activeSavings.length === 0 ? (
              <p className="mt-2.5 p-4 rounded-2xl bindexel-inset text-xs text-[var(--text-muted)]">
                Belum ada target tabungan aktif. Buat target di menu Trackers → Tabungan Visual.
              </p>
            ) : (
              <div className="mt-3 space-y-3 boss-blur-target">
                {activeSavings.map((goal) => {
                  const st = calculateSavingsStats(goal);
                  return (
                    <div key={goal.id} className="space-y-1.5">
                      <div className="flex justify-between text-xs gap-2">
                        <span className="font-semibold truncate">{goal.goalName}</span>
                        <span className="font-mono-num text-[var(--primary)] font-semibold shrink-0">
                          {st.percent}% · Est: {st.estimatedDateStr || '-'}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bindexel-inset overflow-hidden">
                        <div
                          style={{width: `${st.percent}%`, backgroundColor: palette.savings[3]}}
                          className="h-full rounded-full"
                        />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] font-mono-num">
                        Rp {st.collected.toLocaleString('id-ID')} / Rp {goal.targetAmount.toLocaleString('id-ID')} ({st.checkedCount}/{st.totalBoxes} kotak)
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
