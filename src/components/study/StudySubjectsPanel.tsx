import React, {useMemo, useState} from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type {UserProfile} from '../../types/pixelbind';
import type {StudyMaterial, StudySession, StudySubject, StudySubjectStatus} from '../../types/study';
import {canCreateSubject} from '../../utils/featureGate';
import {STUDY_SUBJECT_COLORS, computeSubjectProgress, formatMinutesReadable} from '../../utils/studyLogic';
import {generateStudyId} from '../../services/studyService';

interface Props {
  profile: UserProfile;
  subjects: StudySubject[];
  materials: StudyMaterial[];
  sessions: StudySession[];
  selectedSubjectId: string;
  onSelectSubject: (id: string) => void;
  onUpsertSubject: (subject: StudySubject) => void;
  onSoftDeleteSubject: (subject: StudySubject) => void;
  onRestoreSubject: (subject: StudySubject) => void;
  onHardDeleteSubject: (subjectId: string) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
}

export const StudySubjectsPanel: React.FC<Props> = ({
  profile,
  subjects,
  materials,
  sessions,
  selectedSubjectId,
  onSelectSubject,
  onUpsertSubject,
  onSoftDeleteSubject,
  onRestoreSubject,
  onHardDeleteSubject,
  onNotify,
  onRequestUpgrade,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StudySubjectStatus | 'trash'>('active');
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<StudySubject | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [color, setColor] = useState(STUDY_SUBJECT_COLORS[0]);
  const [targetHours, setTargetHours] = useState('3');
  const [passingScore, setPassingScore] = useState('75');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<StudySubjectStatus>('active');
  const [formError, setFormError] = useState('');

  const activeCount = useMemo(
    () => subjects.filter((s) => !s.deletedAt && s.status === 'active').length,
    [subjects],
  );
  const trashCount = useMemo(() => subjects.filter((s) => Boolean(s.deletedAt)).length, [subjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects
      .filter((s) => {
        if (statusFilter === 'trash') return Boolean(s.deletedAt);
        if (s.deletedAt) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [subjects, search, statusFilter]);

  const openCreate = () => {
    const gate = canCreateSubject(activeCount, profile);
    if (!gate.allowed) {
      onRequestUpgrade?.(gate.reason);
      return;
    }
    setEditing(null);
    setName('');
    setCategory('');
    setColor(STUDY_SUBJECT_COLORS[activeCount % STUDY_SUBJECT_COLORS.length]);
    setTargetHours('3');
    setPassingScore('75');
    setDescription('');
    setStatus('active');
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (sub: StudySubject) => {
    setEditing(sub);
    setName(sub.name);
    setCategory(sub.category);
    setColor(sub.color);
    setTargetHours(String(Math.max(0.5, Math.round((sub.targetMinutesPerWeek / 60) * 10) / 10)));
    setPassingScore(String(sub.targetPassingScore ?? 75));
    setDescription(sub.description);
    setStatus(sub.status);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Nama pelajaran tidak boleh kosong.');
      return;
    }
    const hrs = Number(targetHours);
    if (!Number.isFinite(hrs) || hrs < 0 || hrs > 120) {
      setFormError('Target jam per minggu harus antara 0 hingga 120.');
      return;
    }
    const pass = Number(passingScore);
    if (!Number.isFinite(pass) || pass < 0 || pass > 100) {
      setFormError('Target nilai lulus harus antara 0 hingga 100.');
      return;
    }

    setSaving(true);
    const now = Date.now();
    const record: StudySubject = {
      id: editing?.id || generateStudyId('sub'),
      name: trimmedName.slice(0, 100),
      category: category.trim().slice(0, 50) || 'Umum',
      color,
      targetMinutesPerWeek: Math.round(hrs * 60),
      targetPassingScore: Math.round(pass),
      description: description.trim().slice(0, 500),
      status,
      legacyStudyGoalId: editing?.legacyStudyGoalId,
      createdAtMs: editing?.createdAtMs || now,
      updatedAtMs: now,
    };
    onUpsertSubject(record);
    onSelectSubject(record.id);
    onNotify(editing ? 'Pelajaran diperbarui.' : 'Pelajaran baru ditambahkan.');
    setFormOpen(false);
    setSaving(false);
  };

  const addGate = canCreateSubject(activeCount, profile);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bindexel-card rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--bx-muted)" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pelajaran atau tag..."
              className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) py-2 pl-9 pr-3 text-xs font-medium outline-none focus:border-(--bx-accent)"
            />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
          >
            {addGate.allowed ? <Plus className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
            <span>Pelajaran Baru</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              {id: 'active', label: `Aktif (${activeCount})`},
              {id: 'completed', label: 'Selesai'},
              {id: 'archived', label: 'Arsip'},
              {id: 'all', label: 'Semua'},
              {id: 'trash', label: `Sampah (${trashCount})`},
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-(--bx-accent) text-white'
                  : 'bg-(--bx-surface-2) text-(--bx-muted) hover:text-(--bx-text)'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Add / Edit Form */}
      {formOpen && (
        <form onSubmit={handleSubmit} className="bindexel-card rounded-3xl p-5 space-y-3 border border-(--bx-accent)/30">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold">{editing ? 'Edit Pelajaran' : 'Tambah Pelajaran Baru'}</h4>
            <button type="button" onClick={() => setFormOpen(false)} className="text-xs font-semibold text-(--bx-muted) cursor-pointer">Tutup</button>
          </div>
          {formError && <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300">{formError}</p>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Nama Pelajaran *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Kuliah, CPNS, Bahasa Inggris, Skill Baru"
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-sm outline-none focus:border-(--bx-accent)"
              />
            </label>
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Kategori / Tag</span>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Contoh: Ujian, Bahasa, Karir"
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-sm outline-none focus:border-(--bx-accent)"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Target Jam / Minggu</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={120}
                value={targetHours}
                onChange={(e) => setTargetHours(e.target.value)}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Target Nilai Lulus (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={passingScore}
                onChange={(e) => setPassingScore(e.target.value)}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs font-semibold">
              <span className="text-(--bx-muted)">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudySubjectStatus)}
                className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-sm"
              >
                <option value="active">Aktif</option>
                <option value="completed">Selesai</option>
                <option value="archived">Arsip</option>
              </select>
            </label>
          </div>

          <div>
            <span className="text-xs font-semibold text-(--bx-muted)">Warna Badge</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {STUDY_SUBJECT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  className={`h-7 w-7 rounded-full border-2 transition cursor-pointer ${
                    color === hex ? 'border-(--bx-text) scale-110' : 'border-transparent'
                  }`}
                  style={{backgroundColor: hex}}
                  aria-label={`Pilih warna ${hex}`}
                />
              ))}
            </div>
          </div>

          <label className="block text-xs font-semibold">
            <span className="text-(--bx-muted)">Tujuan / Deskripsi Singkat</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Apa hasil akhir yang ingin dicapai?"
              className="mt-1 w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-sm outline-none focus:border-(--bx-accent)"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl px-4 py-2 text-xs font-semibold text-(--bx-muted) cursor-pointer">
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-(--bx-accent) px-5 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Buat Pelajaran'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bindexel-card rounded-3xl p-8 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-(--bx-accent) opacity-70" />
          <p className="mt-3 text-sm font-bold">
            {statusFilter === 'trash' ? 'Sampah kosong.' : 'Belum ada pelajaran di daftar ini.'}
          </p>
          <p className="mt-1 text-xs text-(--bx-muted)">
            {statusFilter === 'trash'
              ? 'Item yang dihapus akan disimpan selama 30 hari sebelum dibersihkan otomatis.'
              : 'Tambahkan pelajaran pertama seperti Kuliah, CPNS, Bahasa Inggris, atau Skill Baru.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((sub) => {
            const prog = computeSubjectProgress(sub, materials, sessions);
            const isSelected = selectedSubjectId === sub.id;
            return (
              <div
                key={sub.id}
                onClick={() => !sub.deletedAt && onSelectSubject(sub.id)}
                className={`bindexel-card rounded-3xl p-4 transition cursor-pointer ${
                  isSelected ? 'ring-2 ring-(--bx-accent)' : 'hover:border-(--bx-accent)/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{backgroundColor: sub.color}} />
                      <h4 className="truncate text-sm font-extrabold">{sub.name}</h4>
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-(--bx-muted)">
                      {sub.category || 'Umum'}
                      {sub.status === 'archived' && ' · Diarsipkan'}
                      {sub.status === 'completed' && ' · Selesai'}
                      {sub.deletedAt && ' · Di Sampah'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {sub.deletedAt ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onRestoreSubject(sub)}
                          className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                          title="Pulihkan pelajaran"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onHardDeleteSubject(sub.id)}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Hapus permanen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(sub)}
                          className="rounded-lg p-1.5 text-(--bx-muted) hover:text-(--bx-text) hover:bg-(--bx-surface-2) cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpsertSubject({
                              ...sub,
                              status: sub.status === 'archived' ? 'active' : 'archived',
                              updatedAtMs: Date.now(),
                            })
                          }
                          className="rounded-lg p-1.5 text-(--bx-muted) hover:text-amber-600 hover:bg-(--bx-surface-2) cursor-pointer"
                          title={sub.status === 'archived' ? 'Aktifkan kembali' : 'Arsipkan'}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSoftDeleteSubject(sub)}
                          className="rounded-lg p-1.5 text-(--bx-muted) hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          title="Pindahkan ke Sampah 30 hari"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {sub.description && (
                  <p className="mt-2 line-clamp-2 text-xs text-(--bx-muted)">{sub.description}</p>
                )}

                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="inline-flex items-center gap-1 text-(--bx-muted)">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      {prog.understoodMaterials}/{prog.totalMaterials} paham
                    </span>
                    <span style={{color: sub.color}}>{prog.overallPct}%</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-(--bx-surface-2)">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{width: `${prog.overallPct}%`, backgroundColor: sub.color}}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-(--bx-muted)">
                    <span>Minggu ini: {formatMinutesReadable(prog.weekMinutes)} / {formatMinutesReadable(sub.targetMinutesPerWeek)}</span>
                    <span>Total: {formatMinutesReadable(prog.totalMinutesAll)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
