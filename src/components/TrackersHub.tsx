import React, {useEffect, useMemo, useState} from 'react';
import {
  AlarmClock,
  Check,
  CheckCircle2,
  Edit3,
  Footprints,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {MODULE_ICON_OPTIONS, ModuleIcon} from './ModuleIcon';
import {TRACKER_PALETTES} from '../data/palettes';
import type {
  AnxietyLevel,
  HabitCalendar,
  LinkedModuleId,
  MoodShape,
  SavingsGoal,
  SelfCareLevel,
  StepLogEntry,
  StudyGoal,
  TrackerLog,
  TrackerPaletteId,
  WorkoutLevel,
  WorkspaceState,
} from '../types/pixelbind';
import {
  calculateSavingsStats,
  calculateSleepHours,
  generateSavingsBoxes,
  toDateKey,
} from '../utils/analytics';
import {audioEngine} from '../utils/audio';
import {
  estimateStepsFromAccelMagnitude,
  haversineDistanceMeters,
  isNativeStepAvailable,
  queueOfflineStepUpdate,
  readNativeSteps,
  startBackgroundService,
  stopBackgroundService,
} from '../utils/stepBridge';

interface TrackersHubProps {
  workspace: WorkspaceState;
  selectedDate: string;
  todayKey?: string;
  onSelectDate: (date: string) => void;
  onUpdateLog: (date: string, patch: Partial<TrackerLog>) => void;
  onDeleteLog: (date: string) => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onSetHabits: (habits: HabitCalendar[]) => void;
  onSetSavings: (goals: SavingsGoal[]) => void;
  onSetStudyGoals: (goals: StudyGoal[]) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
  onOpenSpiritual: () => void;
  onOpenStudyHub?: () => void;
  onSaveStepLog?: (entry: StepLogEntry) => void;
  onJumpToCalendarAlarm: (module: LinkedModuleId, label: string) => void;
}

const TodayPinIcon: React.FC<{className?: string}> = ({className = 'w-3.5 h-3.5'}) => (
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

type TrackerSubTab =
  | 'pixels'
  | 'habits'
  | 'illustrated_mood'
  | 'savings'
  | 'sleep_steps'
  | 'affirmation_study';

const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const PASTEL_AFFIRMATION_ROWS = ['#FEF3C7', '#FCE7F3', '#DBEAFE', '#EDE9FE', '#DCFCE7'];

export const TrackersHub: React.FC<TrackersHubProps> = ({
  workspace,
  selectedDate,
  todayKey,
  onSelectDate,
  onUpdateLog,
  onDeleteLog,
  onUpdateProfile,
  onSetHabits,
  onSetSavings,
  onSetStudyGoals,
  onSoftDeleteToast,
  onOpenSpiritual,
  onOpenStudyHub,
  onSaveStepLog,
  onJumpToCalendarAlarm,
}) => {
  const liveTodayKey = todayKey || toDateKey();
  const [subTab, setSubTab] = useState<TrackerSubTab>('pixels');
  const [motionActive, setMotionActive] = useState(false);
  const [gpsActive, setGpsActive] = useState(false);
  const [stepDistanceM, setStepDistanceM] = useState(0);
  const [stepStatus, setStepStatus] = useState<
    'manual' | 'detecting' | 'waiting_permission' | 'offline'
  >('manual');
  const lastAccelMagRef = React.useRef(9.8);
  const lastPeakMsRef = React.useRef(0);
  const lastGpsPosRef = React.useRef<{lat: number; lon: number} | null>(null);
  const milestoneNotifiedRef = React.useRef<number>(0);

  const persistSteps = (nextSteps: number, source: StepLogEntry['source'], distM = stepDistanceM) => {
    onUpdateLog(liveTodayKey, {steps: nextSteps});
    const entry: StepLogEntry = {
      id: liveTodayKey,
      date: liveTodayKey,
      steps: nextSteps,
      distanceMeters: Math.round(distM),
      source,
      targetSteps: 10000,
      updatedAtMs: Date.now(),
    };
    if (navigator.onLine) {
      onSaveStepLog?.(entry);
    } else {
      queueOfflineStepUpdate(entry);
      setStepStatus('offline');
    }
    if (nextSteps >= 10000 && milestoneNotifiedRef.current < 10000) {
      milestoneNotifiedRef.current = 10000;
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('Target 10.000 Langkah Tercapai!', {
            body: 'Luar biasa! Kamu sudah mencapai 10.000 langkah hari ini.',
          });
        } catch {
          // ignore iframe block
        }
      }
    }
  };

  useEffect(() => {
    if (!motionActive) return;
    let cancelled = false;
    const enable = async () => {
      if (isNativeStepAvailable()) {
        const started = await startBackgroundService();
        if (started && !cancelled) {
          setStepStatus('detecting');
          const native = await readNativeSteps(liveTodayKey);
          if (native) persistSteps(native.steps, 'native', native.distanceMeters || 0);
        }
        return;
      }
      const dm = window.DeviceMotionEvent as unknown as {requestPermission?: () => Promise<string>};
      if (typeof dm?.requestPermission === 'function') {
        setStepStatus('waiting_permission');
        try {
          const perm = await dm.requestPermission();
          if (perm !== 'granted') {
            setMotionActive(false);
            setStepStatus('manual');
            return;
          }
        } catch {
          setMotionActive(false);
          setStepStatus('manual');
          return;
        }
      }
      if (!cancelled) setStepStatus(navigator.onLine ? 'detecting' : 'offline');
    };
    void enable();

    const onMotion = (ev: DeviceMotionEvent) => {
      const a = ev.accelerationIncludingGravity;
      if (!a) return;
      const mag = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
      const res = estimateStepsFromAccelMagnitude(
        mag,
        lastAccelMagRef.current,
        lastPeakMsRef.current,
        Date.now()
      );
      lastAccelMagRef.current = mag;
      lastPeakMsRef.current = res.nextPeakMs;
      if (res.detected) {
        const curr = workspace.logs[liveTodayKey]?.steps || 0;
        persistSteps(curr + 1, 'motion');
      }
    };
    window.addEventListener('devicemotion', onMotion);
    return () => {
      cancelled = true;
      window.removeEventListener('devicemotion', onMotion);
      if (isNativeStepAvailable()) void stopBackgroundService();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionActive, liveTodayKey]);

  useEffect(() => {
    if (!gpsActive || !navigator.geolocation) return;
    setStepStatus(navigator.onLine ? 'detecting' : 'offline');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const {latitude, longitude} = pos.coords;
        if (lastGpsPosRef.current) {
          const d = haversineDistanceMeters(
            lastGpsPosRef.current.lat,
            lastGpsPosRef.current.lon,
            latitude,
            longitude
          );
          if (d >= 3 && d < 120) {
            setStepDistanceM((prev) => {
              const nextDist = prev + d;
              const estSteps = Math.round(d / 0.75);
              if (estSteps > 0) {
                const curr = workspace.logs[liveTodayKey]?.steps || 0;
                persistSteps(curr + estSteps, 'gps', nextDist);
              }
              return nextDist;
            });
          }
        }
        lastGpsPosRef.current = {lat: latitude, lon: longitude};
      },
      () => setGpsActive(false),
      {enableHighAccuracy: true, maximumAge: 5000}
    );
    return () => navigator.geolocation.clearWatch(watchId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsActive, liveTodayKey]);
  const [pixelMode, setPixelMode] = useState<'mood' | 'workout' | 'selfCare' | 'anxiety' | 'veggie'>('mood');
  const [moodShape, setMoodShape] = useState<MoodShape>('pumpkin');
  const [reflectionPrompt, setReflectionPrompt] = useState<string | null>(null);
  const [reflectionText, setReflectionText] = useState('');

  // Habit CRUD state
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitEmoji, setNewHabitEmoji] = useState('sparkles');
  const [newHabitTarget, setNewHabitTarget] = useState(25);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editHabitName, setEditHabitName] = useState('');
  const [editHabitEmoji, setEditHabitEmoji] = useState('sparkles');
  const [editHabitTarget, setEditHabitTarget] = useState(25);

  // Savings Auto-Generator + Edit state
  const [savName, setSavName] = useState('');
  const [savAmount, setSavAmount] = useState(3000000);
  const [savDays, setSavDays] = useState(90);
  const [savMode, setSavMode] = useState<'auto' | 'manual'>('auto');
  const [manualAmountsText, setManualAmountsText] = useState('50000, 100000, 50000, 150000');
  const [editingSavId, setEditingSavId] = useState<string | null>(null);
  const [editSavName, setEditSavName] = useState('');
  const [editSavAmount, setEditSavAmount] = useState(0);

  // Study & Pomodoro + Edit state
  const [newTopic, setNewTopic] = useState('');
  const [newStudyMins, setNewStudyMins] = useState(50);
  const [editingStudyId, setEditingStudyId] = useState<string | null>(null);
  const [editStudyTopic, setEditStudyTopic] = useState('');
  const [editStudyTargetMins, setEditStudyTargetMins] = useState(50);
  const [editStudyDoneMins, setEditStudyDoneMins] = useState(0);

  const [focusMins, setFocusMins] = useState(25);
  const [breakMins, setBreakMins] = useState(5);
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [isBreakPhase, setIsBreakPhase] = useState(false);
  const [ambientOn, setAmbientOn] = useState(false);
  const [activeStudyId, setActiveStudyId] = useState<string | null>(null);

  const paletteId = workspace.profile.trackerPalette || 'default';
  const palette = TRACKER_PALETTES[paletteId].colors;
  const activeLog = workspace.logs[selectedDate] || {date: selectedDate};

  const activeYear = Number(selectedDate.slice(0, 4)) || new Date().getFullYear();
  const activeMonthIdx = (Number(selectedDate.slice(5, 7)) || 1) - 1;
  const daysInActiveMonth = new Date(activeYear, activeMonthIdx + 1, 0).getDate();

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          audioEngine.playGong();
          if (!isBreakPhase) {
            // Completed focus session: log minutes to active study goal
            const goals = workspace.studyGoals.filter((g) => !g.deletedAt);
            const targetGoal = goals.find((g) => g.id === activeStudyId) || goals.find((g) => !g.completed);
            if (targetGoal) {
              const updated = workspace.studyGoals.map((g) => {
                if (g.id !== targetGoal.id) return g;
                const nextMins = g.completedMinutes + focusMins;
                return {
                  ...g,
                  completedMinutes: nextMins,
                  completed: nextMins >= g.targetMinutes,
                };
              });
              onSetStudyGoals(updated);
            }
            setIsBreakPhase(true);
            return breakMins * 60;
          } else {
            setIsBreakPhase(false);
            setTimerRunning(false);
            audioEngine.stopAmbient();
            setAmbientOn(false);
            return focusMins * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, isBreakPhase, focusMins, breakMins, activeStudyId, workspace.studyGoals, onSetStudyGoals]);

  useEffect(() => {
    return () => {
      audioEngine.stopAmbient();
    };
  }, []);

  const toggleAmbient = () => {
    if (ambientOn) {
      audioEngine.stopAmbient();
      setAmbientOn(false);
    } else {
      audioEngine.startRainAmbient();
      setAmbientOn(true);
    }
  };

  const activeHabits = workspace.habits.filter((h) => !h.deletedAt);
  const activeSavings = workspace.savingsGoals.filter((g) => !g.deletedAt);
  const activeStudies = workspace.studyGoals.filter((g) => !g.deletedAt);

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;
    const created: HabitCalendar = {
      id: `hab_${Date.now()}`,
      habitName: newHabitName.trim(),
      iconEmoji: newHabitEmoji || 'sparkles',
      targetDaysPerMonth: Math.max(1, Math.min(31, newHabitTarget)),
      completedDates: [],
      createdAtMs: Date.now(),
    };
    onSetHabits([...workspace.habits, created]);
    setNewHabitName('');
    audioEngine.playClick();
  };

  const toggleHabitDay = (habitId: string, dk: string) => {
    audioEngine.playClick();
    onSetHabits(
      workspace.habits.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(dk);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== dk)
            : [...h.completedDates, dk],
        };
      })
    );
  };

  const deleteHabit = (habitId: string) => {
    const prev = workspace.habits;
    onSetHabits(
      workspace.habits.map((h) =>
        h.id === habitId ? {...h, deletedAt: new Date().toISOString()} : h
      )
    );
    onSoftDeleteToast('Habit dipindahkan ke Tempat Sampah', () => onSetHabits(prev));
  };

  const handleAddSavings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!savName.trim()) return;
    const boxes =
      savMode === 'auto'
        ? generateSavingsBoxes(savAmount, savDays)
        : manualAmountsText
            .split(',')
            .map((s) => Number(s.trim()))
            .filter((n) => n > 0)
            .map((amt, idx) => ({id: `mbox-${idx + 1}`, amount: amt, checked: false}));
    if (boxes.length === 0) return;

    const totalTarget =
      savMode === 'auto' ? savAmount : boxes.reduce((s, b) => s + b.amount, 0);

    const newGoal: SavingsGoal = {
      id: `sav_${Date.now()}`,
      goalName: savName.trim(),
      targetAmount: totalTarget,
      mode: savMode,
      durationDays: savMode === 'auto' ? savDays : boxes.length,
      boxes,
      createdAtMs: Date.now(),
    };
    onSetSavings([...workspace.savingsGoals, newGoal]);
    setSavName('');
    audioEngine.playClick();
  };

  const toggleSavingsBox = (goalId: string, boxId: string) => {
    audioEngine.playClick();
    onSetSavings(
      workspace.savingsGoals.map((g) => {
        if (g.id !== goalId) return g;
        return {
          ...g,
          boxes: g.boxes.map((b) =>
            b.id === boxId
              ? {...b, checked: !b.checked, checkedAt: !b.checked ? toDateKey() : undefined}
              : b
          ),
        };
      })
    );
  };

  const handleMoodPick = (dk: string, level: number) => {
    audioEngine.playMarkerStroke();
    onUpdateLog(dk, {mood: level});
    if (level <= 2) {
      setReflectionPrompt(`Tanggal ${dk}: Mau tulis 1 hal yang bikin berat hari ini?`);
    } else {
      setReflectionPrompt(null);
    }
  };

  const saveSleepRange = (start: string, end: string) => {
    const hours = calculateSleepHours(start, end);
    onUpdateLog(selectedDate, {sleepStart: start, sleepEnd: end, sleepHours: hours});
    audioEngine.playMarkerStroke();
  };

  // Monthly Affirmations for activeMonthIdx
  const monthDaysArray = useMemo(
    () =>
      Array.from({length: daysInActiveMonth}, (_, i) => {
        const d = String(i + 1).padStart(2, '0');
        const m = String(activeMonthIdx + 1).padStart(2, '0');
        return `${activeYear}-${m}-${d}`;
      }),
    [activeYear, activeMonthIdx, daysInActiveMonth]
  );

  return (
    <div className="space-y-6">
      {/* Top Bar: Selected Date + Palette Swapper */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5">
        <div>
          <h1 className="font-editorial text-2xl font-bold">12 Visual Bullet Journal Trackers</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Palet piksel senada (tone-on-tone) · Setiap klik langsung tersinkron ke analitik &amp; streak
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium">
            <span className="text-[var(--text-muted)]">Tanggal Aktif:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => onSelectDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
            />
          </label>

          <label className="flex items-center gap-2 text-xs font-medium">
            <span className="text-[var(--text-muted)]">Palet Tracker:</span>
            <select
              value={paletteId}
              onChange={(e) => onUpdateProfile({trackerPalette: e.target.value as TrackerPaletteId})}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            >
              {Object.entries(TRACKER_PALETTES).map(([id, cfg]) => (
                <option key={id} value={id}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Tracker Sub-Navigation */}
      <div
        role="tablist"
        aria-label="Pilih kategori tracker"
        className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-[var(--border-subtle)]"
      >
        {(
          [
            ['pixels', '1–4. Year in Pixels & Grid Tahunan'],
            ['habits', '5. Habit Mini-Calendars'],
            ['illustrated_mood', '6. Illustrated Mood'],
            ['savings', '7. Tabungan Visual'],
            ['sleep_steps', '8–9. Sleep & Step Bars'],
            ['affirmation_study', '10–12. Afirmasi, Ibadah & Study'],
          ] as Array<[TrackerSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === id
                ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 1-4: Annual Pixel Grids (Mood, Workout, Self-Care, Anxiety, Veggie) */}
      {subTab === 'pixels' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Input Cepat ({selectedDate})</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Pilih jenis tracker piksel dan ketuk level hari ini
                </p>
              </div>
              {workspace.logs[selectedDate] && (
                <button
                  type="button"
                  onClick={() => onDeleteLog(selectedDate)}
                  title="Hapus/reset log tanggal ini"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                >
                  <Trash2 className="w-3 h-3" /> Reset Tgl
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['mood', 'Mood'],
                  ['workout', 'Workout'],
                  ['selfCare', 'Self-Care'],
                  ['anxiety', 'Anxiety'],
                  ['veggie', 'Sayur & Buah'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPixelMode(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    pixelMode === id
                      ? 'bg-[var(--primary)] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {pixelMode === 'mood' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">Level Mood (1–5)</p>
                {[
                  {lvl: 5, label: 'Level 5 · Super Happy'},
                  {lvl: 4, label: 'Level 4 · Happy'},
                  {lvl: 3, label: 'Level 3 · Neutral'},
                  {lvl: 2, label: 'Level 2 · Tired'},
                  {lvl: 1, label: 'Level 1 · Sad / Stressed'},
                ].map((opt) => (
                  <button
                    key={opt.lvl}
                    type="button"
                    onClick={() => handleMoodPick(selectedDate, opt.lvl)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-all ${
                      activeLog.mood === opt.lvl
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border-subtle)] hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      style={{backgroundColor: palette.mood[opt.lvl - 1]}}
                      className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}

            {pixelMode === 'workout' && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">Intensitas Olahraga</p>
                {(
                  [
                    ['intense', 'Intense Workout'],
                    ['normal', 'Normal Workout'],
                    ['light', 'Light Stretching / Jalan Santai'],
                    ['rest', 'Rest Day'],
                  ] as Array<[WorkoutLevel, string]>
                ).map(([lvl, label]) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      audioEngine.playMarkerStroke();
                      onUpdateLog(selectedDate, {workout: lvl});
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left text-xs font-medium ${
                      activeLog.workout === lvl
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <span
                      style={{backgroundColor: palette.workout[lvl]}}
                      className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                    />
                    <span>{label}</span>
                  </button>
                ))}
                <input
                  type="text"
                  placeholder="Catatan jenis olahraga (mis. Pilates 30m)..."
                  value={activeLog.workoutNote || ''}
                  onChange={(e) => onUpdateLog(selectedDate, {workoutNote: e.target.value})}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                />
              </div>
            )}

            {pixelMode === 'selfCare' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">Self-Care &amp; Shower</p>
                {(
                  [
                    ['everything', 'Everything Shower (Lulur + Masker + Keramas)'],
                    ['hair', 'Hair Wash + Shower'],
                    ['normal', 'Normal Shower'],
                    ['skip', 'Skip / Minimal Care'],
                  ] as Array<[SelfCareLevel, string]>
                ).map(([lvl, label]) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      audioEngine.playMarkerStroke();
                      onUpdateLog(selectedDate, {selfCare: lvl});
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left text-xs font-medium ${
                      activeLog.selfCare === lvl
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <span
                      style={{backgroundColor: palette.selfCare[lvl]}}
                      className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                    />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}

            {pixelMode === 'anxiety' && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">Anxiety &amp; Stress Level</p>
                {(
                  [
                    ['none', 'None (Tenang)'],
                    ['low', 'Low (Cemas Ringan)'],
                    ['medium', 'Medium (Lumayan Tertekan)'],
                    ['high', 'High (Overthinking Berat)'],
                  ] as Array<[AnxietyLevel, string]>
                ).map(([lvl, label]) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      audioEngine.playMarkerStroke();
                      onUpdateLog(selectedDate, {anxiety: lvl});
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left text-xs font-medium ${
                      activeLog.anxiety === lvl
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <span
                      style={{backgroundColor: palette.anxiety[lvl]}}
                      className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                    />
                    <span>{label}</span>
                  </button>
                ))}
                <input
                  type="text"
                  placeholder="Pemicu stres (opsional)..."
                  value={activeLog.anxietyNote || ''}
                  onChange={(e) => onUpdateLog(selectedDate, {anxietyNote: e.target.value})}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                />
              </div>
            )}

            {pixelMode === 'veggie' && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Veggie &amp; Fruit Tracker (Porsi/Hari)
                </p>
                {[6, 5, 4, 3, 2, 1, 0].map((serves) => (
                  <button
                    key={serves}
                    type="button"
                    onClick={() => {
                      audioEngine.playMarkerStroke();
                      onUpdateLog(selectedDate, {veggieServes: serves});
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl border text-left text-xs font-medium ${
                      activeLog.veggieServes === serves
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <span
                      style={{backgroundColor: palette.veggie[serves]}}
                      className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                    />
                    <span>{serves === 6 ? '6+ porsi' : serves === 0 ? 'None' : `${serves} porsi`}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 12x31 Grid */}
          <div className="xl:col-span-8 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 overflow-x-auto">
            <h3 className="text-sm font-semibold mb-4">
              Grid 12 Bulan × 31 Hari ({activeYear}) — Klik kotak mana saja untuk memilih &amp; mewarnai tanggal
            </h3>
            <div className="min-w-[360px]">
              <div className="grid grid-cols-[28px_repeat(12,minmax(20px,1fr))] gap-1 mb-1">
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
                    <div key={dayNum} className="grid grid-cols-[28px_repeat(12,minmax(20px,1fr))] gap-1 items-center">
                      <span className="text-[10px] font-mono-num text-[var(--text-muted)] text-right pr-1">
                        {dayNum}
                      </span>
                      {MONTH_LETTERS.map((_, mIdx) => {
                        const daysInM = new Date(activeYear, mIdx + 1, 0).getDate();
                        if (dayNum > daysInM) return <span key={mIdx} className="h-4 opacity-0" />;
                        const dk = `${activeYear}-${String(mIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                        const log = workspace.logs[dk];
                        let color: string | undefined;
                        if (log) {
                          if (pixelMode === 'mood' && log.mood) color = palette.mood[log.mood - 1];
                          else if (pixelMode === 'workout' && log.workout) color = palette.workout[log.workout];
                          else if (pixelMode === 'selfCare' && log.selfCare) color = palette.selfCare[log.selfCare];
                          else if (pixelMode === 'anxiety' && log.anxiety) color = palette.anxiety[log.anxiety];
                          else if (pixelMode === 'veggie' && log.veggieServes !== undefined) color = palette.veggie[log.veggieServes];
                        }
                        const isSel = dk === selectedDate;
                        const isToday = dk === liveTodayKey;
                        return (
                          <button
                            key={dk}
                            type="button"
                            onClick={() => onSelectDate(dk)}
                            aria-label={`Pilih tanggal ${dk}${isToday ? ' (Hari Ini)' : ''}`}
                            title={isToday ? `${dk} — Hari Ini` : dk}
                            style={{backgroundColor: color}}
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
        </div>
      )}

      {/* 5: Habit Mini-Calendars */}
      {subTab === 'habits' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddHabit}
            className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                Nama Kebiasaan Baru
              </label>
              <input
                type="text"
                required
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
                placeholder="Contoh: Minum Air 2L, Baca 10 Halaman..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              />
            </div>
            <div className="w-full sm:w-auto">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Ikon Vektor</label>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {MODULE_ICON_OPTIONS.slice(0, 8).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewHabitEmoji(opt.id)}
                    title={opt.label}
                    aria-label={`Pilih ikon ${opt.label}`}
                    className={`p-1.5 rounded-lg transition-colors ${
                      newHabitEmoji === opt.id
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <ModuleIcon name={opt.id} className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            </div>
            <div className="w-28">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">Target/Bln</label>
              <input
                type="number"
                min={1}
                max={31}
                value={newHabitTarget}
                onChange={(e) => setNewHabitTarget(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono-num"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Tambah Habit
            </button>
          </form>

          {activeHabits.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-dashed border-[var(--border-subtle)] p-10 text-center space-y-1.5">
              <p className="text-sm font-semibold">Belum ada Habit Mini-Calendar</p>
              <p className="text-xs text-[var(--text-muted)]">
                Tambahkan kebiasaan harian pertamamu melalui formulir di atas untuk mulai melacak konsistensi 1–31 hari.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {activeHabits.map((h) => {
                const monthPrefix = selectedDate.slice(0, 7);
                const doneInMonth = h.completedDates.filter((d) => d.startsWith(monthPrefix)).length;
                const isEditing = editingHabitId === h.id;
                return (
                  <div
                    key={h.id}
                    className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4"
                  >
                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                          {MODULE_ICON_OPTIONS.slice(0, 8).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEditHabitEmoji(opt.id)}
                              aria-label={`Edit ikon ${opt.label}`}
                              className={`p-1 rounded ${
                                editHabitEmoji === opt.id
                                  ? 'bg-[var(--primary)] text-white'
                                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                              }`}
                            >
                              <ModuleIcon name={opt.id} className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={editHabitName}
                          onChange={(e) => setEditHabitName(e.target.value)}
                          aria-label="Edit nama habit"
                          className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          max={31}
                          value={editHabitTarget}
                          onChange={(e) => setEditHabitTarget(Number(e.target.value))}
                          aria-label="Edit target hari"
                          className="w-16 px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!editHabitName.trim()) return;
                            onSetHabits(
                              workspace.habits.map((item) =>
                                item.id === h.id
                                  ? {
                                      ...item,
                                      habitName: editHabitName.trim(),
                                      iconEmoji: editHabitEmoji || 'sparkles',
                                      targetDaysPerMonth: Math.max(1, Math.min(31, editHabitTarget)),
                                    }
                                  : item
                              )
                            );
                            setEditingHabitId(null);
                          }}
                          aria-label="Simpan edit habit"
                          className="p-1.5 rounded-lg bg-[var(--primary)] text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingHabitId(null)}
                          aria-label="Batal edit habit"
                          className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-patrick text-lg font-bold inline-flex items-center gap-1.5">
                            <ModuleIcon name={h.iconEmoji} className="w-4 h-4 text-[var(--primary)] shrink-0" />
                            <span>{h.habitName}</span>
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] font-mono-num">
                            {doneInMonth} / {h.targetDaysPerMonth} hari bulan {monthPrefix}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onJumpToCalendarAlarm('trackers', `Habit: ${h.habitName}`)}
                            title="Pasang alarm pengingat untuk habit ini"
                            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                          >
                            <AlarmClock className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingHabitId(h.id);
                              setEditHabitName(h.habitName);
                              setEditHabitEmoji(h.iconEmoji);
                              setEditHabitTarget(h.targetDaysPerMonth);
                            }}
                            aria-label={`Edit habit ${h.habitName}`}
                            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteHabit(h.id)}
                            aria-label={`Hapus habit ${h.habitName}`}
                            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Responsive mini grid 1-31 (7 cols mobile, 11 cols tablet/desktop) */}
                    <div className="grid grid-cols-7 sm:grid-cols-11 gap-1">
                      {monthDaysArray.map((dk, idx) => {
                        const done = h.completedDates.includes(dk);
                        const isToday = dk === liveTodayKey;
                        return (
                          <button
                            key={dk}
                            type="button"
                            onClick={() => toggleHabitDay(h.id, dk)}
                            style={done ? {backgroundColor: palette.stepBar, color: '#ffffff'} : undefined}
                            title={isToday ? `${dk} — Hari Ini` : dk}
                            className={`relative overflow-visible h-8 rounded-md text-[11px] font-mono-num font-medium border transition-colors ${
                              done
                                ? 'border-transparent'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--primary)]'
                            } ${isToday ? 'ring-1 ring-rose-500/80' : ''}`}
                          >
                            {isToday && (
                              <span className="absolute -top-1.5 -left-1.5 z-10 pointer-events-none">
                                <TodayPinIcon className="w-3.5 h-3.5" />
                              </span>
                            )}
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6: Illustrated Mood Tracker (Pumpkin, Cloud, Star, Cat Head) */}
      {subTab === 'illustrated_mood' && (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-patrick text-2xl font-bold">Illustrated Mood Tracker ({selectedDate.slice(0, 7)})</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Klik tiap ilustrasi harian untuk mewarnai sesuai level mood (1–5) dengan palet piksel senada
              </p>
            </div>
            <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {(
                [
                  ['pumpkin', 'Labu'],
                  ['cloud', 'Awan'],
                  ['star', 'Bintang'],
                  ['cat', 'Kucing'],
                ] as Array<[MoodShape, string]>
              ).map(([s, lbl]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setMoodShape(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                    moodShape === s ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-7 md:grid-cols-8 gap-4">
            {monthDaysArray.map((dk, idx) => {
              const moodVal = workspace.logs[dk]?.mood || 0;
              const fill = moodVal ? palette.mood[moodVal - 1] : 'transparent';
              const nextLevel = moodVal >= 5 ? 1 : moodVal + 1;
              const isToday = dk === liveTodayKey;
              return (
                <button
                  key={dk}
                  type="button"
                  onClick={() => handleMoodPick(dk, nextLevel)}
                  className={`relative overflow-visible flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                    isToday ? 'ring-1 ring-rose-500/80 bg-rose-50/40 dark:bg-rose-950/20' : ''
                  }`}
                  aria-label={`Tanggal ${idx + 1}${isToday ? ' (Hari Ini)' : ''}, Mood level ${moodVal || 'belum diisi'}`}
                >
                  {isToday && (
                    <span className="absolute -top-1.5 -left-1.5 z-10 pointer-events-none">
                      <TodayPinIcon className="w-4 h-4" />
                    </span>
                  )}
                  <svg viewBox="0 0 64 64" className="w-12 h-12">
                    {moodShape === 'pumpkin' && (
                      <g stroke="currentColor" strokeWidth="2.5" fill={fill}>
                        <path d="M30 14 C30 8, 35 8, 35 14" fill="none" />
                        <ellipse cx="32" cy="36" rx="22" ry="18" />
                        <ellipse cx="32" cy="36" rx="12" ry="18" fill="none" />
                      </g>
                    )}
                    {moodShape === 'cloud' && (
                      <path
                        d="M18 46 H48 A10 10 0 0 0 49 26 A14 14 0 0 0 22 22 A11 11 0 0 0 18 46 Z"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        fill={fill}
                      />
                    )}
                    {moodShape === 'star' && (
                      <polygon
                        points="32,8 39,24 56,25 43,37 47,54 32,45 17,54 21,37 8,25 25,24"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        fill={fill}
                      />
                    )}
                    {moodShape === 'cat' && (
                      <path
                        d="M14 22 L18 10 L26 18 H38 L46 10 L50 22 C54 28, 54 48, 32 52 C10 48, 10 28, 14 22 Z"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        fill={fill}
                      />
                    )}
                  </svg>
                  <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                    {idx + 1} {moodVal ? `· L${moodVal}` : ''}
                  </span>
                </button>
              );
            })}
          </div>

          {reflectionPrompt && (
            <div className="rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] p-4 space-y-2">
              <p className="text-sm font-medium text-[var(--primary)]">{reflectionPrompt}</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={reflectionText}
                  onChange={(e) => setReflectionText(e.target.value)}
                  placeholder="Tulis refleksi singkat dengan lembut..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateLog(selectedDate, {anxietyNote: reflectionText});
                    setReflectionPrompt(null);
                    setReflectionText('');
                  }}
                  className="px-4 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
                >
                  Simpan
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7: Savings / Tabungan Tracker */}
      {subTab === 'savings' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddSavings}
            className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4"
          >
            <h2 className="text-base font-semibold">Buat Target Tabungan (Auto-Generator / Manual)</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Nama Target (mis. Dana Darurat)"
                value={savName}
                onChange={(e) => setSavName(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              />
              <select
                value={savMode}
                onChange={(e) => setSavMode(e.target.value as 'auto' | 'manual')}
                className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              >
                <option value="auto">Auto-Generator Nominal Acak</option>
                <option value="manual">Manual Boxes</option>
              </select>
              {savMode === 'auto' ? (
                <>
                  <input
                    type="number"
                    min={10000}
                    step={10000}
                    value={savAmount}
                    onChange={(e) => setSavAmount(Number(e.target.value))}
                    placeholder="Nominal Target (Rp)"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono-num"
                  />
                  <input
                    type="number"
                    min={5}
                    max={365}
                    value={savDays}
                    onChange={(e) => setSavDays(Number(e.target.value))}
                    placeholder="Durasi (hari/kotak)"
                    className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono-num"
                  />
                </>
              ) : (
                <input
                  type="text"
                  value={manualAmountsText}
                  onChange={(e) => setManualAmountsText(e.target.value)}
                  placeholder="Pisahkan koma: 50000, 100000, ..."
                  className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono-num"
                />
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Generate Kotak Tabungan
            </button>
          </form>

          {activeSavings.length === 0 ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-dashed border-[var(--border-subtle)] p-10 text-center space-y-1.5">
              <p className="text-sm font-semibold">Belum ada Target Tabungan Visual</p>
              <p className="text-xs text-[var(--text-muted)]">
                Buat target tabunganmu di atas dan aplikasi akan memecahnya otomatis menjadi kotak-kotak nominal estetik.
              </p>
            </div>
          ) : (
            activeSavings.map((goal) => {
              const st = calculateSavingsStats(goal);
              const maxBox = Math.max(...goal.boxes.map((b) => b.amount), 1);
              const isEditingSav = editingSavId === goal.id;
              return (
                <div
                  key={goal.id}
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4 boss-blur-target"
                >
                  {isEditingSav ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editSavName}
                        onChange={(e) => setEditSavName(e.target.value)}
                        aria-label="Edit nama target tabungan"
                        className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                      />
                      <input
                        type="number"
                        min={10000}
                        step={10000}
                        value={editSavAmount}
                        onChange={(e) => setEditSavAmount(Number(e.target.value))}
                        aria-label="Edit nominal target"
                        className="w-36 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!editSavName.trim()) return;
                          onSetSavings(
                            workspace.savingsGoals.map((g) =>
                              g.id === goal.id
                                ? {
                                    ...g,
                                    goalName: editSavName.trim(),
                                    targetAmount: Math.max(10000, editSavAmount),
                                  }
                                : g
                            )
                          );
                          setEditingSavId(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSavId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold">{goal.goalName}</h3>
                        <p className="text-xs text-[var(--text-muted)] font-mono-num mt-0.5">
                          Terkumpul: Rp {st.collected.toLocaleString('id-ID')} / Rp{' '}
                          {goal.targetAmount.toLocaleString('id-ID')} ({st.percent}%) · Est:{' '}
                          {st.estimatedDateStr || '-'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onJumpToCalendarAlarm('trackers', `Tabungan: ${goal.goalName}`)}
                          title="Pasang pengingat nabung"
                          className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                        >
                          <AlarmClock className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSavId(goal.id);
                            setEditSavName(goal.goalName);
                            setEditSavAmount(goal.targetAmount);
                          }}
                          aria-label={`Edit target ${goal.goalName}`}
                          className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const prev = workspace.savingsGoals;
                            onSetSavings(
                              workspace.savingsGoals.map((g) =>
                                g.id === goal.id ? {...g, deletedAt: new Date().toISOString()} : g
                              )
                            );
                            onSoftDeleteToast('Target tabungan dihapus', () => onSetSavings(prev));
                          }}
                          aria-label={`Hapus target ${goal.goalName}`}
                          className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-1.5">
                    {goal.boxes.map((b) => {
                      const ratio = b.amount / maxBox;
                      const colorIdx = ratio > 0.75 ? 3 : ratio > 0.5 ? 2 : ratio > 0.25 ? 1 : 0;
                      const bg = b.checked ? palette.savings[colorIdx] : undefined;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => toggleSavingsBox(goal.id, b.id)}
                          style={bg ? {backgroundColor: bg} : undefined}
                          className={`py-2 px-1 rounded-lg border text-[11px] font-mono-num font-medium transition-transform active:scale-95 ${
                            b.checked
                              ? colorIdx >= 2
                                ? 'text-white border-transparent'
                                : 'text-slate-900 border-sky-400'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                          }`}
                        >
                          {Math.round(b.amount / 1000)}rb
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 8 & 9: Sleep & Step Trackers (Reference Image Match!) */}
      {subTab === 'sleep_steps' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Sleep Tracker 20:00-12:00 */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div>
              <h2 className="font-patrick text-2xl font-bold inline-flex items-center gap-2">
                <Moon className="w-5 h-5 text-[var(--primary)]" />
                <span>Sleep Tracker</span>
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Catat jam tidur (20.00–12.00) dengan kalkulasi durasi otomatis
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Jam Tidur</label>
                <input
                  type="time"
                  value={activeLog.sleepStart || '22:30'}
                  onChange={(e) => saveSleepRange(e.target.value, activeLog.sleepEnd || '06:30')}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Jam Bangun</label>
                <input
                  type="time"
                  value={activeLog.sleepEnd || '06:30'}
                  onChange={(e) => saveSleepRange(activeLog.sleepStart || '22:30', e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                />
              </div>
              <div className="flex flex-col justify-end">
                <div className="px-3 py-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-mono-num font-semibold text-center">
                  {activeLog.sleepHours || 0} jam
                </div>
              </div>
            </div>

            {/* 20.00 - 12.00 timeline table */}
            <div className="space-y-1 max-h-96 overflow-y-auto pr-1">
              <div className="grid grid-cols-[26px_1fr_44px] text-[10px] font-mono-num text-[var(--text-muted)] pb-1 border-b border-[var(--border-subtle)]">
                <span>Tgl</span>
                <div className="flex justify-between px-1">
                  <span>20</span><span>22</span><span>00</span><span>02</span><span>04</span><span>06</span><span>08</span><span>10</span><span>12</span>
                </div>
                <span className="text-right">JAM</span>
              </div>
              {monthDaysArray.map((dk, idx) => {
                const l = workspace.logs[dk];
                let leftPct = 0;
                let widthPct = 0;
                if (l?.sleepStart && l?.sleepHours) {
                  const [sh, sm] = l.sleepStart.split(':').map(Number);
                  let offsetHours = sh + sm / 60 - 20;
                  if (offsetHours < 0) offsetHours += 24;
                  leftPct = Math.max(0, Math.min(100, (offsetHours / 16) * 100));
                  widthPct = Math.max(4, Math.min(100 - leftPct, (l.sleepHours / 16) * 100));
                }
                const isToday = dk === liveTodayKey;
                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => onSelectDate(dk)}
                    className={`relative overflow-visible w-full grid grid-cols-[26px_1fr_44px] items-center gap-1 text-left py-0.5 rounded ${
                      dk === selectedDate ? 'bg-[var(--primary-soft)]' : ''
                    } ${isToday ? 'ring-1 ring-rose-500/70' : ''}`}
                  >
                    {isToday && (
                      <span className="absolute -top-1 -left-1 z-10 pointer-events-none">
                        <TodayPinIcon className="w-3 h-3" />
                      </span>
                    )}
                    <span className="text-[10px] font-mono-num text-[var(--text-muted)] pl-1">{idx + 1}</span>
                    <div className="relative h-4 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      {widthPct > 0 && (
                        <div
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: idx % 2 === 0 ? palette.sleepBar : palette.sleepBarAlt,
                          }}
                          className="absolute top-0 bottom-0 rounded-sm"
                        />
                      )}
                    </div>
                    <span className="text-[10px] font-mono-num text-right">{l?.sleepHours || '-'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Tracker 1-31 scale 1k-20k */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-patrick text-2xl font-bold inline-flex items-center gap-2">
                  <Footprints className="w-5 h-5 text-[var(--primary)]" />
                  <span>Step Tracker</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Grafik batang horizontal tanggal 1–31 skala 1k–20k langkah
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                  stepStatus === 'detecting'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : stepStatus === 'offline'
                    ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300'
                    : stepStatus === 'waiting_permission'
                    ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                }`}
              >
                {stepStatus === 'detecting'
                  ? 'Mendeteksi Otomatis'
                  : stepStatus === 'offline'
                  ? 'Offline (Tersimpan Lokal)'
                  : stepStatus === 'waiting_permission'
                  ? 'Menunggu Izin Sensor'
                  : 'Mode Manual'}
              </span>
            </div>

            <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !motionActive;
                    setMotionActive(next);
                    if (!next && !gpsActive) setStepStatus('manual');
                  }}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold border ${
                    motionActive
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-subtle)]'
                  }`}
                >
                  {motionActive ? 'Matikan Sensor Gerak' : 'Aktifkan Sensor Gerak'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !gpsActive;
                    setGpsActive(next);
                    if (!next && !motionActive) setStepStatus('manual');
                  }}
                  className={`px-2.5 py-1.5 rounded-lg font-semibold border ${
                    gpsActive
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-subtle)]'
                  }`}
                >
                  {gpsActive ? 'Matikan GPS Jarak' : 'Aktifkan GPS (Opsional)'}
                </button>
                {stepDistanceM > 0 && (
                  <span className="font-mono-num text-[var(--text-muted)]">
                    ~{(stepDistanceM / 1000).toFixed(2)} km
                  </span>
                )}
              </div>
              <p className="text-[10.5px] text-[var(--text-muted)] leading-relaxed">
                Catatan jujur: browser web tidak dapat menghitung langkah atau GPS secara penuh saat aplikasi ditutup total. Mode latar belakang penuh aktif otomatis ketika dibungkus aplikasi Android (Capacitor). Data tetap tersimpan lokal saat offline dan otomatis tersinkron saat online.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={20000}
                step={500}
                value={activeLog.steps || 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (selectedDate === liveTodayKey) persistSteps(val, 'manual');
                  else onUpdateLog(selectedDate, {steps: val});
                }}
                className="flex-1 accent-[var(--primary)]"
              />
              <span className="font-mono-num text-xs font-semibold w-24 text-right">
                {(activeLog.steps || 0).toLocaleString('id-ID')}
              </span>
            </div>

            <div className="space-y-1 max-h-96 overflow-y-auto pr-1">
              <div className="grid grid-cols-[26px_1fr] text-[10px] font-mono-num text-[var(--text-muted)] pb-1 border-b border-[var(--border-subtle)]">
                <span>Tgl</span>
                <div className="flex justify-between">
                  <span>1k</span><span>5k</span><span>10k</span><span>15k</span><span>20k</span>
                </div>
              </div>
              {monthDaysArray.map((dk, idx) => {
                const steps = workspace.logs[dk]?.steps || 0;
                const w = Math.min(100, (steps / 20000) * 100);
                const isToday = dk === liveTodayKey;
                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => onSelectDate(dk)}
                    className={`relative overflow-visible w-full grid grid-cols-[26px_1fr] items-center gap-1 py-0.5 rounded ${
                      dk === selectedDate ? 'bg-[var(--primary-soft)]' : ''
                    } ${isToday ? 'ring-1 ring-rose-500/70' : ''}`}
                  >
                    {isToday && (
                      <span className="absolute -top-1 -left-1 z-10 pointer-events-none">
                        <TodayPinIcon className="w-3 h-3" />
                      </span>
                    )}
                    <span className="text-[10px] font-mono-num text-[var(--text-muted)] text-left pl-1">{idx + 1}</span>
                    <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      {w > 0 && (
                        <div
                          style={{
                            width: `${w}%`,
                            backgroundColor: idx % 2 === 0 ? palette.stepBar : palette.stepBarAlt,
                          }}
                          className="h-full rounded-sm"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 10-12: Daily Affirmation + Spiritual Quick Sync + Study & Pomodoro */}
      {subTab === 'affirmation_study' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 10. Daily Affirmation 31 pastel rows */}
          <div className="lg:col-span-6 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div>
              <h2 className="font-patrick text-2xl font-bold">daily affirmation</h2>
              <p className="text-xs text-[var(--text-muted)]">
                31 baris pastel untuk menulis afirmasi positif harian
              </p>
            </div>
            <div className="space-y-1 max-h-[520px] overflow-y-auto pr-1 pl-1 pt-1 boss-blur-target">
              {monthDaysArray.map((dk, idx) => {
                const bg = PASTEL_AFFIRMATION_ROWS[idx % PASTEL_AFFIRMATION_ROWS.length];
                const isToday = dk === liveTodayKey;
                return (
                  <div key={dk} className="relative overflow-visible grid grid-cols-[26px_1fr] items-center gap-2">
                    {isToday && (
                      <span className="absolute -top-1 -left-1 z-10 pointer-events-none">
                        <TodayPinIcon className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <span className="text-[11px] font-mono-num text-[var(--text-muted)] text-right">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={workspace.logs[dk]?.affirmation || ''}
                      onChange={(e) => onUpdateLog(dk, {affirmation: e.target.value})}
                      placeholder={isToday ? 'Afirmasi hari ini...' : 'Tulis afirmasi hari ini...'}
                      style={{backgroundColor: bg}}
                      className={`w-full px-3 py-1 rounded-md text-slate-900 font-caveat text-base border focus:outline-none focus:ring-1 focus:ring-[var(--primary)] ${
                        isToday ? 'border-rose-400 ring-1 ring-rose-300' : 'border-black/5'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* 11. Spiritual Quick-Sync + 12. Study & Pomodoro */}
          <div className="lg:col-span-6 space-y-6">
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold">11. Adaptive Spiritual Tracker</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Mode aktif: <strong className="capitalize">{workspace.profile.religionMode}</strong> ·{' '}
                  {activeLog.spiritualCompleted?.length || 0} amalan selesai pada {selectedDate}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenSpiritual}
                className="px-3.5 py-2 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Buka Modul Spiritual
              </button>
            </div>

            {/* 12. Study & Career + Mini Pomodoro Timer (Unified with Belajar Hub) */}
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">12. Study &amp; Career + Mini Pomodoro</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Terhubung dengan menu utama <strong>Belajar</strong> — materi, kalender belajar, timer anti-drift, kuis &amp; bank soal lengkap.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {onOpenStudyHub && (
                    <button
                      type="button"
                      onClick={onOpenStudyHub}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold cursor-pointer"
                    >
                      Buka Ruang Belajar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleAmbient}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium"
                  >
                    {ambientOn ? <Volume2 className="w-3.5 h-3.5 text-[var(--primary)]" /> : <VolumeX className="w-3.5 h-3.5" />}
                    {ambientOn ? 'Hujan Aktif' : 'Suara Hujan'}
                  </button>
                </div>
              </div>

              {/* Pomodoro Widget */}
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {isBreakPhase ? 'Fase Istirahat (5m)' : 'Fase Fokus Belajar'}
                  </span>
                  <div className="text-3xl font-bold font-mono-num mt-0.5">
                    {String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:
                    {String(timerSeconds % 60).padStart(2, '0')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={focusMins}
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      setFocusMins(m);
                      if (!timerRunning && !isBreakPhase) setTimerSeconds(m * 60);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-mono-num"
                  >
                    <option value={25}>25/5 min</option>
                    <option value={50}>50/10 min</option>
                    <option value={1}>1 min (Cepat)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (focusMins === 50) setBreakMins(10);
                      else setBreakMins(5);
                      setTimerRunning(!timerRunning);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timerRunning ? 'Jeda' : 'Mulai'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setIsBreakPhase(false);
                      setTimerSeconds(focusMins * 60);
                    }}
                    aria-label="Reset Pomodoro"
                    className="p-2 rounded-lg border border-[var(--border-subtle)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Study Goal CRUD */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTopic.trim()) return;
                  onSetStudyGoals([
                    ...workspace.studyGoals,
                    {
                      id: `std_${Date.now()}`,
                      topicName: newTopic.trim(),
                      category: 'Belajar',
                      targetMinutes: Math.max(5, newStudyMins),
                      completedMinutes: 0,
                      completed: false,
                      createdAtMs: Date.now(),
                    },
                  ]);
                  setNewTopic('');
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  required
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Target belajar / proyek..."
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
                />
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={newStudyMins}
                  onChange={(e) => setNewStudyMins(Number(e.target.value))}
                  className="w-20 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono-num"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-medium"
                >
                  Tambah
                </button>
              </form>

              <div className="space-y-2">
                {activeStudies.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-3 text-center border border-dashed border-[var(--border-subtle)] rounded-xl">
                    Belum ada target belajar. Tambahkan topik di atas lalu jalankan timer Pomodoro.
                  </p>
                ) : (
                  activeStudies.map((sg) => {
                    const isEditingStudy = editingStudyId === sg.id;
                    return (
                      <div
                        key={sg.id}
                        className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
                      >
                        {isEditingStudy ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editStudyTopic}
                              onChange={(e) => setEditStudyTopic(e.target.value)}
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
                            />
                            <input
                              type="number"
                              min={0}
                              value={editStudyDoneMins}
                              onChange={(e) => setEditStudyDoneMins(Number(e.target.value))}
                              title="Menit selesai"
                              className="w-16 px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-mono-num"
                            />
                            <input
                              type="number"
                              min={5}
                              value={editStudyTargetMins}
                              onChange={(e) => setEditStudyTargetMins(Number(e.target.value))}
                              title="Target menit"
                              className="w-16 px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-mono-num"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!editStudyTopic.trim()) return;
                                const nextTarget = Math.max(5, editStudyTargetMins);
                                const nextDone = Math.max(0, editStudyDoneMins);
                                onSetStudyGoals(
                                  workspace.studyGoals.map((g) =>
                                    g.id === sg.id
                                      ? {
                                          ...g,
                                          topicName: editStudyTopic.trim(),
                                          targetMinutes: nextTarget,
                                          completedMinutes: nextDone,
                                          completed: nextDone >= nextTarget,
                                        }
                                      : g
                                  )
                                );
                                setEditingStudyId(null);
                              }}
                              className="p-1.5 rounded-lg bg-[var(--primary)] text-white"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingStudyId(null)}
                              className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                onSetStudyGoals(
                                  workspace.studyGoals.map((g) =>
                                    g.id === sg.id ? {...g, completed: !g.completed} : g
                                  )
                                )
                              }
                              className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                            >
                              <CheckCircle2
                                className={`w-4 h-4 shrink-0 ${
                                  sg.completed ? 'text-emerald-600' : 'text-[var(--text-muted)]'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className={`text-sm font-medium truncate ${sg.completed ? 'line-through opacity-60' : ''}`}>
                                  {sg.topicName}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] font-mono-num">
                                  {sg.completedMinutes}/{sg.targetMinutes} menit
                                </p>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setActiveStudyId(sg.id)}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                                  activeStudyId === sg.id
                                    ? 'bg-[var(--primary)] text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
                                }`}
                              >
                                {activeStudyId === sg.id ? 'Aktif' : 'Fokus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onJumpToCalendarAlarm('trackers', `Study: ${sg.topicName}`)}
                                title="Pasang alarm jadwal belajar"
                                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)]"
                              >
                                <AlarmClock className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudyId(sg.id);
                                  setEditStudyTopic(sg.topicName);
                                  setEditStudyTargetMins(sg.targetMinutes);
                                  setEditStudyDoneMins(sg.completedMinutes);
                                }}
                                aria-label={`Edit target ${sg.topicName}`}
                                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const prev = workspace.studyGoals;
                                  onSetStudyGoals(
                                    workspace.studyGoals.map((g) =>
                                      g.id === sg.id ? {...g, deletedAt: new Date().toISOString()} : g
                                    )
                                  );
                                  onSoftDeleteToast('Target belajar dihapus', () => onSetStudyGoals(prev));
                                }}
                                aria-label={`Hapus target ${sg.topicName}`}
                                className="p-1.5 text-[var(--text-muted)] hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
