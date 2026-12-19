import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  BookMarked,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  FlaskConical,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingDown,
  Upload,
} from 'lucide-react';
import type {UserProfile} from '../../types/pixelbind';
import type {
  StudyAttempt,
  StudyCheatSheet,
  StudyCycle,
  StudyCycleBlockType,
  StudyDoc,
  StudyFlashcard,
  StudyLab,
  StudyMaterial,
  StudyMistake,
  StudyMistakeReason,
  StudySubject,
} from '../../types/study';
import {toDateKey} from '../../utils/analytics';
import {checkStudyFeature} from '../../utils/featureGate';
import {buildWeaknessMap, computeNextSpacedReview, isValidReferenceUrl} from '../../utils/studyLogic';
import {generateStudyId} from '../../services/studyService';

export type CompanionViewId = 'cycles' | 'mistakes' | 'labs' | 'library' | 'flashcards' | 'weakness';

interface Props {
  view: CompanionViewId;
  profile: UserProfile;
  subject: StudySubject | undefined;
  materials: StudyMaterial[];
  cycles: StudyCycle[];
  mistakes: StudyMistake[];
  labs: StudyLab[];
  cheatSheets: StudyCheatSheet[];
  docs: StudyDoc[];
  flashcards: StudyFlashcard[];
  attempts: StudyAttempt[];
  onUpsertCycle: (c: StudyCycle) => void;
  onDeleteCycle: (id: string) => void;
  onUpsertMistake: (m: StudyMistake) => void;
  onDeleteMistake: (id: string) => void;
  onDrillMistakes: () => void;
  onUpsertLab: (l: StudyLab) => void;
  onDeleteLab: (id: string) => void;
  onUpsertCheatSheet: (cs: StudyCheatSheet) => void;
  onDeleteCheatSheet: (id: string) => void;
  onUpsertDoc: (d: StudyDoc) => void;
  onDeleteDoc: (id: string) => void;
  onUpsertFlashcard: (fc: StudyFlashcard) => void;
  onDeleteFlashcard: (id: string) => void;
  onUpsertMaterial?: (m: StudyMaterial) => void;
  onNotify: (msg: string) => void;
  onRequestUpgrade?: (reason: string) => void;
}

const REASON_LABELS: Record<StudyMistakeReason, string> = {
  kurang_teliti: 'Kurang teliti',
  lupa_konsep: 'Lupa konsep / pasal',
  salah_tafsir: 'Salah tafsir soal',
};

async function compressImageToWebp(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas tidak tersedia'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/webp', 0.72);
        if (dataUrl.length > 235_000) {
          resolve(canvas.toDataURL('image/webp', 0.45));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => reject(new Error('Gagal memuat gambar'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

export const StudyCompanionsPanel: React.FC<Props> = ({
  view,
  profile,
  subject,
  materials,
  cycles,
  mistakes,
  labs,
  cheatSheets,
  docs,
  flashcards,
  attempts,
  onUpsertCycle,
  onDeleteCycle,
  onUpsertMistake,
  onDeleteMistake,
  onDrillMistakes,
  onUpsertLab,
  onDeleteLab,
  onUpsertCheatSheet,
  onDeleteCheatSheet,
  onUpsertDoc,
  onDeleteDoc,
  onUpsertFlashcard,
  onDeleteFlashcard,
  onUpsertMaterial,
  onNotify,
  onRequestUpgrade,
}) => {
  const [blockTitle, setBlockTitle] = useState('');
  const [blockType, setBlockType] = useState<StudyCycleBlockType>('material');
  const [blockMins, setBlockMins] = useState('20');

  const [labTitle, setLabTitle] = useState('');
  const [labStepInput, setLabStepInput] = useState('');
  const [labUrl, setLabUrl] = useState('');

  const [csTitle, setCsTitle] = useState('');
  const [csContent, setCsContent] = useState('');

  const [docTitle, setDocTitle] = useState('');
  const [docTotal, setDocTotal] = useState('100');
  const [docUrl, setDocUrl] = useState('');

  const [fcFront, setFcFront] = useState('');
  const [fcBack, setFcBack] = useState('');
  const [fcIndex, setFcIndex] = useState(0);
  const [fcFlipped, setFcFlipped] = useState(false);

  const weaknessGate = checkStudyFeature('weakness_map', profile);
  const todayKey = toDateKey();

  const subjectCycles = useMemo(() => (subject ? cycles.filter((c) => c.subjectId === subject.id) : cycles), [cycles, subject]);
  const subjectMistakes = useMemo(() => (subject ? mistakes.filter((m) => m.subjectId === subject.id) : mistakes), [mistakes, subject]);
  const subjectLabs = useMemo(() => (subject ? labs.filter((l) => l.subjectId === subject.id) : labs), [labs, subject]);
  const subjectSheets = useMemo(() => (subject ? cheatSheets.filter((s) => s.subjectId === subject.id) : cheatSheets), [cheatSheets, subject]);
  const subjectDocs = useMemo(() => (subject ? docs.filter((d) => d.subjectId === subject.id) : docs), [docs, subject]);
  const subjectCards = useMemo(() => (subject ? flashcards.filter((f) => f.subjectId === subject.id) : flashcards), [flashcards, subject]);
  const weaknessRows = useMemo(() => buildWeaknessMap(attempts, subject?.id), [attempts, subject?.id]);
  const dueReviews = useMemo(
    () => materials.filter((m) => !m.deletedAt && (!subject || m.subjectId === subject.id) && m.reviewDate && m.reviewDate <= todayKey),
    [materials, subject, todayKey],
  );

  if (!subject && view !== 'weakness' && view !== 'mistakes') {
    return (
      <div className="bindexel-card rounded-3xl p-8 text-center">
        <p className="text-sm font-bold">Pilih pelajaran terlebih dahulu</p>
        <p className="mt-1 text-xs text-(--bx-muted)">Semua siklus belajar, lab praktek, contekan, dan kartu hafalan akan tersimpan per pelajaran.</p>
      </div>
    );
  }

  // ---------- ALUR SESI (CYCLE MODE) ----------
  if (view === 'cycles' && subject) {
    const activeCycle = subjectCycles[0];
    const handleAddBlock = (e: React.FormEvent) => {
      e.preventDefault();
      if (!blockTitle.trim()) return;
      const now = Date.now();
      const newBlock = {
        id: generateStudyId('blk'),
        type: blockType,
        title: blockTitle.trim().slice(0, 120),
        durationMinutes: Math.max(5, Math.min(180, Number(blockMins) || 20)),
        completed: false,
      };
      if (!activeCycle) {
        onUpsertCycle({
          id: generateStudyId('cyc'),
          subjectId: subject.id,
          title: `Alur Belajar ${subject.name}`,
          blocks: [newBlock],
          createdAtMs: now,
          updatedAtMs: now,
        });
      } else {
        onUpsertCycle({
          ...activeCycle,
          blocks: [...activeCycle.blocks, newBlock],
          updatedAtMs: now,
        });
      }
      setBlockTitle('');
      onNotify('Blok Alur Sesi ditambahkan.');
    };

    const doneCount = activeCycle?.blocks.filter((b) => b.completed).length || 0;

    return (
      <div className="space-y-4">
        <div className="bindexel-card rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-(--bx-accent)">Cycle Mode</p>
              <h3 className="text-lg font-extrabold">Alur Sesi · {subject.name}</h3>
              <p className="text-xs text-(--bx-muted)">Susun urutan [Materi] → [Mini-Kuis] → [Praktek] agar belajar selalu tuntas.</p>
            </div>
            {activeCycle && (
              <button
                type="button"
                onClick={() => {
                  onDeleteCycle(activeCycle.id);
                  onNotify('Alur sesi dihapus.');
                }}
                className="rounded-xl p-2 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                title="Reset alur"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleAddBlock} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              value={blockType}
              onChange={(e) => setBlockType(e.target.value as StudyCycleBlockType)}
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs font-bold sm:col-span-3"
            >
              <option value="material">Materi</option>
              <option value="mini_quiz">Mini-Kuis</option>
              <option value="practice_lab">Praktek</option>
            </select>
            <input
              type="text"
              value={blockTitle}
              onChange={(e) => setBlockTitle(e.target.value)}
              placeholder="Contoh: Baca Bab 1, Kuis 10 soal, Buat latihan..."
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs sm:col-span-5"
            />
            <input
              type="number"
              min={5}
              max={180}
              value={blockMins}
              onChange={(e) => setBlockMins(e.target.value)}
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs sm:col-span-2"
              title="Durasi menit"
            />
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-xl bg-(--bx-accent) px-3 py-2 text-xs font-bold text-white sm:col-span-2 cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Tambah
            </button>
          </form>

          <div className="mt-5 space-y-2.5">
            {!activeCycle || activeCycle.blocks.length === 0 ? (
              <p className="py-6 text-center text-xs text-(--bx-muted)">Belum ada blok alur sesi. Mulai dengan menambahkan blok Materi pertama.</p>
            ) : (
              activeCycle.blocks.map((blk, idx) => {
                const prevDone = idx === 0 || activeCycle.blocks[idx - 1].completed;
                const label = blk.type === 'material' ? 'MATERI' : blk.type === 'mini_quiz' ? 'MINI-KUIS' : 'PRAKTEK';
                return (
                  <div
                    key={blk.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 transition ${
                      blk.completed
                        ? 'border-emerald-500/35 bg-emerald-500/8'
                        : !prevDone
                          ? 'border-(--bx-border) bg-(--bx-surface-2)/40 opacity-80'
                          : 'border-(--bx-accent)/40 bg-(--bx-surface-2)'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!blk.completed && !prevDone) {
                            onNotify('Saran lembut: selesaikan tahap sebelumnya terlebih dahulu agar urutan maksimal.');
                          }
                          const updated = activeCycle.blocks.map((b) => (b.id === blk.id ? {...b, completed: !b.completed} : b));
                          onUpsertCycle({...activeCycle, blocks: updated, updatedAtMs: Date.now()});
                        }}
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 cursor-pointer ${
                          blk.completed ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-(--bx-border)'
                        }`}
                      >
                        {blk.completed ? <CheckCircle2 className="h-4 w-4" /> : <span className="text-[11px] font-bold">{idx + 1}</span>}
                      </button>
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-(--bx-accent)">{label} · {blk.durationMinutes} mnt</p>
                        <p className={`truncate text-sm font-bold ${blk.completed ? 'line-through text-(--bx-muted)' : ''}`}>{blk.title}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const updated = activeCycle.blocks.filter((b) => b.id !== blk.id);
                        onUpsertCycle({...activeCycle, blocks: updated, updatedAtMs: Date.now()});
                      }}
                      className="rounded-lg p-1.5 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          {activeCycle && activeCycle.blocks.length > 0 && (
            <div className="mt-4 flex items-center justify-between text-xs font-bold text-(--bx-muted)">
              <span>Progres siklus: {doneCount}/{activeCycle.blocks.length} selesai</span>
              <button
                type="button"
                onClick={() => {
                  const reset = activeCycle.blocks.map((b) => ({...b, completed: false}));
                  onUpsertCycle({...activeCycle, blocks: reset, updatedAtMs: Date.now()});
                  onNotify('Alur sesi direset untuk putaran baru.');
                }}
                className="inline-flex items-center gap-1 text-(--bx-accent) cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Ulangi Siklus
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------- BUKU SALAH ----------
  if (view === 'mistakes') {
    const unresolved = subjectMistakes.filter((m) => !m.resolved);
    return (
      <div className="space-y-4">
        <div className="bindexel-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
          <div>
            <h3 className="text-base font-extrabold">Buku Salah ({unresolved.length} aktif)</h3>
            <p className="text-xs text-(--bx-muted)">Setiap jawaban salah dari latihan/ujian otomatis masuk ke sini agar bisa diperbaiki.</p>
          </div>
          {unresolved.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  unresolved.slice(0, 10).forEach((m) => {
                    onUpsertFlashcard({
                      id: generateStudyId('fc'),
                      subjectId: m.subjectId,
                      sourceRef: 'Buku Salah',
                      front: m.prompt,
                      back: `${m.correctOptionText}${m.explanation ? `\n\n${m.explanation}` : ''}`,
                      status: 'new',
                      reviewStage: 0,
                      createdAtMs: Date.now(),
                      updatedAtMs: Date.now(),
                    });
                  });
                  onNotify(`${Math.min(10, unresolved.length)} soal salah diubah menjadi Kartu Hafalan.`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-(--bx-border) px-3 py-2 text-xs font-bold cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" /> Jadikan Kartu Hafalan
              </button>
              <button
                type="button"
                onClick={onDrillMistakes}
                className="inline-flex items-center gap-1.5 rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> Latih Ulang Soal Salah
              </button>
            </div>
          )}
        </div>

        {subjectMistakes.length === 0 ? (
          <div className="bindexel-card rounded-3xl p-8 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-emerald-500 opacity-75" />
            <p className="mt-2 text-sm font-bold">Belum ada catatan kesalahan</p>
            <p className="mt-1 text-xs text-(--bx-muted)">Kerjakan latihan di Bank Soal untuk mulai melacak titik rawan belajarmu.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {subjectMistakes.map((m) => (
              <div key={m.id} className="bindexel-card rounded-3xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className={`text-sm font-bold ${m.resolved ? 'line-through text-(--bx-muted)' : ''}`}>{m.prompt}</p>
                  <button
                    type="button"
                    onClick={() => onDeleteMistake(m.id)}
                    className="rounded-lg p-1 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl bg-rose-500/10 p-2.5">
                    <span className="font-bold text-rose-600 dark:text-rose-300">Jawabanmu: </span>{m.selectedOptionText}
                  </div>
                  <div className="rounded-xl bg-emerald-500/10 p-2.5">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">Seharusnya: </span>{m.correctOptionText}
                  </div>
                </div>
                {m.explanation && <p className="text-xs text-(--bx-muted)">{m.explanation}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <select
                    value={m.reason}
                    onChange={(e) => onUpsertMistake({...m, reason: e.target.value as StudyMistakeReason, updatedAtMs: Date.now()})}
                    className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-2.5 py-1 text-xs font-semibold"
                  >
                    {Object.entries(REASON_LABELS).map(([k, lbl]) => <option key={k} value={k}>Alasan: {lbl}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={() => onUpsertMistake({...m, resolved: !m.resolved, updatedAtMs: Date.now()})}
                    className={`rounded-xl px-3 py-1 text-xs font-bold cursor-pointer ${
                      m.resolved ? 'bg-(--bx-surface-2) text-(--bx-muted)' : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {m.resolved ? 'Tandai Belum Paham' : 'Sudah Dikuasai'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------- LAB PRAKTEK ----------
  if (view === 'labs' && subject) {
    const handleAddLab = (e: React.FormEvent) => {
      e.preventDefault();
      if (!labTitle.trim()) return;
      if (!isValidReferenceUrl(labUrl)) {
        onNotify('Link hasil harus diawali https:// atau http://.');
        return;
      }
      const steps = labStepInput
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((label) => ({id: generateStudyId('stp'), label, done: false}));
      const now = Date.now();
      onUpsertLab({
        id: generateStudyId('lab'),
        subjectId: subject.id,
        title: labTitle.trim().slice(0, 160),
        description: '',
        steps: steps.length ? steps : [{id: generateStudyId('stp'), label: 'Kerjakan tugas praktek sesuai panduan', done: false}],
        notes: '',
        resultUrl: labUrl.trim(),
        completed: false,
        createdAtMs: now,
        updatedAtMs: now,
      });
      setLabTitle('');
      setLabStepInput('');
      setLabUrl('');
      onNotify('Tugas Lab Praktek ditambahkan.');
    };

    return (
      <div className="space-y-4">
        <form onSubmit={handleAddLab} className="bindexel-card rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-(--bx-accent)" />
            <h3 className="text-sm font-extrabold">Tambah Tugas Lab Praktek · {subject.name}</h3>
          </div>
          <input
            type="text"
            value={labTitle}
            onChange={(e) => setLabTitle(e.target.value)}
            placeholder="Judul tugas praktek..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
          />
          <textarea
            rows={2}
            value={labStepInput}
            onChange={(e) => setLabStepInput(e.target.value)}
            placeholder="Langkah ceklis (1 baris = 1 langkah)..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <input
              type="url"
              value={labUrl}
              onChange={(e) => setLabUrl(e.target.value)}
              placeholder="Link hasil https://... (opsional)"
              className="flex-1 rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
            />
            <button type="submit" className="rounded-xl bg-(--bx-accent) px-4 py-2 text-xs font-bold text-white cursor-pointer">
              Simpan Lab
            </button>
          </div>
        </form>

        {subjectLabs.length === 0 ? (
          <div className="bindexel-card rounded-3xl p-8 text-center text-xs text-(--bx-muted)">Belum ada tugas praktek.</div>
        ) : (
          subjectLabs.map((lab) => (
            <div key={lab.id} className="bindexel-card rounded-3xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold">{lab.title}</h4>
                <button
                  type="button"
                  onClick={() => onDeleteLab(lab.id)}
                  className="rounded-lg p-1 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {lab.steps.map((st) => (
                  <label key={st.id} className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={st.done}
                      onChange={() => {
                        const steps = lab.steps.map((x) => (x.id === st.id ? {...x, done: !x.done} : x));
                        onUpsertLab({...lab, steps, completed: steps.every((x) => x.done), updatedAtMs: Date.now()});
                      }}
                      className="h-4 w-4 accent-(--bx-accent)"
                    />
                    <span className={st.done ? 'line-through text-(--bx-muted)' : ''}>{st.label}</span>
                  </label>
                ))}
              </div>
              <textarea
                rows={2}
                value={lab.notes}
                onChange={(e) => onUpsertLab({...lab, notes: e.target.value, updatedAtMs: Date.now()})}
                placeholder="Catatan hasil uji / evaluasi mandiri..."
                className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-(--bx-border) px-3 py-1.5 text-xs font-semibold cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Unggah Screenshot (WebP hemat)</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const dataUrl = await compressImageToWebp(file);
                        onUpsertLab({...lab, screenshotDataUrl: dataUrl, updatedAtMs: Date.now()});
                        onNotify('Screenshot terkompresi WebP tersimpan.');
                      } catch {
                        onNotify('Gagal memproses gambar.');
                      }
                    }}
                  />
                </label>
                {lab.resultUrl && isValidReferenceUrl(lab.resultUrl) && (
                  <a href={lab.resultUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-(--bx-accent)">
                    <ExternalLink className="h-3.5 w-3.5" /> Buka Hasil
                  </a>
                )}
              </div>
              {lab.screenshotDataUrl && (
                <img src={lab.screenshotDataUrl} alt={`Bukti ${lab.title}`} className="max-h-48 rounded-2xl border border-(--bx-border) object-cover" />
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // ---------- CONTEKAN & PUSTAKA ----------
  if (view === 'library' && subject) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Cheat Sheets */}
        <div className="bindexel-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-(--bx-accent)" />
            <h3 className="text-sm font-extrabold">Contekan Cepat (Cheat Sheet)</h3>
          </div>
          <p className="text-[11px] text-(--bx-muted)">Tersedia saat Mode Latihan, otomatis dikunci saat Simulasi Ujian.</p>
          <input
            type="text"
            value={csTitle}
            onChange={(e) => setCsTitle(e.target.value)}
            placeholder="Judul lembar contekan..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
          />
          <textarea
            rows={3}
            value={csContent}
            onChange={(e) => setCsContent(e.target.value)}
            placeholder="Rumus, pasal, atau ringkasan kilat..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!csTitle.trim() || !csContent.trim()) return;
              const now = Date.now();
              onUpsertCheatSheet({
                id: generateStudyId('cs'),
                subjectId: subject.id,
                title: csTitle.trim().slice(0, 140),
                content: csContent.slice(0, 30000),
                createdAtMs: now,
                updatedAtMs: now,
              });
              setCsTitle('');
              setCsContent('');
              onNotify('Contekan tersimpan.');
            }}
            className="w-full rounded-xl bg-(--bx-accent) py-2 text-xs font-bold text-white cursor-pointer"
          >
            Simpan Contekan
          </button>
          <div className="space-y-2 pt-2">
            {subjectSheets.map((cs) => (
              <div key={cs.id} className="rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/70 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold">{cs.title}</p>
                  <button type="button" onClick={() => onDeleteCheatSheet(cs.id)} className="text-(--bx-muted) hover:text-rose-500 cursor-pointer">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-xs text-(--bx-muted)">{cs.content}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Pustaka Metadata (NO raw PDF in Firestore) */}
        <div className="bindexel-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-(--bx-accent)" />
            <h3 className="text-sm font-extrabold">Rak Pustaka Dokumen</h3>
          </div>
          <p className="text-[11px] text-(--bx-muted)">Simpan judul, tautan, & halaman terakhir dibaca (hemat kuota: file PDF mentah tidak diunggah ke server).</p>
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Judul buku / modul / PDF..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              max={10000}
              value={docTotal}
              onChange={(e) => setDocTotal(e.target.value)}
              placeholder="Total halaman"
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
            />
            <input
              type="url"
              value={docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              placeholder="https://... (opsional)"
              className="rounded-xl border border-(--bx-border) bg-(--bx-surface-2) px-3 py-2 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              if (!docTitle.trim()) return;
              if (!isValidReferenceUrl(docUrl)) {
                onNotify('Link harus diawali https:// atau http://.');
                return;
              }
              const now = Date.now();
              onUpsertDoc({
                id: generateStudyId('doc'),
                subjectId: subject.id,
                title: docTitle.trim().slice(0, 160),
                author: '',
                referenceUrl: docUrl.trim(),
                totalPages: Math.max(1, Number(docTotal) || 100),
                lastReadPage: 0,
                note: '',
                createdAtMs: now,
                updatedAtMs: now,
              });
              setDocTitle('');
              setDocUrl('');
              onNotify('Dokumen ditambahkan ke rak pustaka.');
            }}
            className="w-full rounded-xl bg-(--bx-accent) py-2 text-xs font-bold text-white cursor-pointer"
          >
            Tambah ke Pustaka
          </button>

          <div className="space-y-2 pt-2">
            {subjectDocs.map((d) => (
              <div key={d.id} className="rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/70 p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-(--bx-accent)" />
                    <p className="truncate text-xs font-extrabold">{d.title}</p>
                  </div>
                  <button type="button" onClick={() => onDeleteDoc(d.id)} className="text-(--bx-muted) hover:text-rose-500 cursor-pointer">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-(--bx-muted)">Hal. terakhir:</span>
                  <input
                    type="number"
                    min={0}
                    max={d.totalPages}
                    value={d.lastReadPage}
                    onChange={(e) => onUpsertDoc({...d, lastReadPage: Math.min(d.totalPages, Math.max(0, Number(e.target.value) || 0)), updatedAtMs: Date.now()})}
                    className="w-16 rounded-lg border border-(--bx-border) bg-(--bx-surface) px-2 py-0.5 text-center font-bold"
                  />
                  <span className="text-(--bx-muted)">/ {d.totalPages}</span>
                  {d.referenceUrl && isValidReferenceUrl(d.referenceUrl) && (
                    <a href={d.referenceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto text-(--bx-accent) font-bold">
                      Buka
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------- KARTU HAFALAN CEPAT ----------
  if (view === 'flashcards' && subject) {
    const safeIdx = subjectCards.length ? fcIndex % subjectCards.length : 0;
    const currentCard = subjectCards[safeIdx];

    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="bindexel-card rounded-3xl p-5 lg:col-span-7 flex flex-col justify-between min-h-[260px]">
          <div className="flex items-center justify-between text-xs font-bold text-(--bx-muted)">
            <span>Kartu Hafalan Cepat · {subjectCards.length ? `${safeIdx + 1}/${subjectCards.length}` : '0'}</span>
            {currentCard && <span className="uppercase text-(--bx-accent)">{currentCard.status === 'known' ? 'Dikuasai' : currentCard.status === 'review' ? 'Ulang' : 'Baru'}</span>}
          </div>

          {!currentCard ? (
            <p className="py-12 text-center text-xs text-(--bx-muted)">Tambahkan kartu hafalan atau ubah soal di Buku Salah dalam 1 klik.</p>
          ) : (
            <button
              type="button"
              onClick={() => setFcFlipped((f) => !f)}
              className="my-4 flex min-h-[150px] w-full flex-col items-center justify-center rounded-2xl border border-(--bx-accent)/30 bg-(--bx-surface-2) p-6 text-center transition hover:border-(--bx-accent) cursor-pointer"
            >
              <span className="text-[10px] font-bold uppercase tracking-widest text-(--bx-accent)">
                {fcFlipped ? 'Jawaban / Penjelasan' : 'Pertanyaan (klik untuk balik)'}
              </span>
              <p className="mt-2 whitespace-pre-wrap text-sm font-bold leading-relaxed">
                {fcFlipped ? currentCard.back : currentCard.front}
              </p>
            </button>
          )}

          {currentCard && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onDeleteFlashcard(currentCard.id)}
                className="rounded-xl p-2 text-(--bx-muted) hover:text-rose-500 cursor-pointer"
                title="Hapus kartu"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const sr = computeNextSpacedReview(0, todayKey);
                    onUpsertFlashcard({...currentCard, status: 'review', reviewDate: sr.reviewDate, reviewStage: 0, updatedAtMs: Date.now()});
                    setFcFlipped(false);
                    setFcIndex((i) => i + 1);
                  }}
                  className="rounded-xl bg-amber-500/15 px-4 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 cursor-pointer"
                >
                  Perlu Ulang
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const sr = computeNextSpacedReview(currentCard.reviewStage || 0, todayKey);
                    onUpsertFlashcard({...currentCard, status: 'known', reviewDate: sr.reviewDate, reviewStage: sr.nextStage, updatedAtMs: Date.now()});
                    setFcFlipped(false);
                    setFcIndex((i) => i + 1);
                  }}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Sudah Hafal
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="bindexel-card rounded-3xl p-4 space-y-2.5 lg:col-span-5">
          <h4 className="text-sm font-extrabold">Buat Kartu Baru</h4>
          <textarea
            rows={2}
            value={fcFront}
            onChange={(e) => setFcFront(e.target.value)}
            placeholder="Sisi depan (pertanyaan / istilah)..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
          />
          <textarea
            rows={3}
            value={fcBack}
            onChange={(e) => setFcBack(e.target.value)}
            placeholder="Sisi belakang (jawaban / definisi)..."
            className="w-full rounded-xl border border-(--bx-border) bg-(--bx-surface-2) p-2.5 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (!fcFront.trim() || !fcBack.trim()) return;
              const now = Date.now();
              onUpsertFlashcard({
                id: generateStudyId('fc'),
                subjectId: subject.id,
                front: fcFront.trim().slice(0, 1000),
                back: fcBack.trim().slice(0, 2000),
                status: 'new',
                reviewStage: 0,
                createdAtMs: now,
                updatedAtMs: now,
              });
              setFcFront('');
              setFcBack('');
              onNotify('Kartu hafalan ditambahkan.');
            }}
            className="w-full rounded-xl bg-(--bx-accent) py-2 text-xs font-bold text-white cursor-pointer"
          >
            Simpan Kartu
          </button>
        </div>
      </div>
    );
  }

  // ---------- ULANG TERJADWAL & PETA KELEMAHAN ----------
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="bindexel-card rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-extrabold">Ulang Terjadwal (H+1, H+3, H+7, H+14)</h3>
        {dueReviews.length === 0 ? (
          <p className="text-xs text-(--bx-muted)">Belum ada materi yang jatuh tempo untuk diulang hari ini.</p>
        ) : (
          dueReviews.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 rounded-2xl border border-(--bx-border) bg-(--bx-surface-2)/70 p-3">
              <div>
                <p className="text-xs font-extrabold">{m.title}</p>
                <p className="text-[10px] text-(--bx-muted)">Jadwal review: {m.reviewDate}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const sr = computeNextSpacedReview(m.reviewStage || 0, todayKey);
                  onUpsertMaterial?.({...m, reviewDate: sr.reviewDate, reviewStage: sr.nextStage, updatedAtMs: Date.now()});
                  onNotify(`Siap diulang lagi di ${sr.reviewDate} (${sr.label}).`);
                }}
                className="rounded-xl bg-(--bx-accent) px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
              >
                Sudah Diulang
              </button>
            </div>
          ))
        )}
      </div>

      <div className="bindexel-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-(--bx-accent)" />
            <h3 className="text-sm font-extrabold">Peta Kelemahan Topik</h3>
          </div>
          {!weaknessGate.allowed && <Lock className="h-4 w-4 text-(--bx-muted)" />}
        </div>

        {!weaknessGate.allowed ? (
          <div className="rounded-2xl bg-(--bx-surface-2) p-4 text-center">
            <p className="text-xs font-semibold text-(--bx-muted)">{weaknessGate.reason}</p>
            <button
              type="button"
              onClick={() => onRequestUpgrade?.(weaknessGate.reason)}
              className="mt-3 rounded-xl bg-(--bx-accent) px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              Buka Akses Penuh
            </button>
          </div>
        ) : weaknessRows.length === 0 ? (
          <p className="text-xs text-(--bx-muted)">Selesaikan minimal 1 paket kuis untuk melihat topik terlemah & rata-rata waktu jawab.</p>
        ) : (
          <div className="space-y-2.5">
            {weaknessRows.map((row) => (
              <div key={row.topic} className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span>{row.topic}</span>
                  <span className={row.accuracyPct < 60 ? 'text-rose-500' : row.accuracyPct < 80 ? 'text-amber-500' : 'text-emerald-600'}>
                    {row.accuracyPct}% ({row.correct}/{row.total}) · {row.avgSec}d/soal
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-(--bx-surface-2)">
                  <div
                    className={`h-full rounded-full ${row.accuracyPct < 60 ? 'bg-rose-500' : row.accuracyPct < 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    style={{width: `${row.accuracyPct}%`}}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
