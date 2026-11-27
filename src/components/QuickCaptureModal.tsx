import React, {useState} from 'react';
import {AlarmClock, CalendarPlus, Plus, X} from 'lucide-react';
import type {AlarmItem, CalendarEvent, LinkedModuleId, TrackerLog} from '../types/pixelbind';
import {toDateKey} from '../utils/analytics';

interface QuickCaptureModalProps {
  selectedDate?: string;
  onUpdateLog: (date: string, patch: Partial<TrackerLog>) => void;
  onAddCalendarEvent?: (ev: CalendarEvent) => void;
  onAddAlarm?: (alarm: AlarmItem) => void;
  onNotify: (msg: string) => void;
}

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  selectedDate,
  onUpdateLog,
  onAddCalendarEvent,
  onAddAlarm,
  onNotify,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'checkin' | 'schedule'>('checkin');

  // Check-in quick state
  const [mood, setMood] = useState(4);
  const [affirmation, setAffirmation] = useState('');
  const [steps, setSteps] = useState(7500);

  // Quick reminder & alarm state
  const [schedTitle, setSchedTitle] = useState('');
  const [schedDate, setSchedDate] = useState(() => selectedDate || toDateKey());
  const [schedTime, setSchedTime] = useState('07:30');
  const [schedModule, setSchedModule] = useState<LinkedModuleId>('trackers');
  const [alsoCreateAlarm, setAlsoCreateAlarm] = useState(true);

  const handleSaveCheckin = (e: React.FormEvent) => {
    e.preventDefault();
    const today = selectedDate || toDateKey();
    onUpdateLog(today, {
      mood,
      ...(affirmation.trim() ? {affirmation: affirmation.trim()} : {}),
      steps,
    });
    setAffirmation('');
    setOpen(false);
    onNotify('Quick-Capture check-in tersimpan!');
  };

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim()) return;
    const nowMs = Date.now();
    if (onAddCalendarEvent) {
      onAddCalendarEvent({
        id: `ev_${nowMs}`,
        title: schedTitle.trim(),
        date: schedDate || toDateKey(),
        time: schedTime,
        category: 'reminder',
        linkedModule: schedModule,
        completed: false,
        createdAtMs: nowMs,
      });
    }
    if (alsoCreateAlarm && onAddAlarm) {
      onAddAlarm({
        id: `al_${nowMs + 1}`,
        label: schedTitle.trim(),
        time: schedTime,
        daysOfWeek: [],
        date: schedDate || toDateKey(),
        enabled: true,
        soundType: 'chime',
        linkedModule: schedModule,
        createdAtMs: nowMs,
      });
    }
    setSchedTitle('');
    setOpen(false);
    onNotify(
      alsoCreateAlarm
        ? 'Pengingat Kalender & Alarm terhubung berhasil dibuat!'
        : 'Pengingat Kalender berhasil ditambahkan!'
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSchedDate(selectedDate || toDateKey());
          setOpen(true);
        }}
        aria-label="Quick Capture Catatan Cepat"
        className="fixed bottom-20 md:bottom-6 right-5 z-40 w-12 h-12 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
      >
        <Plus className="w-6 h-6" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Quick-Capture 3 Detik</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup Quick Capture">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setTab('checkin')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'checkin'
                    ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Check-in Cepat
              </button>
              <button
                type="button"
                onClick={() => setTab('schedule')}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  tab === 'schedule'
                    ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Pengingat &amp; Alarm
              </button>
            </div>

            {tab === 'checkin' ? (
              <form onSubmit={handleSaveCheckin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                    Mood Hari Ini (1–5)
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMood(m)}
                        className={`py-2 rounded-lg text-xs font-mono-num font-bold border ${
                          mood === m
                            ? 'bg-[var(--primary)] text-white border-transparent'
                            : 'border-[var(--border-subtle)]'
                        }`}
                      >
                        L{m}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Kalimat Syukur / Afirmasi Singkat
                  </label>
                  <input
                    type="text"
                    value={affirmation}
                    onChange={(e) => setAffirmation(e.target.value)}
                    placeholder="Hari ini aku bersyukur..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Estimasi Langkah ({steps.toLocaleString('id-ID')})
                  </label>
                  <input
                    type="range"
                    min={1000}
                    max={20000}
                    step={500}
                    value={steps}
                    onChange={(e) => setSteps(Number(e.target.value))}
                    className="w-full accent-[var(--primary)]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold"
                >
                  Simpan Check-in
                </button>
              </form>
            ) : (
              <form onSubmit={handleSaveSchedule} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Judul Pengingat / Alarm
                  </label>
                  <input
                    type="text"
                    required
                    value={schedTitle}
                    onChange={(e) => setSchedTitle(e.target.value)}
                    placeholder="Contoh: Minum air, Pomodoro belajar, Jurnal malam"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      required
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                      Jam
                    </label>
                    <input
                      type="time"
                      required
                      value={schedTime}
                      onChange={(e) => setSchedTime(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-muted)] mb-1">
                    Hubungkan ke Modul
                  </label>
                  <select
                    value={schedModule}
                    onChange={(e) => setSchedModule(e.target.value as LinkedModuleId)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                  >
                    <option value="trackers">Trackers &amp; Habit</option>
                    <option value="finance">Keuangan (Pemasukan &amp; Pengeluaran)</option>
                    <option value="spiritual">Ibadah &amp; Spiritual</option>
                    <option value="scrapbook">Scrapbook Jurnal</option>
                    <option value="self_discovery">Kenali Diri &amp; Dream Board</option>
                    <option value="calendar">Kalender &amp; Alarm</option>
                    <option value="dashboard">Dashboard Analitik</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoCreateAlarm}
                    onChange={(e) => setAlsoCreateAlarm(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  <AlarmClock className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>Aktifkan juga Alarm berbunyi di jam ini</span>
                </label>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold"
                >
                  <CalendarPlus className="w-4 h-4" /> Simpan Pengingat
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
