import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CalendarClock,
  ExternalLink,
  Link2,
  Lock,
  Plus,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {UserProfile} from '../../types/pixelbind';
import type {StudyMastery, StudyMaterial, StudySubject} from '../../types/study';
import {toDateKey} from '../../utils/analytics';
import {checkStudyFeature} from '../../utils/featureGate';
import {
  computeNextSpacedReview,
  getTomorrowDateKey,
  hasEditConflict,
  isMaterialOverdue,
  isValidReferenceUrl,
} from '../../utils/studyLogic';
import {generateStudyId} from '../../services/studyService';

interface Props {
  profile: UserProfile;
  subject: StudySubject | undefined;
  materials: StudyMaterial[];
  onUpsertMaterial: (material: StudyMaterial) => void;
  onDeleteMaterial: (id: string) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
}

const MASTERY_META: Record<StudyMastery, {label: string; cls: string}> = {
  not_started: {label: 'Belum Dipelajari', cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300'},
  confused: {label: 'Masih Bingung', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300'},
  understood: {label: 'Paham', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'},
};

export const StudyMaterialsPanel: React.FC<Props> = ({
  profile,
  subject,
  materials,
  onUpsertMaterial,
  onDeleteMaterial,
  onNotify,
  onRequestUpgrade,
}) => {
  const [search, setSearch] = useState('');
  const [masteryFilter, setMasteryFilter] = useState<'all' | StudyMastery>('all');
  const [sortBy, setSortBy] = useState<'priority' | 'date'>('priority');
  const [activeId, setActiveId] = useState<string>('');
  const [newTitle, setNewTitle] = useState('');
  const [newTargetDate, setNewTargetDate] = useState(() => toDateKey());
  const [newUrl, setNewUrl] = useState('');
  const [formErr, setFormErr] = useState('');

  // Debounced autosave state for notes editor
  const [draftNotes, setDraftNotes] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [urlErr, setUrlErr] = useState('');
  const [baseUpdatedMs, setBaseUpdatedMs] = useState(0);
  const [conflictDetected, setConflictDetected] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const [saveLabel, setSaveLabel] = useState('');

  const reviewGate = checkStudyFeature('review_dates', profile);
  const shiftGate = checkStudyFeature('auto_shift_overdue', profile);
  const todayKey = toDateKey();

  const subjectMaterials = useMemo(() => {
    if (!subject) return [];
    const q = search.trim().toLowerCase();
    return materials
      .filter((m) => !m.deletedAt && m.subjectId === subject.id)
      .filter((m) => (masteryFilter === 'all' ? true : m.mastery === masteryFilter))
      .filter((m) => (!q ? true : m.title.toLowerCase().includes(q) || m.notes.toLowerCase().includes(q)))
      .sort((a, b) =>
        sortBy === 'priority'
          ? a.priority - b.priority || b.updatedAtMs - a.updatedAtMs
          : (a.targetDate || '9999-12-31').localeCompare(b.targetDate || '9999-12-31'),
      );
  }, [subject, materials, search, masteryFilter, sortBy]);

  const activeMaterial = useMemo(
    () => subjectMaterials.find((m) => m.id === activeId) || subjectMaterials[0],
    [subjectMaterials, activeId],
  );

  // Sync editor when switching selected material
  useEffect(() => {
    if (!activeMaterial) {
      setDraftNotes('');
      setDraftUrl('');
      setConflictDetected(false);
      return;
    }
    if (activeMaterial.id !== activeId) {
      setActiveId(activeMaterial.id);
    }
    setDraftNotes(activeMaterial.notes);
    setDraftUrl(activeMaterial.referenceUrl);
    setBaseUpdatedMs(activeMaterial.updatedAtMs);
    setConflictDetected(false);
    setUrlErr('');
    setSaveLabel('');
  }, [activeMaterial?.id]);

  // Conflict check when cloud/state updates same material while editing
  useEffect(() => {
    if (!activeMaterial || !baseUpdatedMs) return;
    if (hasEditConflict(baseUpdatedMs, activeMaterial.updatedAtMs) && activeMaterial.notes !== draftNotes) {
      setConflictDetected(true);
    }
  }, [activeMaterial?.updatedAtMs]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const scheduleNotesSave = (nextNotes: string, mat: StudyMaterial) => {
    setDraftNotes(nextNotes);
    setSaveLabel('Menyimpan...');
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      const now = Date.now();
      onUpsertMaterial({...mat, notes: nextNotes, updatedAtMs: now});
      setBaseUpdatedMs(now);
      setConflictDetected(false);
      setSaveLabel('Tersimpan');
    }, 1500);
  };

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject) return;
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setFormErr('Judul materi wajib diisi.');
      return;
    }
    if (!isValidReferenceUrl(newUrl)) {
      setFormErr('Link referensi harus diawali https:// atau http://.');
      return;
    }
    setFormErr('');
    const now = Date.now();
    const created: StudyMaterial = {
      id: generateStudyId('mat'),
      subjectId: subject.id,
      title: trimmed.slice(0, 160),
      notes: '',
      referenceUrl: newUrl.trim(),
      mastery: 'not_started',
      targetDate: newTargetDate || todayKey,
      reviewStage: 0,
      priority: subjectMaterials.length + 1,
      createdAtMs: now,
      updatedAtMs: now,
    };
    onUpsertMaterial(created);
    setActiveId(created.id);
    setNewTitle('');
    setNewUrl('');
    onNotify('Materi baru ditambahkan.');
  };

  const handleSpeak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onNotify('Peramban belum mendukung fitur Baca Suara.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 1200));
    utter.lang = 'id-ID';
    utter.rate = 1;
    window.speechSynthesis.speak(utter);
  };

  if (!subject) {
    return (
      <div className="bindexel-card rounded-3xl p-8 text-center">
        <p className="text-sm font-bold">Pilih atau buat pelajaran terlebih dahulu</p>
        <p className="mt-1 text-xs text-(--bx-muted)">Materi pembahasan dan catatan akan otomatis terkelompok per pelajaran.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left: List & quick create */}
      <div className="space-y-3 lg:col-span-5">
        <form onSubmit={handleAddMaterial} className="bindexel-card rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: subject.color}} />
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-(--bx-muted)">
              Materi · {subject.name}
            </h4>
          </div>
          {formErr && <p className="text-[11px] font-semibold text-rose-500">{formErr}</p>}
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Judul materi yang dibahas..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-medium outline-none focus:border-(--bx-accent)"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={newTargetDate}
              onChange={(e) => setNewTargetDate(e.target.value)}
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs"
            />
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://... (opsional)"
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-(--bx-accent) py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Materi</span>
          </button>
        </form>

        <div className="bindexel-card rounded-3xl p-4 space-y-2.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-(--bx-muted)" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari materi..."
                className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) py-1.5 pl-8 pr-2 text-xs outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setSortBy((s) => (s === 'priority' ? 'date' : 'priority'))}
              className="inline-flex items-center gap-1 rounded-xl border border-(--bx-border) px-2.5 py-1.5 text-[11px] font-bold text-(--bx-muted) cursor-pointer"
              title="Ubah urutan"
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              <span>{sortBy === 'priority' ? 'Prioritas' : 'Tanggal'}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(['all', 'not_started', 'confused', 'understood'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMasteryFilter(m)}
                className={`rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                  masteryFilter === m ? 'bg-(--bx-accent) text-white' : 'bg-(--bx-surface-2) text-(--bx-muted)'
                }`}
              >
                {m === 'all' ? 'Semua' : MASTERY_META[m].label}
              </button>
            ))}
          </div>

          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {subjectMaterials.length === 0 ? (
              <p className="py-6 text-center text-xs text-(--bx-muted)">Belum ada materi sesuai filter.</p>
            ) : (
              subjectMaterials.map((mat) => {
                const overdue = isMaterialOverdue(mat, todayKey);
                const selected = activeMaterial?.id === mat.id;
                return (
                  <div
                    key={mat.id}
                    onClick={() => setActiveId(mat.id)}
                    className={`rounded-2xl border p-3 transition cursor-pointer ${
                      selected
                        ? 'border-(--bx-accent) bg-(--bx-accent)/8'
                        : 'border-(--bx-border) bg-(--bx-surface-2)/60 hover:border-(--bx-accent)/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-extrabold leading-snug">{mat.title}</p>
                      <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${MASTERY_META[mat.mastery].cls}`}>
                        {MASTERY_META[mat.mastery].label}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-(--bx-muted)">
                      <span>Target: {mat.targetDate || '-'}{overdue ? ' (Terlewat)' : ''}</span>
                      {overdue && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!shiftGate.allowed) {
                              onRequestUpgrade?.(shiftGate.reason);
                              return;
                            }
                            onUpsertMaterial({...mat, targetDate: getTomorrowDateKey(todayKey), updatedAtMs: Date.now()});
                            onNotify('Jadwal materi digeser ke besok.');
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                        >
                          {!shiftGate.allowed && <Lock className="h-2.5 w-2.5" />}
                          Geser ke Besok
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right: Editor */}
      <div className="lg:col-span-7">
        {!activeMaterial ? (
          <div className="bindexel-card rounded-3xl p-8 text-center">
            <p className="text-sm font-bold">Pilih materi untuk membaca atau mengedit catatan</p>
            <p className="mt-1 text-xs text-(--bx-muted)">Catatan otomatis tersimpan setiap 1,5 detik untuk menghemat kuota penyimpanan.</p>
          </div>
        ) : (
          <div className="bindexel-card rounded-3xl p-5 space-y-4">
            {conflictDetected && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" />
                  Versi terbaru terdeteksi dari sesi lain.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftNotes(activeMaterial.notes);
                    setBaseUpdatedMs(activeMaterial.updatedAtMs);
                    setConflictDetected(false);
                  }}
                  className="underline cursor-pointer"
                >
                  Muat terbaru
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-start justify-between gap-2">
              <input
                type="text"
                value={activeMaterial.title}
                onChange={(e) => onUpsertMaterial({...activeMaterial, title: e.target.value, updatedAtMs: Date.now()})}
                className="flex-1 bg-transparent text-lg font-extrabold outline-none"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSpeak(`${activeMaterial.title}. ${draftNotes}`)}
                  className="inline-flex items-center gap-1 rounded-xl border border-(--bx-border) px-2.5 py-1.5 text-xs font-semibold text-(--bx-muted) hover:text-(--bx-accent) cursor-pointer"
                  title="Baca suara"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Baca</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMaterial(activeMaterial.id);
                    setActiveId('');
                    onNotify('Materi dihapus.');
                  }}
                  className="rounded-xl p-1.5 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                  title="Hapus materi"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mastery 3-stage */}
            <div className="flex flex-wrap gap-2">
              {(['not_started', 'confused', 'understood'] as const).map((stage) => (
                <button
                  key={stage}
                  type="button"
                  onClick={() => {
                    const next: StudyMaterial = {...activeMaterial, mastery: stage, updatedAtMs: Date.now()};
                    if (stage === 'understood' && reviewGate.allowed) {
                      const sr = computeNextSpacedReview(activeMaterial.reviewStage || 0, todayKey);
                      next.reviewDate = sr.reviewDate;
                      next.reviewStage = sr.nextStage;
                      onNotify(`Mantap! Jadwal ulang otomatis di ${sr.reviewDate} (${sr.label}).`);
                    }
                    onUpsertMaterial(next);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    activeMaterial.mastery === stage
                      ? 'bg-(--bx-accent) text-white'
                      : 'bg-(--bx-surface-2) text-(--bx-muted) hover:text-(--bx-text)'
                  }`}
                >
                  {MASTERY_META[stage].label}
                </button>
              ))}
            </div>

            {/* Dates & priority */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold">
                <span className="text-(--bx-muted)">Tanggal Target</span>
                <input
                  type="date"
                  value={activeMaterial.targetDate}
                  onChange={(e) => onUpsertMaterial({...activeMaterial, targetDate: e.target.value, updatedAtMs: Date.now()})}
                  className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs font-semibold">
                <span className="inline-flex items-center gap-1 text-(--bx-muted)">
                  <CalendarClock className="h-3 w-3" />
                  Ulang Terjadwal
                  {!reviewGate.allowed && <Lock className="h-3 w-3" />}
                </span>
                <input
                  type="date"
                  value={activeMaterial.reviewDate || ''}
                  onChange={(e) => {
                    if (!reviewGate.allowed) {
                      onRequestUpgrade?.(reviewGate.reason);
                      return;
                    }
                    onUpsertMaterial({...activeMaterial, reviewDate: e.target.value, updatedAtMs: Date.now()});
                  }}
                  className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs"
                />
              </label>
              <label className="text-xs font-semibold">
                <span className="text-(--bx-muted)">Prioritas (1=teratas)</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={activeMaterial.priority}
                  onChange={(e) => onUpsertMaterial({...activeMaterial, priority: Math.max(1, Number(e.target.value) || 1), updatedAtMs: Date.now()})}
                  className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs"
                />
              </label>
            </div>

            {/* Safe https:// reference URL */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-(--bx-muted)">
                <Link2 className="h-3.5 w-3.5" />
                <span>Link Referensi (hanya http:// atau https://)</span>
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="url"
                  value={draftUrl}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDraftUrl(v);
                    if (!isValidReferenceUrl(v)) {
                      setUrlErr('Gunakan URL diawali https:// atau http://');
                    } else {
                      setUrlErr('');
                    }
                  }}
                  onBlur={() => {
                    if (isValidReferenceUrl(draftUrl)) {
                      onUpsertMaterial({...activeMaterial, referenceUrl: draftUrl.trim(), updatedAtMs: Date.now()});
                    }
                  }}
                  placeholder="https://..."
                  className="flex-1 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-1.5 text-xs outline-none focus:border-(--bx-accent)"
                />
                {draftUrl && isValidReferenceUrl(draftUrl) && (
                  <a
                    href={draftUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-(--bx-border) px-3 py-1.5 text-xs font-semibold text-(--bx-accent)"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Buka</span>
                  </a>
                )}
              </div>
              {urlErr && <p className="mt-1 text-[11px] font-semibold text-rose-500">{urlErr}</p>}
            </div>

            {/* Notes textarea w/ 1.5s debounce autosave */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-(--bx-muted)">
                <span>Ringkasan & Catatan Pembahasan</span>
                {saveLabel && <span className="text-emerald-600 dark:text-emerald-400">{saveLabel}</span>}
              </div>
              <textarea
                rows={10}
                value={draftNotes}
                onChange={(e) => scheduleNotesSave(e.target.value, activeMaterial)}
                placeholder="Tulis poin penting, rumus, pasal, atau rangkuman pembahasan di sini..."
                className="mt-1.5 w-full rounded-2xl border border-(--bx-border) bg-(--bx-surface-2) p-3.5 text-sm leading-relaxed outline-none focus:border-(--bx-accent)"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
