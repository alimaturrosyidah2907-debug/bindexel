import React, {useMemo, useState} from 'react';
import {
  Bell,
  CalendarPlus,
  Check,
  CheckSquare,
  Download,
  RefreshCw,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type {StudyPlan, StudyPlanDaySession, StudyPlanTopicInput} from '../../types/pixelbind';
import type {StudyMaterial} from '../../types/study';
import {toDateKey} from '../../utils/analytics';
import {audioEngine} from '../../utils/audio';
import {
  applyLazyMode,
  autoRescheduleOverdue,
  buildStudyPlanSchedule,
  formatLocalDateKey,
  generateStudyPlanIcs,
  parseQuickPasteTopics,
  preferredSlotToClock,
  suggestNextDurationFromCheckIn,
  type PreferredStudySlot,
} from '../../utils/studyPlannerEngine';

interface StudyPlannerPanelProps {
  plans: StudyPlan[];
  existingMaterials: StudyMaterial[];
  onSavePlan: (plan: StudyPlan) => void;
  onDeletePlan: (planId: string) => void;
  onPushToCalendar?: (sessions: StudyPlanDaySession[]) => void;
  onPushToTodos?: (sessions: StudyPlanDaySession[]) => void;
  onStartSession?: (title: string, minutes: number) => void;
  onNotify?: (msg: string) => void;
}

const WEEKDAYS = [
  [0, 'Min'],
  [1, 'Sen'],
  [2, 'Sel'],
  [3, 'Rab'],
  [4, 'Kam'],
  [5, 'Jum'],
  [6, 'Sab'],
] as const;

export const StudyPlannerPanel: React.FC<StudyPlannerPanelProps> = ({
  plans,
  existingMaterials,
  onSavePlan,
  onDeletePlan,
  onPushToCalendar,
  onPushToTodos,
  onStartSession,
  onNotify,
}) => {
  const todayKey = toDateKey();
  const defaultEnd = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 13);
    return formatLocalDateKey(dt);
  }, []);

  const [title, setTitle] = useState('Rencana Belajar Terstruktur');
  const [quickPaste, setQuickPaste] = useState('');
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [restDays, setRestDays] = useState<number[]>([0]);
  const [preferredTime, setPreferredTime] = useState<PreferredStudySlot>('malam');
  const [maxSessionMinutes, setMaxSessionMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [includeBufferDays, setIncludeBufferDays] = useState(true);
  const [checkInPlanId, setCheckInPlanId] = useState<string | null>(null);
  const [checkInSessionId, setCheckInSessionId] = useState<string | null>(null);

  const previewTopics: StudyPlanTopicInput[] = useMemo(() => parseQuickPasteTopics(quickPaste), [quickPaste]);
  const liveAnalysis = useMemo(() => {
    if (previewTopics.length === 0) return null;
    return buildStudyPlanSchedule({
      title,
      startDate,
      endDate,
      restDays,
      preferredTime,
      maxSessionMinutes,
      breakMinutes,
      includeBufferDays,
      topics: previewTopics,
    });
  }, [title, startDate, endDate, restDays, preferredTime, maxSessionMinutes, breakMinutes, includeBufferDays, previewTopics]);

  const handlePullMaterials = () => {
    const lines = existingMaterials
      .filter((m) => !m.deletedAt && m.mastery !== 'understood')
      .slice(0, 15)
      .map((m) => m.title);
    if (lines.length === 0) {
      onNotify?.('Tidak ada materi aktif untuk ditarik.');
      return;
    }
    setQuickPaste((prev) => `${prev ? prev + '\n' : ''}${lines.join('\n')}`);
    onNotify?.(`${lines.length} materi berhasil ditambahkan ke daftar.`);
  };

  const handleGeneratePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveAnalysis || previewTopics.length === 0) {
      onNotify?.('Tempelkan minimal 1 topik belajar terlebih dahulu.');
      return;
    }
    const now = Date.now();
    const newPlan: StudyPlan = {
      id: `splan_${now}_${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim() || 'Rencana Belajar',
      startDate,
      endDate,
      restDays,
      preferredTime,
      maxSessionMinutes,
      includeBufferDays,
      loadLevel: liveAnalysis.loadLevel,
      recommendedDays: liveAnalysis.recommendedDays,
      totalMinutes: liveAnalysis.totalBufferedMinutes,
      topics: previewTopics,
      sessions: liveAnalysis.sessions,
      createdAtMs: now,
      updatedAtMs: now,
    };
    onSavePlan(newPlan);
    setQuickPaste('');
    onNotify?.(`Rencana "${newPlan.title}" dibuat (${newPlan.sessions.length} sesi).`);
  };

  const handleExportIcs = (plan: StudyPlan) => {
    const ics = generateStudyPlanIcs(plan);
    const blob = new Blob([ics], {type: 'text/calendar;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bindexel-jadwal-${plan.startDate}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('File .ics berhasil diunduh (siap diimpor ke Google/Apple Calendar).');
  };

  const handleToggleSessionDone = (plan: StudyPlan, session: StudyPlanDaySession) => {
    const nextDone = !session.completed;
    const updated: StudyPlan = {
      ...plan,
      sessions: plan.sessions.map((s) => (s.id === session.id ? {...s, completed: nextDone} : s)),
      updatedAtMs: Date.now(),
    };
    onSavePlan(updated);
    if (nextDone) {
      audioEngine.playClick();
      setCheckInPlanId(plan.id);
      setCheckInSessionId(session.id);
    }
  };

  const handleFeedback = (plan: StudyPlan, fb: 'pas' | 'kepanjangan' | 'kurang_lama') => {
    const nextMax = suggestNextDurationFromCheckIn(plan.maxSessionMinutes, fb);
    onSavePlan({
      ...plan,
      maxSessionMinutes: nextMax,
      sessions: plan.sessions.map((s) => (s.id === checkInSessionId ? {...s, checkIn: fb} : s)),
      updatedAtMs: Date.now(),
    });
    setCheckInPlanId(null);
    setCheckInSessionId(null);
    onNotify?.(`Sesi berikutnya disesuaikan menjadi maks. ${nextMax} menit.`);
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleGeneratePlan}
        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--primary)]" />
              Manajemen &amp; Generator Jadwal Belajar
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tempel daftar topik (1 baris = 1 topik). Mesin otomatis menyusun urutan anti-bosan + Review Kilat 5 menit.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePullMaterials}
            className="px-3 py-1.5 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold"
          >
            Tarik dari Materi Aktif
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nama Rencana Belajar"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold"
            />
            <textarea
              rows={5}
              value={quickPaste}
              onChange={(e) => setQuickPaste(e.target.value)}
              placeholder={'Contoh:\nBab 1: Dasar Grammar\nBab 2: Reading Strategy\nLatihan Soal 1\nReview Kosakata'}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs resize-y"
            />
          </div>

          <div className="lg:col-span-6 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-muted)]">Mulai</span>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-muted)]">Target Selesai</span>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num" />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-muted)]">Waktu Favorit</span>
                <select
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value as PreferredStudySlot)}
                  className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="pagi">Pagi (07:00)</option>
                  <option value="siang">Siang (13:30)</option>
                  <option value="sore">Sore (16:30)</option>
                  <option value="malam">Malam (19:30)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-muted)]">Maks Fokus</span>
                <input type="number" min={15} max={45} value={maxSessionMinutes} onChange={(e) => setMaxSessionMinutes(Number(e.target.value) || 25)} className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num" />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[var(--text-muted)]">Jeda (mnt)</span>
                <input type="number" min={5} max={20} value={breakMinutes} onChange={(e) => setBreakMinutes(Number(e.target.value) || 5)} className="w-full px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num" />
              </label>
            </div>

            <div className="space-y-1">
              <span className="font-semibold text-[var(--text-muted)] block">Hari Istirahat:</span>
              <div className="flex flex-wrap gap-1">
                {WEEKDAYS.map(([val, lbl]) => {
                  const active = restDays.includes(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        setRestDays((prev) =>
                          prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
                        )
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                        active ? 'bg-[var(--primary)] text-white border-[var(--primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeBufferDays}
                onChange={(e) => setIncludeBufferDays(e.target.checked)}
                className="accent-[var(--primary)]"
              />
              <span>Sisakan buffer waktu +18% &amp; hari cadangan</span>
            </label>
          </div>
        </div>

        {liveAnalysis && (
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              Estimasi: <strong className="font-mono-num">{liveAnalysis.totalBufferedMinutes} mnt</strong> ({liveAnalysis.availableDays} hari aktif · ~<strong className="font-mono-num">{liveAnalysis.avgMinutesPerDay} mnt/hari</strong>)
            </span>
            <span className="font-bold text-[var(--primary)]">
              Beban: {liveAnalysis.loadLevel}
              {liveAnalysis.suggestedExtraDays > 0 ? ` (+${liveAnalysis.suggestedExtraDays} hari disarankan)` : ''}
            </span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90"
          >
            Susun &amp; Simpan Rencana Belajar
          </button>
        </div>
      </form>

      {plans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-8 text-center text-xs text-[var(--text-muted)]">
          Belum ada rencana belajar otomatis. Tempel daftar topik di atas untuk memulai.
        </div>
      ) : (
        plans.map((plan) => {
          const doneCount = plan.sessions.filter((s) => s.completed).length;
          return (
            <div
              key={plan.id}
              className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold">{plan.title}</h3>
                  <p className="text-xs text-[var(--text-muted)] font-mono-num mt-0.5">
                    {plan.startDate} s.d. {plan.endDate} · {doneCount}/{plan.sessions.length} sesi selesai · Beban: {plan.loadLevel} · {preferredSlotToClock(plan.preferredTime)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = applyLazyMode(plan.sessions, todayKey);
                      onSavePlan({...plan, sessions: next, lazyModeDate: todayKey, updatedAtMs: Date.now()});
                      onNotify?.('Mode Lagi Mager aktif: hari ini 1 sesi ringan, sisanya digeser besok.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200 text-[11px] font-semibold"
                  >
                    <Zap className="w-3 h-3" /> Mode Lagi Mager
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = autoRescheduleOverdue(plan.sessions, todayKey);
                      onSavePlan({...plan, sessions: next, updatedAtMs: Date.now()});
                      onNotify?.('Sesi yang terlewat otomatis dijadwalkan ulang.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold"
                  >
                    <RefreshCw className="w-3 h-3" /> Geser Terlewat
                  </button>
                  {onPushToCalendar && (
                    <button
                      type="button"
                      onClick={() => onPushToCalendar(plan.sessions.filter((s) => !s.completed))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold"
                    >
                      <CalendarPlus className="w-3 h-3" /> ke Kalender
                    </button>
                  )}
                  {onPushToTodos && (
                    <button
                      type="button"
                      onClick={() => onPushToTodos(plan.sessions.filter((s) => s.date === todayKey && !s.completed))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-semibold"
                    >
                      <CheckSquare className="w-3 h-3" /> ke To-Do
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleExportIcs(plan)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] text-[11px] font-semibold"
                  >
                    <Download className="w-3 h-3" /> .ics
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePlan(plan.id)}
                    aria-label="Hapus rencana"
                    className="p-1.5 text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {checkInPlanId === plan.id && checkInSessionId && (
                <div className="p-3 rounded-xl bg-[var(--primary-soft)] border border-[var(--primary)]/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">Sesi selesai! Bagaimana ritmenya tadi?</span>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleFeedback(plan, 'pas')} className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] font-semibold">Pas</button>
                    <button type="button" onClick={() => handleFeedback(plan, 'kepanjangan')} className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] font-semibold">Kepanjangan / Bosen</button>
                    <button type="button" onClick={() => handleFeedback(plan, 'kurang_lama')} className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] font-semibold">Kurang Lama</button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {plan.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => handleToggleSessionDone(plan, s)}
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          s.completed ? 'bg-[var(--primary)] border-[var(--primary)] text-white' : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                        }`}
                      >
                        {s.completed && <Check className="w-3 h-3" />}
                      </button>
                      <div className="min-w-0">
                        <p className={`font-semibold truncate ${s.completed ? 'line-through opacity-60' : ''}`}>
                          {s.title}
                        </p>
                        <p className="text-[10px] font-mono-num text-[var(--text-muted)]">
                          {s.date} · {s.slotLabel} · {s.durationMinutes} mnt{s.breakMinutes > 0 ? ` (+${s.breakMinutes} mnt jeda)` : ''}
                        </p>
                      </div>
                    </div>
                    {onStartSession && !s.completed && (
                      <button
                        type="button"
                        onClick={() => onStartSession(s.title, s.durationMinutes)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] text-[11px] font-semibold shrink-0"
                      >
                        <Bell className="w-3 h-3" /> Mulai
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
