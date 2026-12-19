import React, {useMemo, useState} from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Plus,
  RotateCw,
} from 'lucide-react';
import type {UserProfile} from '../../types/pixelbind';
import type {StudyMaterial, StudySession, StudySubject} from '../../types/study';
import {toDateKey} from '../../utils/analytics';
import {checkStudyFeature} from '../../utils/featureGate';
import {formatMinutesReadable, getTomorrowDateKey, isMaterialOverdue} from '../../utils/studyLogic';
import {generateStudyId} from '../../services/studyService';

interface Props {
  profile: UserProfile;
  subjects: StudySubject[];
  materials: StudyMaterial[];
  sessions: StudySession[];
  onUpsertMaterial: (m: StudyMaterial) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
}

const DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const StudyCalendarPanel: React.FC<Props> = ({
  profile,
  subjects,
  materials,
  sessions,
  onUpsertMaterial,
  onNotify,
  onRequestUpgrade,
}) => {
  const todayKey = toDateKey();
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSubjectId, setQuickSubjectId] = useState('');

  const shiftGate = checkStudyFeature('auto_shift_overdue', profile);
  const activeSubjects = useMemo(() => subjects.filter((s) => !s.deletedAt && s.status === 'active'), [subjects]);

  const subjectLookup = useMemo(() => {
    const map = new Map<string, StudySubject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const getSubjectDisplay = (subjectId: string, snapshot?: string) => {
    const s = subjectLookup.get(subjectId);
    if (!s) return {name: `${snapshot || 'Pelajaran'} (Dihapus)`, color: '#64748b'};
    if (s.deletedAt) return {name: `${s.name} (Dihapus)`, color: '#64748b'};
    if (s.status === 'archived') return {name: `${s.name} (Diarsipkan)`, color: s.color};
    return {name: s.name, color: s.color};
  };

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const dateCells = useMemo(() => {
    const arr: Array<{dateKey: string; day: number} | null> = [];
    for (let i = 0; i < firstDayOffset; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const k = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      arr.push({dateKey: k, day: d});
    }
    return arr;
  }, [year, month, firstDayOffset, daysInMonth]);

  const overdueMaterials = useMemo(
    () => materials.filter((m) => isMaterialOverdue(m, todayKey)),
    [materials, todayKey],
  );

  const selectedDayMaterials = useMemo(
    () => materials.filter((m) => !m.deletedAt && (m.targetDate === selectedDateKey || m.reviewDate === selectedDateKey)),
    [materials, selectedDateKey],
  );

  const selectedDaySessions = useMemo(
    () => sessions.filter((s) => s.date === selectedDateKey),
    [sessions, selectedDateKey],
  );

  const selectedDayMinutes = selectedDaySessions
    .filter((s) => s.mode === 'focus' || s.mode === 'manual')
    .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSubId = quickSubjectId || activeSubjects[0]?.id;
    if (!targetSubId) {
      onNotify('Buat pelajaran terlebih dahulu sebelum menjadwalkan materi.');
      return;
    }
    const title = quickTitle.trim();
    if (!title) return;
    const now = Date.now();
    onUpsertMaterial({
      id: generateStudyId('mat'),
      subjectId: targetSubId,
      title: title.slice(0, 160),
      notes: '',
      referenceUrl: '',
      mastery: 'not_started',
      targetDate: selectedDateKey,
      reviewStage: 0,
      priority: materials.length + 1,
      createdAtMs: now,
      updatedAtMs: now,
    });
    setQuickTitle('');
    onNotify(`Jadwal materi ditambahkan ke ${selectedDateKey}.`);
  };

  const handleShiftOne = (m: StudyMaterial) => {
    if (!shiftGate.allowed) {
      onRequestUpgrade?.(shiftGate.reason);
      return;
    }
    onUpsertMaterial({...m, targetDate: getTomorrowDateKey(todayKey), updatedAtMs: Date.now()});
    onNotify(`"${m.title}" digeser ke besok.`);
  };

  const handleShiftAllOverdue = () => {
    if (!shiftGate.allowed) {
      onRequestUpgrade?.(shiftGate.reason);
      return;
    }
    const tomorrow = getTomorrowDateKey(todayKey);
    const now = Date.now();
    overdueMaterials.forEach((m) => {
      onUpsertMaterial({...m, targetDate: tomorrow, updatedAtMs: now});
    });
    onNotify(`${overdueMaterials.length} materi terlewat digeser ke besok.`);
  };

  return (
    <div className="space-y-4">
      {/* Overdue banner */}
      {overdueMaterials.length > 0 && (
        <div className="bindexel-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-500/35 bg-amber-500/8 p-4">
          <div>
            <p className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
              {overdueMaterials.length} jadwal materi terlewat
            </p>
            <p className="text-[11px] text-(--bx-muted)">
              Jadwalkan ulang dalam 1 klik agar target belajarmu tetap rapi.
            </p>
          </div>
          <button
            type="button"
            onClick={handleShiftAllOverdue}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
          >
            {shiftGate.allowed ? <RotateCw className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            <span>Geser Semua ke Besok</span>
          </button>
        </div>
      )}

      {/* Header bar */}
      <div className="bindexel-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-(--bx-accent)" />
          <h3 className="text-sm font-extrabold">{MONTH_NAMES[month]} {year}</h3>
          <button
            type="button"
            onClick={() => setCursorDate(new Date(year, month - 1, 1))}
            className="rounded-lg border border-(--bx-border) p-1 cursor-pointer"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCursorDate(new Date());
              setSelectedDateKey(todayKey);
            }}
            className="rounded-lg border border-(--bx-border) px-2.5 py-1 text-[11px] font-bold cursor-pointer"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date(year, month + 1, 1))}
            className="rounded-lg border border-(--bx-border) p-1 cursor-pointer"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-1.5">
          {(['month', 'agenda'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                viewMode === m ? 'bg-(--bx-accent) text-white' : 'bg-(--bx-surface-2) text-(--bx-muted)'
              }`}
            >
              {m === 'month' ? 'Bulanan' : 'Agenda Harian'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {viewMode === 'month' && (
          <div className="bindexel-card rounded-3xl p-4 lg:col-span-7">
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-(--bx-muted)">
              {DAY_NAMES.map((d) => <div key={d} className="py-1">{d}</div>)}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {dateCells.map((cell, idx) => {
                if (!cell) return <div key={`empty_${idx}`} className="h-14 sm:h-16" />;
                const mats = materials.filter((m) => !m.deletedAt && (m.targetDate === cell.dateKey || m.reviewDate === cell.dateKey));
                const sess = sessions.filter((s) => s.date === cell.dateKey && (s.mode === 'focus' || s.mode === 'manual'));
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedDateKey;
                const colors = Array.from(
                  new Set([
                    ...mats.map((m) => getSubjectDisplay(m.subjectId).color),
                    ...sess.map((s) => getSubjectDisplay(s.subjectId, s.subjectNameSnapshot).color),
                  ]),
                ).slice(0, 4);

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    className={`relative flex h-14 sm:h-16 flex-col items-start justify-between rounded-2xl border p-1.5 text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-(--bx-accent) bg-(--bx-accent)/12'
                        : isToday
                          ? 'border-(--bx-accent)/50 bg-(--bx-surface-2)'
                          : 'border-(--bx-border) bg-(--bx-surface)/60 hover:border-(--bx-accent)/35'
                    }`}
                  >
                    <span className={`text-[11px] font-extrabold ${isToday ? 'text-(--bx-accent)' : ''}`}>
                      {cell.day}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {colors.map((hex, ci) => (
                        <span key={ci} className="h-2 w-2 rounded-full" style={{backgroundColor: hex}} />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Day inspector / Agenda */}
        <div className={`bindexel-card rounded-3xl p-4 space-y-4 ${viewMode === 'month' ? 'lg:col-span-5' : 'lg:col-span-12'}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-(--bx-accent)">Agenda Tanggal</p>
              <h4 className="text-base font-extrabold">{selectedDateKey}</h4>
            </div>
            <div className="inline-flex items-center gap-1 rounded-xl bg-(--bx-surface-2) px-2.5 py-1 text-xs font-bold">
              <Clock className="h-3.5 w-3.5 text-(--bx-accent)" />
              <span>{formatMinutesReadable(selectedDayMinutes)}</span>
            </div>
          </div>

          {viewMode === 'agenda' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={selectedDateKey}
                onChange={(e) => setSelectedDateKey(e.target.value)}
                className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs font-semibold"
              />
            </div>
          )}

          {/* Quick add schedule */}
          <form onSubmit={handleQuickAdd} className="space-y-2 rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/70 p-3">
            <p className="text-[11px] font-bold text-(--bx-muted)">Jadwalkan materi pada tanggal ini</p>
            <div className="flex flex-wrap gap-2">
              <select
                value={quickSubjectId || activeSubjects[0]?.id || ''}
                onChange={(e) => setQuickSubjectId(e.target.value)}
                className="rounded-xl border border-(--bx-border) bg-(--bx-surface) px-2.5 py-1.5 text-xs font-semibold"
              >
                {activeSubjects.length === 0 && <option value="">Belum ada pelajaran</option>}
                {activeSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Nama materi..."
                className="flex-1 min-w-[140px] rounded-xl border border-(--bx-border) bg-(--bx-surface) px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-(--bx-accent) px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </form>

          {/* Scheduled materials */}
          <div className="space-y-2">
            <h5 className="text-xs font-bold text-(--bx-muted)">Materi Terjadwal ({selectedDayMaterials.length})</h5>
            {selectedDayMaterials.length === 0 ? (
              <p className="text-xs text-(--bx-muted)">Tidak ada materi dijadwalkan hari ini.</p>
            ) : (
              selectedDayMaterials.map((m) => {
                const sub = getSubjectDisplay(m.subjectId);
                const overdue = isMaterialOverdue(m, todayKey);
                const isReview = m.reviewDate === selectedDateKey && m.targetDate !== selectedDateKey;
                return (
                  <div key={m.id} className="flex items-center justify-between gap-2 rounded-2xl border border-(--bx-border) p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{backgroundColor: sub.color}} />
                        <p className="truncate text-xs font-extrabold">{m.title}</p>
                      </div>
                      <p className="mt-0.5 text-[10px] font-semibold text-(--bx-muted)">
                        {sub.name}{isReview ? ' · Ulang Terjadwal' : ''}
                      </p>
                    </div>
                    {overdue && (
                      <button
                        type="button"
                        onClick={() => handleShiftOne(m)}
                        className="shrink-0 rounded-lg bg-amber-500/15 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                      >
                        Geser Besok
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Logged sessions */}
          <div className="space-y-2 border-t border-(--bx-border) pt-3">
            <h5 className="text-xs font-bold text-(--bx-muted)">Riwayat Sesi Fokus ({selectedDaySessions.length})</h5>
            {selectedDaySessions.length === 0 ? (
              <p className="text-xs text-(--bx-muted)">Belum ada sesi tercatat pada tanggal ini.</p>
            ) : (
              selectedDaySessions.map((s) => {
                const sub = getSubjectDisplay(s.subjectId, s.subjectNameSnapshot);
                return (
                  <div key={s.id} className="flex items-center justify-between rounded-xl bg-(--bx-surface-2) px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{backgroundColor: sub.color}} />
                      <span className="truncate font-semibold">{sub.name}</span>
                    </div>
                    <span className="shrink-0 font-extrabold text-(--bx-accent)">{s.durationMinutes} mnt</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
