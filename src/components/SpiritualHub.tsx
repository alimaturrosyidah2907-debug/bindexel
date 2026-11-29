import React, {useEffect, useState} from 'react';
import {
  AlarmClock,
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  HeartHandshake,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {MODULE_ICON_OPTIONS, ModuleIcon} from './ModuleIcon';
import {FAITH_CONFIGS, getSpecialCalendarMarkers} from '../data/spiritualData';
import type {
  CustomRitual,
  LinkedModuleId,
  ReligionMode,
  TilawahEntry,
  TrackerLog,
  WorkspaceState,
} from '../types/pixelbind';
import {audioEngine} from '../utils/audio';

interface SpiritualHubProps {
  workspace: WorkspaceState;
  selectedDate: string;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onUpdateLog: (date: string, patch: Partial<TrackerLog>) => void;
  onSetCustomRituals: (rituals: CustomRitual[]) => void;
  onSetTilawahEntries: (entries: TilawahEntry[]) => void;
  onNotify?: (msg: string) => void;
  onJumpToCalendarAlarm?: (module: LinkedModuleId, label: string) => void;
}

export const SpiritualHub: React.FC<SpiritualHubProps> = ({
  workspace,
  selectedDate,
  onUpdateProfile,
  onUpdateLog,
  onSetCustomRituals,
  onSetTilawahEntries,
  onNotify,
  onJumpToCalendarAlarm,
}) => {
  const mode = workspace.profile.religionMode || 'islam';
  const faith = FAITH_CONFIGS[mode];
  const log = workspace.logs[selectedDate] || {date: selectedDate};
  const completedIds = log.spiritualCompleted || [];
  const uzurActive = Boolean(log.uzurMode);
  const markers = getSpecialCalendarMarkers(selectedDate);

  // Custom ritual / Prayer Wall CRUD state
  const [newTitle, setNewTitle] = useState('');
  const [newEmoji, setNewEmoji] = useState('sparkles');
  const [newKind, setNewKind] = useState<'ritual' | 'prayer'>(mode === 'kristen' ? 'prayer' : 'ritual');
  const [editingRitId, setEditingRitId] = useState<string | null>(null);
  const [editRitTitle, setEditRitTitle] = useState('');
  const [editRitEmoji, setEditRitEmoji] = useState('sparkles');
  const [editRitFreq, setEditRitFreq] = useState('Harian');

  // Tilawah Al-Qur'an CRUD state
  const tilawahEntries = workspace.tilawahEntries || [];
  const [editingTilawahId, setEditingTilawahId] = useState<string | null>(null);
  const [tilawahSurah, setTilawahSurah] = useState('');
  const [tilawahJuz, setTilawahJuz] = useState(1);
  const [tilawahAyahStart, setTilawahAyahStart] = useState(1);
  const [tilawahAyahEnd, setTilawahAyahEnd] = useState(7);
  const [tilawahPages, setTilawahPages] = useState(2);
  const [tilawahNote, setTilawahNote] = useState('');

  const syncDateTilawahToLog = (nextEntries: TilawahEntry[], targetDate: string) => {
    const dayItems = nextEntries.filter((e) => e.date === targetDate);
    const totalPages = dayItems.reduce((sum, e) => sum + (e.pages || 0), 0);
    const latest = dayItems[0];
    onUpdateLog(targetDate, {
      tilawahPages: totalPages,
      tilawahSurah: latest ? latest.surah : '',
      tilawahAyah: latest ? latest.ayahEnd : 0,
    });
  };

  const resetTilawahForm = () => {
    setEditingTilawahId(null);
    setTilawahSurah('');
    setTilawahJuz(1);
    setTilawahAyahStart(1);
    setTilawahAyahEnd(7);
    setTilawahPages(2);
    setTilawahNote('');
  };

  const handleSaveTilawah = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSurah = tilawahSurah.trim() || 'Al-Fatihah';
    const start = Math.max(1, Math.min(300, Math.round(tilawahAyahStart || 1)));
    const end = Math.max(start, Math.min(300, Math.round(tilawahAyahEnd || start)));
    const juz = Math.max(1, Math.min(30, Math.round(tilawahJuz || 1)));
    const pages = Math.max(1, Math.min(604, Math.round(tilawahPages || 1)));
    const now = Date.now();

    let nextEntries: TilawahEntry[];
    let targetDate = selectedDate;
    if (editingTilawahId) {
      const existing = tilawahEntries.find((item) => item.id === editingTilawahId);
      targetDate = existing?.date || selectedDate;
      nextEntries = tilawahEntries.map((item) =>
        item.id === editingTilawahId
          ? {
              ...item,
              surah: cleanSurah,
              juz,
              ayahStart: start,
              ayahEnd: end,
              pages,
              note: tilawahNote.trim() || undefined,
            }
          : item
      );
      onNotify?.(`Catatan tilawah ${cleanSurah} diperbarui.`);
    } else {
      const newItem: TilawahEntry = {
        id: `til_${now}_${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        surah: cleanSurah,
        juz,
        ayahStart: start,
        ayahEnd: end,
        pages,
        note: tilawahNote.trim() || undefined,
        createdAtMs: now,
      };
      nextEntries = [newItem, ...tilawahEntries];
      onNotify?.(`Tilawah ${cleanSurah} (${pages} lembar) tersimpan.`);
    }

    audioEngine.playClick();
    onSetTilawahEntries(nextEntries);
    syncDateTilawahToLog(nextEntries, targetDate);
    resetTilawahForm();
  };

  const handleEditTilawah = (entry: TilawahEntry) => {
    setEditingTilawahId(entry.id);
    setTilawahSurah(entry.surah);
    setTilawahJuz(entry.juz ?? 1);
    setTilawahAyahStart(entry.ayahStart);
    setTilawahAyahEnd(entry.ayahEnd);
    setTilawahPages(entry.pages);
    setTilawahNote(entry.note || '');
  };

  const handleDeleteTilawah = (entry: TilawahEntry) => {
    const nextEntries = tilawahEntries.filter((x) => x.id !== entry.id);
    onSetTilawahEntries(nextEntries);
    syncDateTilawahToLog(nextEntries, entry.date);
    if (editingTilawahId === entry.id) {
      resetTilawahForm();
    }
    onNotify?.(`Catatan tilawah ${entry.surah} dihapus.`);
  };

  // Meditation Gong Timer (Buddha / Universal)
  const [medMins, setMedMins] = useState(10);
  const [medSecLeft, setMedSecLeft] = useState(10 * 60);
  const [medRunning, setMedRunning] = useState(false);

  useEffect(() => {
    if (!medRunning) return;
    const id = window.setInterval(() => {
      setMedSecLeft((prev) => {
        if (prev <= 1) {
          audioEngine.playGong();
          setMedRunning(false);
          return medMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [medRunning, medMins]);

  const checklist = mode === 'islam' && uzurActive && faith.uzurItems ? faith.uzurItems : faith.dailyItems;

  const toggleItem = (id: string) => {
    audioEngine.playClick();
    const next = completedIds.includes(id)
      ? completedIds.filter((x) => x !== id)
      : [...completedIds, id];
    onUpdateLog(selectedDate, {spiritualCompleted: next});
  };

  const handleAddRitual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onSetCustomRituals([
      ...workspace.customRituals,
      {
        id: `rit_${Date.now()}`,
        title: newTitle.trim(),
        kind: newKind,
        iconEmoji: newEmoji || 'sparkles',
        frequency: 'Harian',
        completedDates: [],
        answered: false,
        createdAtMs: Date.now(),
      },
    ]);
    setNewTitle('');
  };

  const toggleCustomRitualDate = (id: string) => {
    audioEngine.playClick();
    onSetCustomRituals(
      workspace.customRituals.map((r) => {
        if (r.id !== id) return r;
        const exists = r.completedDates.includes(selectedDate);
        return {
          ...r,
          completedDates: exists
            ? r.completedDates.filter((d) => d !== selectedDate)
            : [...r.completedDates, selectedDate],
        };
      })
    );
  };

  return (
    <div className="space-y-6">
      {/* Faith Mode Switcher */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-2xl font-bold">Adaptive Spiritual Engine</h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">{faith.specialNote}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              Tanggal: {selectedDate}
            </span>
            {onJumpToCalendarAlarm && (
              <button
                type="button"
                onClick={() => onJumpToCalendarAlarm('spiritual', `Pengingat Ibadah (${faith.label})`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold hover:opacity-85"
              >
                <AlarmClock className="w-3.5 h-3.5" /> Alarm Ibadah
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(FAITH_CONFIGS) as ReligionMode[]).map((rid) => (
            <button
              key={rid}
              type="button"
              onClick={() => {
                onUpdateProfile({religionMode: rid});
                setNewKind(rid === 'kristen' ? 'prayer' : 'ritual');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                mode === rid
                  ? 'bg-[var(--primary)] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {FAITH_CONFIGS[rid].label}
            </button>
          ))}
        </div>
      </section>

      {/* Daily Quote + Calendar Markers */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-subtle)] p-6 space-y-2">
          <p className="text-xs font-semibold text-[var(--primary)]">
            Kutipan Harian · {faith.label}
          </p>
          <blockquote className="font-editorial text-lg sm:text-xl italic leading-relaxed">
            &ldquo;{faith.quote}&rdquo;
          </blockquote>
          <p className="text-xs text-[var(--text-muted)] font-medium">— {faith.quoteSource}</p>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-3">
          <h2 className="text-sm font-semibold">Penanda Hari Suci &amp; Kalender</h2>
          {mode === 'hindu' && (
            <p className="text-xs text-[var(--text-muted)]">
              Penanda Hindu hari ini:{' '}
              <strong>{markers.balinese.length ? markers.balinese.join(', ') : 'Hari Biasa'}</strong>
            </p>
          )}
          {mode === 'konghucu' && (
            <p className="text-xs text-[var(--text-muted)]">
              Penanda Lunar hari ini:{' '}
              <strong>{markers.lunar.length ? markers.lunar.join(', ') : 'Tanggal Biasa'}</strong>
            </p>
          )}
          {mode === 'katolik' && (
            <p className="text-xs text-[var(--text-muted)]">
              Status Pantang/Puasa:{' '}
              <strong>{markers.pantangPuasa ? 'Hari Jumat (Pengingat Pantang)' : 'Hari Biasa'}</strong>
            </p>
          )}
          {mode === 'islam' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-muted)]">
                Mode Uzur / Halangan (tanpa putus streak)
              </span>
              <button
                type="button"
                onClick={() => onUpdateLog(selectedDate, {uzurMode: !uzurActive})}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  uzurActive
                    ? 'bg-pink-200 text-rose-900 dark:bg-pink-900/50 dark:text-pink-100'
                    : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
                }`}
              >
                {uzurActive ? 'Uzur Aktif' : 'Nonaktif'}
              </button>
            </div>
          )}
          {(mode === 'buddha' || mode === 'universal' || mode === 'kristen') && (
            <p className="text-xs text-[var(--text-muted)]">
              {mode === 'buddha'
                ? `Uposatha: ${markers.lunar.length ? 'Hari Suci Uposatha' : 'Hari Praktik Harian'}`
                : 'Semua checklist spiritual terhubung langsung ke XP harian & Soul Flame.'}
            </p>
          )}
        </div>
      </section>

      {/* Main Checklist + Faith-Specific Tools */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`lg:col-span-7 rounded-2xl border p-6 space-y-4 ${
            uzurActive && mode === 'islam'
              ? 'bg-pink-50/80 dark:bg-rose-950/20 border-pink-200 dark:border-rose-900'
              : 'bg-[var(--bg-card)] border-[var(--border-subtle)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {uzurActive && mode === 'islam'
                ? 'Amalan Pengganti Mode Uzur'
                : `Checklist Ibadah ${faith.label}`}
            </h2>
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {completedIds.length}/{checklist.length} selesai
            </span>
          </div>

          <div className="space-y-2">
            {checklist.map((item) => {
              const checked = completedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors ${
                    checked
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        checked ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <span className={`text-sm font-medium ${checked ? 'line-through opacity-75' : ''}`}>
                      {item.label}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">{item.category}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Tilawah / Meditation Gong / Prayer Wall + Custom Ritual */}
        <div className="lg:col-span-5 space-y-6">
          {mode === 'islam' && (() => {
            const totalTilawahPages = tilawahEntries.reduce((s, x) => s + (x.pages || 0), 0);
            const latestTilawah = tilawahEntries[0];
            return (
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--primary)]" />
                    <h3 className="text-sm font-semibold">Pelacak Tilawah Al-Qur&apos;an</h3>
                  </div>
                  <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-[var(--primary-soft)] text-[var(--primary)] font-semibold">
                    Total: {totalTilawahPages} Lembar
                  </span>
                </div>

                {latestTilawah && (
                  <div className="px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Bookmark Terakhir:</span>
                    <span className="font-semibold">
                      QS. {latestTilawah.surah} : Ayat {latestTilawah.ayahEnd} (Juz {latestTilawah.juz})
                    </span>
                  </div>
                )}

                <form onSubmit={handleSaveTilawah} className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="col-span-2 sm:col-span-2">
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Nama Surat</label>
                      <input
                        type="text"
                        required
                        value={tilawahSurah}
                        onChange={(e) => setTilawahSurah(e.target.value)}
                        placeholder="Misal: Al-Kahfi"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Juz (1-30)</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={tilawahJuz}
                        onChange={(e) => setTilawahJuz(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Ayat Mulai</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={tilawahAyahStart}
                        onChange={(e) => setTilawahAyahStart(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Ayat Selesai</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={tilawahAyahEnd}
                        onChange={(e) => setTilawahAyahEnd(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--text-muted)] mb-1">Lembar</label>
                      <input
                        type="number"
                        min={1}
                        max={604}
                        value={tilawahPages}
                        onChange={(e) => setTilawahPages(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={tilawahNote}
                    onChange={(e) => setTilawahNote(e.target.value)}
                    placeholder="Catatan tadabbur singkat (opsional)..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {editingTilawahId ? 'Simpan Perubahan' : 'Simpan Tilawah'}
                    </button>
                    {editingTilawahId && (
                      <button
                        type="button"
                        onClick={resetTilawahForm}
                        className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
                      >
                        Batal
                      </button>
                    )}
                  </div>
                </form>

                <div className="space-y-2 max-h-56 overflow-y-auto pt-1">
                  {tilawahEntries.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] text-center py-3 border border-dashed border-[var(--border-subtle)] rounded-xl">
                      Belum ada riwayat tilawah tersimpan. Isi form di atas lalu klik Simpan Tilawah.
                    </p>
                  ) : (
                    tilawahEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                          entry.date === selectedDate
                            ? 'border-[var(--primary)]/50 bg-[var(--primary-soft)]/50'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">QS. {entry.surah}</span>
                            <span className="font-mono-num text-[11px] text-[var(--primary)] font-medium">
                              Ayat {entry.ayahStart}-{entry.ayahEnd}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)] font-mono-num">
                              · Juz {entry.juz} · {entry.pages} lbr
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                            {entry.date}
                            {entry.note ? ` — ${entry.note}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditTilawah(entry)}
                            aria-label={`Edit tilawah ${entry.surah}`}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--primary)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTilawah(entry)}
                            aria-label={`Hapus tilawah ${entry.surah}`}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })()}

          {(mode === 'buddha' || mode === 'universal' || mode === 'hindu') && (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-3">
              <h3 className="text-sm font-semibold">Timer Meditasi dengan Gong Lembut</h3>
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold font-mono-num">
                  {String(Math.floor(medSecLeft / 60)).padStart(2, '0')}:
                  {String(medSecLeft % 60).padStart(2, '0')}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={medMins}
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      setMedMins(m);
                      setMedSecLeft(m * 60);
                    }}
                    className="px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
                  >
                    <option value={5}>5 mnt</option>
                    <option value={10}>10 mnt</option>
                    <option value={20}>20 mnt</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!medRunning) audioEngine.playGong();
                      setMedRunning(!medRunning);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium inline-flex items-center gap-1"
                  >
                    {medRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {medRunning ? 'Jeda' : 'Mulai'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMedRunning(false);
                      setMedSecLeft(medMins * 60);
                    }}
                    aria-label="Reset timer meditasi"
                    className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Custom Ritual & Prayer Wall CRUD */}
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[var(--primary)]" />
              <h3 className="text-sm font-semibold">
                {mode === 'kristen' ? 'Prayer Wall & Ritual Pribadi' : 'Ritual & Ibadah Kustom'}
              </h3>
            </div>

            <form onSubmit={handleAddRitual} className="flex flex-wrap gap-2">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={newKind === 'prayer' ? 'Tulis pokok doa...' : 'Tambah amalan sendiri...'}
                className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              />
              <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {MODULE_ICON_OPTIONS.filter((o) =>
                  ['sparkles', 'book', 'heart', 'sun', 'moon', 'compass'].includes(o.id)
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setNewEmoji(opt.id)}
                    aria-label={`Pilih ikon ritual ${opt.label}`}
                    className={`p-1.5 rounded-lg transition-colors ${
                      newEmoji === opt.id
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <ModuleIcon name={opt.id} className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah
              </button>
            </form>

            <div className="space-y-2">
              {workspace.customRituals.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-4 border border-dashed border-[var(--border-subtle)] rounded-xl">
                  Belum ada ritual atau pokok doa kustom. Tambahkan amalan pribadimu di atas.
                </p>
              ) : (
                workspace.customRituals.map((r) => {
                  const done = r.completedDates.includes(selectedDate);
                  const isEditing = editingRitId === r.id;
                  return (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
                    >
                      {isEditing ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="flex items-center gap-1 p-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                            {MODULE_ICON_OPTIONS.filter((o) =>
                              ['sparkles', 'book', 'heart', 'sun', 'moon', 'compass'].includes(o.id)
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setEditRitEmoji(opt.id)}
                                aria-label={`Edit ikon ritual ${opt.label}`}
                                className={`p-1 rounded ${
                                  editRitEmoji === opt.id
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
                            value={editRitTitle}
                            onChange={(e) => setEditRitTitle(e.target.value)}
                            className="flex-1 min-w-[120px] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
                          />
                          <input
                            type="text"
                            value={editRitFreq}
                            onChange={(e) => setEditRitFreq(e.target.value)}
                            className="w-20 px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!editRitTitle.trim()) return;
                              onSetCustomRituals(
                                workspace.customRituals.map((x) =>
                                  x.id === r.id
                                    ? {
                                        ...x,
                                        title: editRitTitle.trim(),
                                        iconEmoji: editRitEmoji || 'sparkles',
                                        frequency: editRitFreq.trim() || 'Harian',
                                      }
                                    : x
                                )
                              );
                              setEditingRitId(null);
                            }}
                            aria-label="Simpan ritual"
                            className="p-1.5 rounded-lg bg-[var(--primary)] text-white"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRitId(null)}
                            aria-label="Batal edit ritual"
                            className="p-1.5 rounded-lg border border-[var(--border-subtle)]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleCustomRitualDate(r.id)}
                            className="flex items-center gap-2 text-left flex-1 min-w-0"
                          >
                            <ModuleIcon name={r.iconEmoji} className="w-4 h-4 text-[var(--primary)] shrink-0" />
                            <span className={`text-xs font-medium truncate ${done ? 'line-through opacity-60' : ''}`}>
                              {r.title}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                              ({r.frequency})
                            </span>
                          </button>
                          {r.kind === 'prayer' && (
                            <button
                              type="button"
                              onClick={() =>
                                onSetCustomRituals(
                                  workspace.customRituals.map((x) =>
                                    x.id === r.id ? {...x, answered: !x.answered} : x
                                  )
                                )
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-medium ${
                                r.answered ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
                              }`}
                            >
                              {r.answered ? 'Dijawab' : 'Tandai Dijawab'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRitId(r.id);
                              setEditRitTitle(r.title);
                              setEditRitEmoji(r.iconEmoji);
                              setEditRitFreq(r.frequency);
                            }}
                            aria-label={`Edit ${r.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--primary)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSetCustomRituals(workspace.customRituals.filter((x) => x.id !== r.id))
                            }
                            aria-label={`Hapus ${r.title}`}
                            className="p-1 text-[var(--text-muted)] hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
