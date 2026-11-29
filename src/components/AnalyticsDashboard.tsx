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

const MOOD_LEVELS: Array<{lvl: 1 | 2 | 3 | 4 | 5; label: string}> = [
  {lvl: 1, label: 'Lelah'},
  {lvl: 2, label: 'Kurang'},
  {lvl: 3, label: 'Netral'},
  {lvl: 4, label: 'Baik'},
  {lvl: 5, label: 'Prima'},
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
      valueLabel: summary.avgMood ? `${summary.avgMood} / 5.0` : 'Belum ada data',
      radius: 68,
      color: 'var(--primary)',
    },
    {
      key: 'sleep',
      label: 'Kualitas Tidur',
      pct: rings.sleepPct,
      valueLabel: summary.avgSleep ? `${summary.avgSleep} jam` : 'Belum ada data',
      radius: 54,
      color: '#0EA5E9',
    },
    {
      key: 'habit',
      label: 'Konsistensi Habit',
      pct: rings.habitPct,
      valueLabel: `${summary.habitRate}% tercapai`,
      radius: 40,
      color: '#10B981',
    },
    {
      key: 'activity',
      label: 'Langkah Harian',
      pct: rings.activityPct,
      valueLabel: summary.avgSteps ? `${summary.avgSteps.toLocaleString('id-ID')} langkah` : 'Belum ada data',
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
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-[var(--border-subtle)] self-start"
        >
          {([7, 30, 90, 'all'] as RangeFilter[]).map((opt) => (
            <button
              key={String(opt)}
              type="button"
              onClick={() => setRange(opt)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                range === opt
                  ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {opt === 'all' ? 'Semua' : `${opt} Hari`}
            </button>
          ))}
        </div>
      </div>

      {/* Empty-Slate Welcome Banner when completely empty */}
      {isCompletelyEmpty && (
        <section className="rounded-2xl border border-[var(--primary)]/25 bg-gradient-to-br from-blue-50 via-[var(--bg-card)] to-sky-50 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/35 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)]">
              <Sparkles className="w-3.5 h-3.5" /> Ruang Kosong Siap Diisi
            </span>
            <h2 className="font-editorial text-xl font-bold">
              Selamat datang di Bindexel, {workspace.profile.nickname}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
              Mulai dari Check-In Cepat di bawah atau masuk dengan akun Google agar catatan mood, habit, kalender, alarm, dan scrapbook tersinkron otomatis.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onJumpToTrackerDate(todayKey)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Buka Trackers
            </button>
            <button
              type="button"
              onClick={onJumpToCalendar}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold hover:border-[var(--primary)]"
            >
              <CalendarDays className="w-3.5 h-3.5 text-[var(--primary)]" /> Kalender &amp; Alarm
            </button>
            <button
              type="button"
              onClick={onJumpToScrapbook}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold hover:border-[var(--primary)]"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--primary)]" /> Tulis Jurnal
            </button>
          </div>
        </section>
      )}

      {/* Asymmetric Interactive Hero Bento: Quick Check-in + Multi-Ring Wellness Gauge */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Interactive Today Check-in & Connected Calendar/Alarm Strip */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Check-In Cepat Hari Ini</h2>
                <p className="text-xs text-[var(--text-muted)] font-mono-num mt-0.5">
                  {todayKey} · Klik langsung untuk memperbarui grafik analitik
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToTrackerDate(todayKey)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                Tracker Lengkap <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Mood Interactive Buttons */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-muted)]">Mood Hari Ini</span>
                <span className="font-mono-num font-semibold text-[var(--primary)]">
                  {todayLog?.mood ? `${todayLog.mood} / 5` : 'Belum dipilih'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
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
                      className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 rounded-xl border text-xs font-medium transition-all ${
                        active
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] ring-1 ring-[var(--primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--primary)]/50 hover:text-[var(--text-main)]'
                      }`}
                    >
                      {renderMoodGlyph(m.lvl)}
                      <span className="text-[11px] font-semibold">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Steps Presets */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <Footprints className="w-4 h-4 text-[var(--primary)]" />
                <span>Langkah Hari Ini:</span>
                <span className="font-mono-num font-semibold text-[var(--text-main)]">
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
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-medium border transition-colors ${
                        active
                          ? 'bg-[var(--primary)] text-white border-transparent'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
                      }`}
                    >
                      {val / 1000}k
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Connected Calendar & Alarm Strip */}
          <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold">
                    Agenda Hari Ini (<span className="font-mono-num">{todayEvents.length}</span>)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[190px]">
                    {todayEvents.length === 0
                      ? 'Belum ada agenda terjadwal'
                      : todayEvents.slice(0, 2).map((ev) => `${ev.time ? `${ev.time} ` : ''}${ev.title}`).join(' · ')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <AlarmClock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold">
                    Alarm Aktif (<span className="font-mono-num">{enabledAlarms.length}</span>)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[190px]">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-center hover:opacity-90"
            >
              Kalender &amp; Alarm <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Interactive Multi-Ring Wellness Gauge */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Indeks Keseimbangan</h2>
              <p className="text-xs text-[var(--text-muted)]">Klik cincin metrik untuk detail</p>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[var(--primary)]">
              {rings.overallScore}% Skor
            </span>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-3.5">
            {/* Concentric SVG Rings */}
            <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 160 160" className="w-36 h-36 -rotate-90" role="img" aria-label="Indeks Keseimbangan Wellness Rings">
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
                <span className="text-[10px] text-[var(--text-muted)] font-medium">
                  {activeRingDetail ? activeRingDetail.label.split(' ')[0] : 'Harmoni'}
                </span>
              </div>
            </div>

            {/* Interactive Ring Breakdown */}
            <div className="w-full space-y-1.5">
              {ringItems.map((ring) => {
                const selected = activeRing === ring.key;
                return (
                  <button
                    key={ring.key}
                    type="button"
                    onClick={() => setActiveRing((prev) => (prev === ring.key ? null : ring.key))}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-colors ${
                      selected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--primary)]/40'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{backgroundColor: ring.color}}
                      />
                      <span className="font-medium truncate">{ring.label}</span>
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--text-muted)] shrink-0">
                      {ring.valueLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Metrik Utama" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Rata-rata Mood</span>
            <Heart className="w-4 h-4 text-[var(--primary)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono-num">{summary.avgMood || '-'}</span>
            <span className="text-xs text-[var(--text-muted)]">/ 5.0</span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {summary.highSleepMoodAvg ? `Tidur >=7.5j: ${summary.highSleepMoodAvg}` : 'Isi Year in Pixels'}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Rata-rata Tidur</span>
            <Moon className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono-num">{summary.avgSleep || '-'}</span>
            <span className="text-xs text-[var(--text-muted)]">jam / malam</span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Langkah: <span className="font-mono-num">{summary.avgSteps.toLocaleString('id-ID')}</span>
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Konsistensi Habit</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono-num">{summary.habitRate}%</span>
            <span className="text-xs text-[var(--text-muted)]">target tercapai</span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Streak: <span className="font-mono-num">{workspace.profile.streakCount}</span> hari ·{' '}
            <span className="font-mono-num">{workspace.profile.weeklyXP}</span> XP
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Total Tabungan</span>
            <PiggyBank className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-bold font-mono-num boss-blur-target">
              Rp {summary.totalSavedRp.toLocaleString('id-ID')}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            <span className="font-mono-num">{activeSavings.length}</span> target aktif
          </p>
        </div>
      </section>

      {/* Main Analytical Grid: Correlation Scatter + Automated Insights */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold">{correlationData.meta.title}</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Koefisien Pearson r ={' '}
                  <span className="font-mono-num font-semibold text-[var(--text-main)]">
                    {correlationData.r !== null ? correlationData.r : 'Data belum cukup'}
                  </span>{' '}
                  · <span className="font-mono-num">{correlationData.points.length}</span> titik data
                </p>
              </div>

              <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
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
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      corrPair === id
                        ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive SVG Scatter Plot */}
            <div className="mt-5 relative">
              {correlationData.points.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl px-4 text-center">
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
                      strokeOpacity={0.45}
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
                        r={isSelected ? 7 : 5}
                        fill="var(--primary)"
                        fillOpacity={isSelected ? 1 : 0.72}
                        stroke="var(--bg-card)"
                        strokeWidth={1.5}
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
                <div className="mt-2 text-xs text-[var(--text-muted)] flex items-center gap-3">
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
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="text-base font-semibold">Temuan Analisis Mendalam</h2>
            </div>
            <ul className="mt-4 space-y-3">
              {summary.insights.length === 0 ? (
                <li className="text-sm text-[var(--text-muted)]">
                  Catat minimal 3 hari tracker untuk melihat temuan korelasi otomatis.
                </li>
              ) : (
                summary.insights.map((ins, i) => (
                  <li
                    key={i}
                    className="text-sm leading-relaxed pb-3 border-b border-[var(--border-subtle)] last:border-b-0 last:pb-0 flex items-start gap-2.5"
                  >
                    <Check className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5" />
                    <span>{ins}</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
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
                    className="text-xs px-2.5 py-1 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] font-medium hover:opacity-85 transition-opacity"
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
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold">
              Mozaik Piksel Tahunan ({activeYear}) — Klik Tanggal untuk Inspeksi
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Menggunakan palet piksel senada ({TRACKER_PALETTES[workspace.profile.trackerPalette || 'default'].label})
            </p>
          </div>

          <div className="flex flex-wrap gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mosaicLayer === id
                    ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* 12x31 Grid */}
          <div className="xl:col-span-8 overflow-x-auto">
            <div className="min-w-[320px]">
              <div className="grid grid-cols-[28px_repeat(12,minmax(18px,1fr))] gap-1 mb-1">
                <span />
                {MONTH_LETTERS.map((m, idx) => (
                  <span key={idx} className="text-center text-[11px] font-semibold text-[var(--text-muted)]">
                    {m}
                  </span>
                ))}
              </div>
              <div className="space-y-1">
                {Array.from({length: 31}, (_, dIdx) => {
                  const dayNum = dIdx + 1;
                  return (
                    <div key={dayNum} className="grid grid-cols-[28px_repeat(12,minmax(18px,1fr))] gap-1 items-center">
                      <span className="text-[10px] font-mono-num text-[var(--text-muted)] text-right pr-1">
                        {dayNum}
                      </span>
                      {MONTH_LETTERS.map((_, mIdx) => {
                        const daysInMonth = new Date(activeYear, mIdx + 1, 0).getDate();
                        if (dayNum > daysInMonth) {
                          return <span key={mIdx} className="h-4 rounded-[3px] opacity-0" />;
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
                            className={`relative overflow-visible h-4 w-full rounded-[3px] transition-transform hover:scale-110 ${
                              color ? '' : 'bg-slate-100 dark:bg-slate-800'
                            } ${isSel ? 'ring-2 ring-[var(--primary)] ring-offset-1' : ''} ${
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

          {/* Day Inspector Panel */}
          <div className="xl:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--primary)]" />
                <h3 className="text-sm font-semibold font-mono-num">{selectedDay}</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToTrackerDate(selectedDay)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline"
                >
                  Edit <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                {inspectedLog && (
                  <button
                    type="button"
                    onClick={() => onDeleteLog(selectedDay)}
                    aria-label={`Hapus catatan tanggal ${selectedDay}`}
                    title="Hapus catatan tanggal ini"
                    className="p-1 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {!inspectedLog ? (
              <p className="text-sm text-[var(--text-muted)]">
                Belum ada catatan tracker pada tanggal ini. Klik &ldquo;Edit&rdquo; untuk mulai mengisi.
              </p>
            ) : (
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Mood</dt>
                  <dd className="font-mono-num font-medium">{inspectedLog.mood ? `${inspectedLog.mood} / 5` : '-'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Durasi Tidur</dt>
                  <dd className="font-mono-num font-medium">
                    {inspectedLog.sleepHours
                      ? `${inspectedLog.sleepHours} jam (${inspectedLog.sleepStart}–${inspectedLog.sleepEnd})`
                      : '-'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Langkah</dt>
                  <dd className="font-mono-num font-medium">
                    {inspectedLog.steps ? inspectedLog.steps.toLocaleString('id-ID') : '-'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Workout</dt>
                  <dd className="font-medium capitalize">{inspectedLog.workout || '-'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Self-Care</dt>
                  <dd className="font-medium capitalize">{inspectedLog.selfCare || '-'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--text-muted)]">Tingkat Stres</dt>
                  <dd className="font-medium capitalize">{inspectedLog.anxiety || '-'}</dd>
                </div>
                {inspectedLog.affirmation && (
                  <div className="pt-2 border-t border-[var(--border-subtle)]">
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
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Ritme 14 Hari Terakhir</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Target ideal: 7.5 jam tidur &amp; 8.000 langkah
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setRhythmMode('area')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  rhythmMode === 'area'
                    ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Area Mood &amp; Tidur
              </button>
              <button
                type="button"
                onClick={() => setRhythmMode('bars')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  rhythmMode === 'bars'
                    ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Batang Tidur &amp; Langkah
              </button>
            </div>
          </div>

          {recent14.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl px-4">
              Belum ada log tidur, mood, atau langkah. Gunakan Check-In Cepat di atas atau menu Trackers.
            </div>
          ) : rhythmMode === 'area' && areaChart ? (
            <div className="space-y-3">
              <svg
                viewBox={`0 0 ${areaChart.w} ${areaChart.h}`}
                className="w-full h-44 overflow-visible"
                role="img"
                aria-label="Grafik area mood dan tidur 14 hari terakhir"
              >
                <defs>
                  <linearGradient id="bindexelAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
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
                        r={isSel ? 5.5 : 4}
                        fill="var(--primary)"
                        stroke="var(--bg-card)"
                        strokeWidth={1.5}
                        className="cursor-pointer"
                        onClick={() => setSelectedDay(c.log.date)}
                      />
                      <circle
                        cx={c.x}
                        cy={c.sleepY}
                        r={isSel ? 4.5 : 3}
                        fill="#0EA5E9"
                        stroke="var(--bg-card)"
                        strokeWidth={1}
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
                    className={`w-full grid grid-cols-[58px_1fr_64px] items-center gap-3 text-xs text-left rounded-lg p-1 transition-colors ${
                      log.date === selectedDay ? 'bg-[var(--primary-soft)]' : 'hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    <span className="font-mono-num text-[var(--text-muted)]">{log.date.slice(5)}</span>
                    <div className="space-y-1">
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{
                            width: `${sleepPct}%`,
                            backgroundColor: i % 2 === 0 ? palette.sleepBar : palette.sleepBarAlt,
                          }}
                          className="h-full rounded-full transition-all"
                        />
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Performa Habit Mini-Calendars</h2>
              <Activity className="w-4 h-4 text-[var(--primary)]" />
            </div>
            {activeHabits.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-muted)]">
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
                    <div key={h.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium inline-flex items-center gap-1.5">
                          <ModuleIcon name={h.iconEmoji} className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                          <span>{h.habitName}</span>
                        </span>
                        <span className="font-mono-num text-[var(--text-muted)]">
                          {h.completedDates.length}/{h.targetDaysPerMonth} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{width: `${pct}%`, backgroundColor: 'var(--primary)'}}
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
            <h3 className="text-sm font-semibold">Proyeksi Target Tabungan</h3>
            {activeSavings.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Belum ada target tabungan aktif. Buat target di menu Trackers → Tabungan Visual.
              </p>
            ) : (
              <div className="mt-3 space-y-3 boss-blur-target">
                {activeSavings.map((goal) => {
                  const st = calculateSavingsStats(goal);
                  return (
                    <div key={goal.id} className="space-y-1.5">
                      <div className="flex justify-between text-xs gap-2">
                        <span className="font-medium truncate">{goal.goalName}</span>
                        <span className="font-mono-num text-[var(--primary)] font-semibold shrink-0">
                          {st.percent}% · Est: {st.estimatedDateStr || '-'}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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
