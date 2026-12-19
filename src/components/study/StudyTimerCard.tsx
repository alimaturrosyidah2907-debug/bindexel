import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CloudRain,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {UserProfile} from '../../types/pixelbind';
import type {StudyMaterial, StudySession, StudySubject, StudyTimerConfig, StudyTimerRuntime} from '../../types/study';
import {audioEngine} from '../../utils/audio';
import {toDateKey} from '../../utils/analytics';
import {checkStudyFeature} from '../../utils/featureGate';
import {
  STUDY_TIMER_PRESETS,
  clampTimerConfig,
  computeElapsedMs,
  computeRemainingMs,
  computeStudyReward,
  formatCountdown,
  getNextTimerPhase,
  getPhaseDurationMs,
} from '../../utils/studyLogic';
import {
  generateStudyId,
  loadStudyTimerConfig,
  loadStudyTimerRuntime,
  saveStudyTimerConfig,
  saveStudyTimerRuntime,
} from '../../services/studyService';

interface Props {
  profile: UserProfile;
  subjects: StudySubject[];
  materials: StudyMaterial[];
  sessions: StudySession[];
  onSaveSession: (session: StudySession) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
  initialSubjectId?: string;
}

const DEFAULT_DOC_TITLE = 'Bindexel — Ruang Produktivitas & Jurnal';

export const StudyTimerCard: React.FC<Props> = ({
  profile,
  subjects,
  materials,
  sessions,
  onSaveSession,
  onNotify,
  onRequestUpgrade,
  initialSubjectId,
}) => {
  const [config, setConfig] = useState<StudyTimerConfig>(() => loadStudyTimerConfig());
  const [showCustom, setShowCustom] = useState(false);
  const [rainOn, setRainOn] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const wakeLockRef = useRef<{release: () => Promise<void>} | null>(null);
  const baseTitleRef = useRef<string>(typeof document !== 'undefined' ? document.title || DEFAULT_DOC_TITLE : DEFAULT_DOC_TITLE);
  const completingRef = useRef(false);

  const activeSubjects = useMemo(() => subjects.filter((s) => !s.deletedAt && s.status !== 'archived'), [subjects]);

  const [runtime, setRuntime] = useState<StudyTimerRuntime>(() => {
    const saved = loadStudyTimerRuntime();
    if (saved) {
      return saved;
    }
    const cfg = loadStudyTimerConfig();
    const totalMs = getPhaseDurationMs('focus', cfg);
    return {
      phase: 'focus',
      running: false,
      endTimeMs: null,
      remainingMs: totalMs,
      totalPhaseMs: totalMs,
      elapsedBeforePauseMs: 0,
      startedAtMs: null,
      currentRound: 1,
      subjectId: initialSubjectId || '',
      materialId: '',
      config: cfg,
    };
  });

  const [nowTick, setNowTick] = useState(() => Date.now());

  const customGate = checkStudyFeature('custom_timer', profile);
  const longBreakGate = checkStudyFeature('long_break', profile);
  const addFiveGate = checkStudyFeature('add_five_minutes', profile);
  const rainGate = checkStudyFeature('ambient_audio', profile);

  const selectedSubjectId = runtime.subjectId || (activeSubjects[0]?.id ?? '');
  const subjectMaterials = useMemo(
    () => materials.filter((m) => !m.deletedAt && m.subjectId === selectedSubjectId),
    [materials, selectedSubjectId],
  );

  // Sync runtime to localStorage ONLY (zero Firestore writes per tick!)
  useEffect(() => {
    saveStudyTimerRuntime(runtime);
  }, [runtime]);

  // Wake lock helper
  const requestWakeLock = async () => {
    try {
      const nav = navigator as Navigator & {wakeLock?: {request: (t: 'screen') => Promise<{release: () => Promise<void>}>}};
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Fallback silently when unsupported or denied
    }
  };

  const releaseWakeLock = () => {
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  // Unload warning while timer is running
  useEffect(() => {
    if (!runtime.running) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [runtime.running]);

  // Cleanup ambient & document.title on unmount
  useEffect(() => {
    return () => {
      releaseWakeLock();
      audioEngine.stopAmbient();
      if (typeof document !== 'undefined') {
        document.title = baseTitleRef.current;
      }
    };
  }, []);

  const persistCompletedSession = (elapsedMs: number, mode: StudySession['mode'], note?: string) => {
    const minutes = Math.max(1, Math.round(elapsedMs / 60_000));
    const dateKey = toDateKey();
    const todaySessions = sessions.filter((s) => s.date === dateKey);
    const reward = mode === 'focus' ? computeStudyReward(elapsedMs / 60_000, todaySessions) : {xp: 0, coins: 0, eligible: false, reason: ''};
    const subj = subjects.find((s) => s.id === selectedSubjectId);

    const session: StudySession = {
      id: generateStudyId('ses'),
      subjectId: subj?.id || selectedSubjectId || 'general',
      subjectNameSnapshot: subj?.name || 'Belajar Mandiri',
      materialId: runtime.materialId || undefined,
      date: dateKey,
      startedAtMs: runtime.startedAtMs || Date.now() - elapsedMs,
      endedAtMs: Date.now(),
      durationMinutes: minutes,
      mode,
      note,
      xpAwarded: reward.xp,
      coinsAwarded: reward.coins,
      createdAtMs: Date.now(),
    };
    onSaveSession(session);
    if (reward.eligible) {
      onNotify(`Sesi ${minutes} mnt tersimpan! +${reward.xp} XP & +${reward.coins} Koin.`);
    } else if (mode === 'focus' && reward.reason) {
      onNotify(`Sesi ${minutes} mnt tersimpan. ${reward.reason}`);
    } else {
      onNotify(`Sesi ${minutes} mnt tersimpan.`);
    }
  };

  // Anti-drift tick loop
  useEffect(() => {
    if (!runtime.running) {
      releaseWakeLock();
      if (typeof document !== 'undefined') {
        document.title = baseTitleRef.current;
      }
      return;
    }

    const interval = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      const rem = computeRemainingMs(runtime, now);
      const label = runtime.phase === 'focus' ? 'Fokus' : runtime.phase === 'short_break' ? 'Istirahat' : 'Istirahat Panjang';
      if (typeof document !== 'undefined') {
        document.title = `${formatCountdown(rem)} · ${label} — Bindexel`;
      }
      if (rem <= 0 && !completingRef.current) {
        completingRef.current = true;
        if (!soundMuted) {
          audioEngine.playGong();
        }
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(`${label} selesai`, {body: 'Waktunya beralih ke tahap berikutnya di Bindexel.'});
          } catch {
            // ignore
          }
        }

        const totalElapsed = computeElapsedMs(runtime, now);
        if (runtime.phase === 'focus') {
          persistCompletedSession(totalElapsed, 'focus', `Selesai ronde ${runtime.currentRound}`);
        } else {
          onNotify(`${label} selesai! Siap lanjut fokus.`);
        }

        const next = getNextTimerPhase(runtime.phase, runtime.currentRound, runtime.config);
        const nextDur = getPhaseDurationMs(next.phase, runtime.config);
        const auto = runtime.config.autoStartNext;
        setRuntime((prev) => ({
          ...prev,
          phase: next.phase,
          currentRound: next.nextRound,
          running: auto,
          endTimeMs: auto ? Date.now() + nextDur : null,
          remainingMs: nextDur,
          totalPhaseMs: nextDur,
          elapsedBeforePauseMs: 0,
          startedAtMs: auto ? Date.now() : null,
        }));
        window.setTimeout(() => {
          completingRef.current = false;
        }, 300);
      }
    }, 500);

    return () => window.clearInterval(interval);
  });

  const remainingMs = computeRemainingMs(runtime, nowTick);
  const progressPct = runtime.totalPhaseMs > 0 ? Math.min(100, Math.max(0, ((runtime.totalPhaseMs - remainingMs) / runtime.totalPhaseMs) * 100)) : 0;

  const handleStartPause = () => {
    if (runtime.running) {
      const rem = computeRemainingMs(runtime, Date.now());
      setRuntime((prev) => ({
        ...prev,
        running: false,
        endTimeMs: null,
        remainingMs: rem,
      }));
      return;
    }
    // Unlock Web Audio API right on user Start click
    audioEngine.unlock();
    void requestWakeLock();
    const now = Date.now();
    const rem = Math.max(1000, runtime.remainingMs);
    setNowTick(now);
    setRuntime((prev) => ({
      ...prev,
      running: true,
      endTimeMs: now + rem,
      startedAtMs: prev.startedAtMs || now,
      subjectId: selectedSubjectId,
    }));
  };

  const handleAddFiveMin = () => {
    if (!addFiveGate.allowed) {
      onRequestUpgrade?.(addFiveGate.reason);
      return;
    }
    const extra = 5 * 60_000;
    const now = Date.now();
    setRuntime((prev) => ({
      ...prev,
      totalPhaseMs: prev.totalPhaseMs + extra,
      remainingMs: computeRemainingMs(prev, now) + extra,
      endTimeMs: prev.running && prev.endTimeMs ? prev.endTimeMs + extra : prev.endTimeMs,
    }));
    onNotify('+5 menit ditambahkan ke timer.');
  };

  const handleFinishAndSave = () => {
    const elapsed = computeElapsedMs(runtime, Date.now());
    if (elapsed < 60_000) {
      onNotify('Waktu berjalan kurang dari 1 menit. Gunakan Reset jika ingin membatalkan.');
      return;
    }
    persistCompletedSession(elapsed, runtime.phase === 'focus' ? 'focus' : runtime.phase, 'Disimpan manual');
    const dur = getPhaseDurationMs(runtime.phase, runtime.config);
    setRuntime((prev) => ({
      ...prev,
      running: false,
      endTimeMs: null,
      remainingMs: dur,
      totalPhaseMs: dur,
      elapsedBeforePauseMs: 0,
      startedAtMs: null,
    }));
  };

  const handleResetDiscard = () => {
    const dur = getPhaseDurationMs(runtime.phase, runtime.config);
    setRuntime((prev) => ({
      ...prev,
      running: false,
      endTimeMs: null,
      remainingMs: dur,
      totalPhaseMs: dur,
      elapsedBeforePauseMs: 0,
      startedAtMs: null,
    }));
    onNotify('Timer direset tanpa menyimpan sesi.');
  };

  const handleSelectPhase = (phase: StudyTimerRuntime['phase']) => {
    if (phase === 'long_break' && !longBreakGate.allowed) {
      onRequestUpgrade?.(longBreakGate.reason);
      return;
    }
    const dur = getPhaseDurationMs(phase, config);
    setRuntime((prev) => ({
      ...prev,
      phase,
      running: false,
      endTimeMs: null,
      remainingMs: dur,
      totalPhaseMs: dur,
      elapsedBeforePauseMs: 0,
      startedAtMs: null,
      config,
    }));
  };

  const handleApplyPreset = (focus: number, shortBreak: number, longBreak: number) => {
    const isDefault = focus === 25 && shortBreak === 5;
    if (!isDefault && !customGate.allowed) {
      onRequestUpgrade?.(customGate.reason);
      return;
    }
    const nextCfg = clampTimerConfig({...config, focusMinutes: focus, shortBreakMinutes: shortBreak, longBreakMinutes: longBreak});
    setConfig(nextCfg);
    saveStudyTimerConfig(nextCfg);
    const dur = getPhaseDurationMs(runtime.phase, nextCfg);
    setRuntime((prev) => ({
      ...prev,
      running: false,
      endTimeMs: null,
      remainingMs: dur,
      totalPhaseMs: dur,
      elapsedBeforePauseMs: 0,
      startedAtMs: null,
      config: nextCfg,
    }));
  };

  const handleSaveCustomConfig = () => {
    if (!customGate.allowed) {
      onRequestUpgrade?.(customGate.reason);
      return;
    }
    const nextCfg = clampTimerConfig(config);
    setConfig(nextCfg);
    saveStudyTimerConfig(nextCfg);
    const dur = getPhaseDurationMs(runtime.phase, nextCfg);
    setRuntime((prev) => ({
      ...prev,
      running: false,
      endTimeMs: null,
      remainingMs: dur,
      totalPhaseMs: dur,
      elapsedBeforePauseMs: 0,
      startedAtMs: null,
      config: nextCfg,
    }));
    setShowCustom(false);
    onNotify('Durasi timer kustom tersimpan.');
  };

  const handleToggleRain = () => {
    if (!rainGate.allowed) {
      onRequestUpgrade?.(rainGate.reason);
      return;
    }
    audioEngine.unlock();
    if (rainOn) {
      audioEngine.stopAmbient();
      setRainOn(false);
    } else {
      audioEngine.startRainAmbient();
      setRainOn(true);
    }
  };

  return (
    <section className="bindexel-card rounded-3xl p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-(--bx-accent)">Timer Anti-Drift</p>
          <h3 className="text-lg font-extrabold tracking-tight">
            {runtime.phase === 'focus' ? 'Sesi Fokus' : runtime.phase === 'short_break' ? 'Istirahat Pendek' : 'Istirahat Panjang'}
            <span className="ml-2 text-xs font-semibold text-(--bx-muted)">
              Ronde {runtime.currentRound}/{runtime.config.roundsBeforeLongBreak}
            </span>
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleRain}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
              rainOn
                ? 'bg-(--bx-accent) text-white border-transparent'
                : 'border-(--bx-border) text-(--bx-muted) hover:text-(--bx-text)'
            }`}
            title="Audio Hujan Ambient"
          >
            {rainGate.allowed ? <CloudRain className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>Hujan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !soundMuted;
              setSoundMuted(next);
              audioEngine.setMuted(next);
              if (next) setRainOn(false);
            }}
            className="rounded-xl border border-(--bx-border) p-1.5 text-(--bx-muted) hover:text-(--bx-text) cursor-pointer"
            aria-label={soundMuted ? 'Aktifkan suara' : 'Bisukan suara'}
          >
            {soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-(--bx-border) px-2.5 py-1.5 text-xs font-semibold text-(--bx-muted) hover:text-(--bx-text) cursor-pointer"
          >
            {customGate.allowed ? <Settings2 className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>Kustom</span>
          </button>
        </div>
      </div>

      {/* Phase selector */}
      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            {id: 'focus', label: `Fokus (${config.focusMinutes}m)`},
            {id: 'short_break', label: `Istirahat (${config.shortBreakMinutes}m)`},
            {id: 'long_break', label: `Panjang (${config.longBreakMinutes}m)`},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectPhase(tab.id)}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              runtime.phase === tab.id
                ? 'bg-(--bx-accent) text-white shadow-sm'
                : 'bg-(--bx-surface-2) text-(--bx-muted) hover:text-(--bx-text)'
            }`}
          >
            {tab.id === 'long_break' && !longBreakGate.allowed && <Lock className="h-3 w-3" />}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Subject & material binding */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <select
          value={selectedSubjectId}
          onChange={(e) => setRuntime((prev) => ({...prev, subjectId: e.target.value, materialId: ''}))}
          className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold outline-none focus:border-(--bx-accent)"
          aria-label="Pilih pelajaran"
        >
          {activeSubjects.length === 0 && <option value="">Belajar Mandiri (Belum ada pelajaran)</option>}
          {activeSubjects.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select
          value={runtime.materialId}
          onChange={(e) => setRuntime((prev) => ({...prev, materialId: e.target.value}))}
          className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-semibold outline-none focus:border-(--bx-accent)"
          aria-label="Pilih materi"
        >
          <option value="">Semua materi pada pelajaran ini</option>
          {subjectMaterials.map((m) => (
            <option key={m.id} value={m.id}>{m.title}</option>
          ))}
        </select>
      </div>

      {/* Countdown clock display */}
      <div className="mt-5 flex flex-col items-center">
        <div
          className="text-6xl font-extrabold tracking-tight text-(--bx-text) sm:text-7xl"
          style={{fontVariantNumeric: 'tabular-nums'}}
          aria-live="off"
        >
          {formatCountdown(remainingMs)}
        </div>
        <div className="mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-(--bx-surface-2)">
          <div
            className="h-full rounded-full bg-(--bx-accent) transition-all duration-300"
            style={{width: `${progressPct}%`}}
          />
        </div>
        <p className="mt-2 text-[11px] font-medium text-(--bx-muted)">
          Tetap akurat saat tab pindah/refresh (tersimpan lokal, hemat kuota).
        </p>
      </div>

      {/* Main controls */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={handleStartPause}
          className="inline-flex items-center gap-2 rounded-2xl bg-(--bx-accent) px-6 py-2.5 text-sm font-bold text-white shadow-md transition hover:opacity-95 cursor-pointer"
        >
          {runtime.running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          <span>{runtime.running ? 'Jeda' : 'Mulai'}</span>
        </button>

        <button
          type="button"
          onClick={handleAddFiveMin}
          className="inline-flex items-center gap-1 rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) px-3.5 py-2.5 text-xs font-bold transition hover:border-(--bx-accent) cursor-pointer"
        >
          {addFiveGate.allowed ? <Plus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          <span>5 Menit</span>
        </button>

        <button
          type="button"
          onClick={handleFinishAndSave}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/20 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Selesai & Simpan</span>
        </button>

        <button
          type="button"
          onClick={handleResetDiscard}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-(--bx-border) px-3.5 py-2.5 text-xs font-semibold text-(--bx-muted) transition hover:text-rose-500 cursor-pointer"
          title="Reset tanpa menyimpan sesi"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Quick presets + auto-start */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-(--bx-border) pt-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-(--bx-muted) mr-1">Preset:</span>
          {STUDY_TIMER_PRESETS.map((p) => {
            const locked = !(p.focus === 25 && p.shortBreak === 5) && !customGate.allowed;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => handleApplyPreset(p.focus, p.shortBreak, p.longBreak)}
                className="inline-flex items-center gap-1 rounded-lg bg-(--bx-surface-2) px-2.5 py-1 text-[11px] font-bold hover:bg-(--bx-accent)/15 cursor-pointer"
              >
                {locked && <Lock className="h-3 w-3 text-(--bx-muted)" />}
                {p.label}
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-(--bx-muted) cursor-pointer">
          <input
            type="checkbox"
            checked={runtime.config.autoStartNext}
            onChange={(e) => {
              const nextCfg = clampTimerConfig({...config, autoStartNext: e.target.checked});
              setConfig(nextCfg);
              saveStudyTimerConfig(nextCfg);
              setRuntime((prev) => ({...prev, config: nextCfg}));
            }}
            className="h-4 w-4 accent-(--bx-accent)"
          />
          <SkipForward className="h-3.5 w-3.5" />
          <span>Auto-Start ronde berikutnya</span>
        </label>
      </div>

      {/* Custom duration form */}
      {showCustom && (
        <div className="mt-4 rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Fokus (1–240m)</span>
              <input
                type="number"
                min={1}
                max={240}
                value={config.focusMinutes}
                onChange={(e) => setConfig((c) => ({...c, focusMinutes: Number(e.target.value)}))}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface) px-3 py-1.5 text-sm font-bold"
              />
            </label>
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Istirahat (1–60m)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={config.shortBreakMinutes}
                onChange={(e) => setConfig((c) => ({...c, shortBreakMinutes: Number(e.target.value)}))}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface) px-3 py-1.5 text-sm font-bold"
              />
            </label>
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Panjang (5–60m)</span>
              <input
                type="number"
                min={5}
                max={60}
                value={config.longBreakMinutes}
                onChange={(e) => setConfig((c) => ({...c, longBreakMinutes: Number(e.target.value)}))}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface) px-3 py-1.5 text-sm font-bold"
              />
            </label>
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Ronde/Siklus</span>
              <input
                type="number"
                min={1}
                max={12}
                value={config.roundsBeforeLongBreak}
                onChange={(e) => setConfig((c) => ({...c, roundsBeforeLongBreak: Number(e.target.value)}))}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface) px-3 py-1.5 text-sm font-bold"
              />
            </label>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCustom(false)}
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-(--bx-muted) cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveCustomConfig}
              className="rounded-xl bg-(--bx-accent) px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              Simpan Pengaturan
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
