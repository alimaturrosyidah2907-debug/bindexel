import React, {useState} from 'react';
import confetti from 'canvas-confetti';
import {
  BatteryLow,
  Check,
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHRONOTYPE_OPTIONS,
  ENNEAGRAM_OPTIONS,
  HATE_LANGUAGE_OPTIONS,
  INTELLIGENCE_PROFILES,
  LIFE_PATH_INSIGHTS,
  LOVE_LANGUAGE_OPTIONS,
  MBTI_PROFILES,
  STRESS_RESPONSE_OPTIONS,
  synthesizePersonalityProfile,
  TEMPERAMENT_PROFILES,
} from '../data/spiritualData';
import type {DreamItem, WorkspaceState} from '../types/pixelbind';
import {computeLifePath, computeWeton, computeZodiacAndShio} from '../utils/analytics';
import {compressImageToWebP} from '../utils/crypto';

interface SelfDiscoveryHubProps {
  workspace: WorkspaceState;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onSetDreams: (dreams: DreamItem[]) => void;
  onSoftDeleteToast: (label: string, undo: () => void) => void;
  onNotify?: (msg: string) => void;
}

export const SelfDiscoveryHub: React.FC<SelfDiscoveryHubProps> = ({
  workspace,
  onUpdateProfile,
  onSetDreams,
  onSoftDeleteToast,
  onNotify,
}) => {
  const {profile} = workspace;
  const mbti = MBTI_PROFILES[profile.mbtiType] || MBTI_PROFILES.INFP;
  const {zodiac, shio, age} = computeZodiacAndShio(profile.birthDate);
  const weton = computeWeton(profile.birthDate);
  const lifePathNumber = computeLifePath(profile.birthDate);
  const lifePathInfo = lifePathNumber ? LIFE_PATH_INSIGHTS[lifePathNumber] : null;
  const hateLangs = profile.hateLanguage || [];

  const combinedSynthesis = synthesizePersonalityProfile({
    displayName: profile.fullName || profile.nickname,
    age,
    birthDate: profile.birthDate,
    zodiac,
    shio,
    wetonLabel: weton.label,
    neptu: weton.neptu,
    lifePathNumber,
    mbtiType: profile.mbtiType,
    temperament: profile.temperament,
    intelligenceType: profile.intelligenceType,
    enneagramType: profile.enneagramType,
    chronotype: profile.chronotype,
    stressResponse: profile.stressResponse,
    loveLanguage: profile.loveLanguage,
    hateLanguage: hateLangs,
    coreValues: profile.coreValues,
  });

  const handleSyncPersonality = () => {
    onUpdateProfile({personalitySyncedAtMs: Date.now()});
    void confetti({particleCount: 40, spread: 55, origin: {y: 0.72}});
    onNotify?.('Analisis kepribadian gabungan berhasil disinkronkan!');
  };

  const [newCoreValue, setNewCoreValue] = useState('');
  const [dreamTitle, setDreamTitle] = useState('');
  const [dreamCategory, setDreamCategory] = useState<DreamItem['category']>('Karir');
  const [dreamDate, setDreamDate] = useState('2027-06-01');
  const [dreamCover, setDreamCover] = useState<string>('');
  const [newMilestoneText, setNewMilestoneText] = useState<Record<string, string>>({});
  const [showAnsweredGallery, setShowAnsweredGallery] = useState(false);

  // Edit Dream Card & Milestone CRUD state
  const [editingDreamId, setEditingDreamId] = useState<string | null>(null);
  const [editDreamTitle, setEditDreamTitle] = useState('');
  const [editDreamCat, setEditDreamCat] = useState<DreamItem['category']>('Karir');
  const [editDreamDate, setEditDreamDate] = useState('');
  const [editingMsKey, setEditingMsKey] = useState<string | null>(null);
  const [editMsText, setEditMsText] = useState('');

  const activeDreams = workspace.dreams.filter((d) => !d.deletedAt && d.isAnswered === showAnsweredGallery);

  const handleAddCoreValue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoreValue.trim() || profile.coreValues.length >= 5) return;
    onUpdateProfile({coreValues: [...profile.coreValues, newCoreValue.trim()]});
    setNewCoreValue('');
  };

  const handleAddDream = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dreamTitle.trim()) return;
    const item: DreamItem = {
      id: `drm_${Date.now()}`,
      dreamTitle: dreamTitle.trim(),
      category: dreamCategory,
      targetDate: dreamDate,
      coverImage: dreamCover || undefined,
      milestones: [{id: 'ms-1', text: 'Langkah pertama minggu ini', done: false}],
      isAnswered: false,
      createdAtMs: Date.now(),
    };
    onSetDreams([item, ...workspace.dreams]);
    setDreamTitle('');
    setDreamCover('');
  };

  const toggleMilestone = (dreamId: string, msId: string) => {
    const next = workspace.dreams.map((d) => {
      if (d.id !== dreamId) return d;
      const updatedMs = d.milestones.map((m) => (m.id === msId ? {...m, done: !m.done} : m));
      const allDone = updatedMs.length > 0 && updatedMs.every((m) => m.done);
      if (allDone) {
        void confetti({particleCount: 60, spread: 70, origin: {y: 0.7}});
      }
      return {...d, milestones: updatedMs};
    });
    onSetDreams(next);
  };

  return (
    <div className="space-y-6">
      {/* Daily Energy Battery */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="font-editorial text-2xl font-bold">Ruang &ldquo;Kenali Diriku&rdquo;</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Kartu identitas kepribadian, baterai energi harian, &amp; papan visi impian
            </p>
          </div>
          <div className="font-mono-num text-sm font-bold text-[var(--primary)]">
            Energi Hari Ini: {profile.energyLevel}%
          </div>
        </div>

        <input
          type="range"
          min={0}
          max={100}
          value={profile.energyLevel}
          onChange={(e) => onUpdateProfile({energyLevel: Number(e.target.value)})}
          aria-label="Slider baterai energi harian"
          className="w-full accent-[var(--primary)]"
        />

        <input
          type="text"
          value={profile.energyNote}
          onChange={(e) => onUpdateProfile({energyNote: e.target.value})}
          placeholder="Apa yang menguras atau mengisi energimu hari ini?"
          className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
        />

        {profile.energyLevel < 30 && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm"
          >
            <BatteryLow className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                Energi Sedang Rendah ({profile.energyLevel}%)
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                Sarankan untuk menunda tugas non-prioritas, memilih aktivitas ringan, dan memprioritaskan istirahat yang cukup.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Identity Form & MBTI Analysis */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <h2 className="text-base font-semibold">Profil Identitas &amp; Nilai Diri</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Nama Lengkap</label>
              <input
                type="text"
                value={profile.fullName}
                onChange={(e) => onUpdateProfile({fullName: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Nickname Liga (3-20 kar)</label>
              <input
                type="text"
                minLength={3}
                maxLength={20}
                value={profile.nickname}
                onChange={(e) => onUpdateProfile({nickname: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Tanggal Lahir</label>
              <input
                type="date"
                value={profile.birthDate}
                onChange={(e) => onUpdateProfile({birthDate: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">Tipe MBTI</label>
              <select
                value={profile.mbtiType}
                onChange={(e) => onUpdateProfile({mbtiType: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
              >
                {Object.keys(MBTI_PROFILES).map((code) => (
                  <option key={code} value={code}>
                    {code} — {MBTI_PROFILES[code].title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Zodiak &amp; Usia</span>
              <strong className="text-[var(--text-main)]">{zodiac} · {age ?? '-'} th</strong>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Shio &amp; Weton Jawa</span>
              <strong className="text-[var(--text-main)]">
                {shio} · {weton.label} {weton.neptu > 0 ? `(Neptu ${weton.neptu})` : ''}
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-muted)] block">Life Path Number</span>
              <strong className="text-[var(--primary)] font-mono-num">
                {lifePathNumber ? `#${lifePathNumber} ${lifePathInfo?.title || ''}` : '-'}
              </strong>
            </div>
          </div>

          {/* 4 Tipe Kepribadian & Kecerdasan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                4 Tipe Kepribadian (Temperamen)
              </label>
              <select
                value={profile.temperament || ''}
                onChange={(e) => onUpdateProfile({temperament: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="">Pilih Temperamen...</option>
                {TEMPERAMENT_PROFILES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Tipe Kecerdasan Dominan
              </label>
              <select
                value={profile.intelligenceType || ''}
                onChange={(e) => onUpdateProfile({intelligenceType: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="">Pilih Tipe Kecerdasan...</option>
                {INTELLIGENCE_PROFILES.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Tipe Enneagram
              </label>
              <select
                value={profile.enneagramType || ''}
                onChange={(e) => onUpdateProfile({enneagramType: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="">Pilih Enneagram...</option>
                {ENNEAGRAM_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-muted)] mb-1">
                Kronotipe Energi Harian
              </label>
              <select
                value={profile.chronotype || ''}
                onChange={(e) => onUpdateProfile({chronotype: e.target.value})}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <option value="">Pilih Kronotipe...</option>
                {CHRONOTYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-muted)] mb-1">
              Respon Stres Alami (Stress Response)
            </label>
            <select
              value={profile.stressResponse || ''}
              onChange={(e) => onUpdateProfile({stressResponse: e.target.value})}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="">Pilih pola respons saat tertekan...</option>
              {STRESS_RESPONSE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {/* Love Languages */}
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-2">Love Language</p>
            <div className="flex flex-wrap gap-1.5">
              {LOVE_LANGUAGE_OPTIONS.map((ll) => {
                const active = profile.loveLanguage.includes(ll);
                return (
                  <button
                    key={ll}
                    type="button"
                    onClick={() =>
                      onUpdateProfile({
                        loveLanguage: active
                          ? profile.loveLanguage.filter((x) => x !== ll)
                          : [...profile.loveLanguage, ll].slice(0, 5),
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {ll}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hate Languages */}
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
              Hate Language (Hal yang Menguras Energi Emosi)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {HATE_LANGUAGE_OPTIONS.map((hl) => {
                const active = hateLangs.includes(hl);
                return (
                  <button
                    key={hl}
                    type="button"
                    onClick={() =>
                      onUpdateProfile({
                        hateLanguage: active
                          ? hateLangs.filter((x) => x !== hl)
                          : [...hateLangs, hl].slice(0, 6),
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                      active
                        ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {hl}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Values (max 5) */}
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
              Core Values ({profile.coreValues.length}/5)
            </p>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {profile.coreValues.map((cv) => (
                <button
                  key={cv}
                  type="button"
                  onClick={() =>
                    onUpdateProfile({coreValues: profile.coreValues.filter((x) => x !== cv)})
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                >
                  {cv} ×
                </button>
              ))}
            </div>
            {profile.coreValues.length < 5 && (
              <form onSubmit={handleAddCoreValue} className="flex gap-2">
                <input
                  type="text"
                  value={newCoreValue}
                  onChange={(e) => setNewCoreValue(e.target.value)}
                  placeholder="Tambah nilai hidup..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
                >
                  Tambah
                </button>
              </form>
            )}
          </div>

          {/* Sinkronkan Button */}
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={handleSyncPersonality}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              <RefreshCw className="w-4 h-4" />
              Sinkronkan Analisis Kepribadian
            </button>
          </div>
        </div>

        {/* MBTI & Combined Personality Analysis Card */}
        <div className="lg:col-span-6 space-y-5">
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[var(--primary)]">Analisis Kepribadian MBTI</p>
              <h2 className="font-editorial text-2xl font-bold mt-0.5">
                {mbti.code} — {mbti.title}
              </h2>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-1">Kekuatan Utama</h3>
                <ul className="list-disc pl-5 space-y-1">
                  {mbti.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-1">Potensi Blind Spot</h3>
                <ul className="list-disc pl-5 space-y-1">
                  {mbti.blindSpots.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text-muted)] mb-1">Strategi Meredakan Stres</h3>
                <ul className="list-disc pl-5 space-y-1">
                  {mbti.stressRelief.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Unified Synced Personality Synthesis */}
          <div className="rounded-2xl bg-[var(--bg-card)] border-2 border-[var(--primary)]/30 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  Analisis Kepribadian Gabungan
                </span>
                <h2 className="font-editorial text-lg font-bold mt-0.5">
                  {combinedSynthesis.headline}
                </h2>
              </div>
              <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
                {profile.personalitySyncedAtMs
                  ? `Tersinkronisasi: ${new Date(profile.personalitySyncedAtMs).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'Belum disinkronkan'}
              </span>
            </div>

            {!profile.personalitySyncedAtMs ? (
              <div className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
                Lengkapi data profil psikologi, tanggal lahir, dan preferensi di sebelah kiri, lalu klik tombol <strong>Sinkronkan Analisis Kepribadian</strong> untuk menyusun pembacaan karakter gabungan Anda.
              </div>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed">
                <p className="p-3.5 rounded-xl bg-[var(--primary-soft)] text-[var(--text-main)] font-medium">
                  {combinedSynthesis.narrative}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                    <p className="font-bold text-[var(--primary)]">Potensi &amp; Kekuatan Sinergis</p>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--text-muted)]">
                      {combinedSynthesis.strengthHighlights.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                    <p className="font-bold text-[var(--primary)]">Dinamika Relasi &amp; Batas Emosi</p>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--text-muted)]">
                      {combinedSynthesis.relationalNotes.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                  <p className="font-bold text-[var(--primary)]">Kompas Keseimbangan &amp; Pertumbuhan</p>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--text-muted)]">
                    {combinedSynthesis.growthCompass.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Dream Board & Milestone Checklist + Answered Gallery */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Dream Board &amp; Galeri Impian Terkabul</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Lengkapi sub-target untuk melihat progres otomatis &amp; selebrasi konfeti saat 100%
            </p>
          </div>
          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setShowAnsweredGallery(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                !showAnsweredGallery ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              Impian Aktif
            </button>
            <button
              type="button"
              onClick={() => setShowAnsweredGallery(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                showAnsweredGallery ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm' : 'text-[var(--text-muted)]'
              }`}
            >
              Galeri Impian &amp; Doa Terkabul
            </button>
          </div>
        </div>

        {!showAnsweredGallery && (
          <form onSubmit={handleAddDream} className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            <input
              type="text"
              required
              value={dreamTitle}
              onChange={(e) => setDreamTitle(e.target.value)}
              placeholder="Judul impian baru..."
              className="md:col-span-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
            <select
              value={dreamCategory}
              onChange={(e) => setDreamCategory(e.target.value as DreamItem['category'])}
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            >
              <option value="Karir">Karir</option>
              <option value="Pendidikan">Pendidikan</option>
              <option value="Finansial">Finansial</option>
              <option value="Spiritual">Spiritual</option>
              <option value="Personal">Personal</option>
            </select>
            <div className="flex gap-2">
              <input
                type="date"
                value={dreamDate}
                onChange={(e) => setDreamDate(e.target.value)}
                className="flex-1 px-2.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
              />
              <label className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] cursor-pointer flex items-center justify-center" title="Upload foto sampul">
                <ImageIcon className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setDreamCover(await compressImageToWebP(f));
                  }}
                />
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Tambah Impian
            </button>
          </form>
        )}

        {activeDreams.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
            {showAnsweredGallery
              ? 'Belum ada impian yang ditandai terkabul. Selesaikan impian aktifmu lalu pindahkan ke galeri ini.'
              : 'Belum ada Dream Board. Tambahkan target impian pertamamu melalui formulir di atas.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {activeDreams.map((dream) => {
              const doneCount = dream.milestones.filter((m) => m.done).length;
              const pct = dream.milestones.length
                ? Math.round((doneCount / dream.milestones.length) * 100)
                : 0;
              const isEditingDream = editingDreamId === dream.id;
              return (
                <div
                  key={dream.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
                >
                  {dream.coverImage && (
                    <img
                      src={dream.coverImage}
                      alt={dream.dreamTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-36 object-cover rounded-lg"
                    />
                  )}
                  {isEditingDream ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editDreamTitle}
                        onChange={(e) => setEditDreamTitle(e.target.value)}
                        aria-label="Edit judul impian"
                        className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={editDreamCat}
                          onChange={(e) => setEditDreamCat(e.target.value as DreamItem['category'])}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
                        >
                          <option value="Karir">Karir</option>
                          <option value="Pendidikan">Pendidikan</option>
                          <option value="Finansial">Finansial</option>
                          <option value="Spiritual">Spiritual</option>
                          <option value="Personal">Personal</option>
                        </select>
                        <input
                          type="date"
                          value={editDreamDate}
                          onChange={(e) => setEditDreamDate(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-mono-num"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!editDreamTitle.trim()) return;
                            onSetDreams(
                              workspace.dreams.map((d) =>
                                d.id === dream.id
                                  ? {
                                      ...d,
                                      dreamTitle: editDreamTitle.trim(),
                                      category: editDreamCat,
                                      targetDate: editDreamDate,
                                    }
                                  : d
                              )
                            );
                            setEditingDreamId(null);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium"
                        >
                          <Check className="w-3.5 h-3.5" /> Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDreamId(null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs"
                        >
                          <X className="w-3.5 h-3.5" /> Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {dream.category} · Target {dream.targetDate || '-'}
                        </p>
                        <h3 className="text-base font-semibold mt-0.5">{dream.dreamTitle}</h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDreamId(dream.id);
                            setEditDreamTitle(dream.dreamTitle);
                            setEditDreamCat(dream.category);
                            setEditDreamDate(dream.targetDate);
                          }}
                          aria-label={`Edit impian ${dream.dreamTitle}`}
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--primary)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const prev = workspace.dreams;
                            onSetDreams(
                              workspace.dreams.map((d) =>
                                d.id === dream.id ? {...d, deletedAt: new Date().toISOString()} : d
                              )
                            );
                            onSoftDeleteToast('Kartu impian dihapus', () => onSetDreams(prev));
                          }}
                          aria-label={`Hapus impian ${dream.dreamTitle}`}
                          className="p-1.5 text-[var(--text-muted)] hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[var(--text-muted)]">Progress Milestone</span>
                      <span className="font-mono-num font-semibold">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        style={{width: `${pct}%`, backgroundColor: 'var(--primary)'}}
                        className="h-full rounded-full transition-all"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {dream.milestones.map((m) => {
                      const msKey = `${dream.id}:${m.id}`;
                      const isEditingMs = editingMsKey === msKey;
                      return (
                        <div key={m.id} className="flex items-center justify-between gap-2 text-xs py-0.5">
                          {isEditingMs ? (
                            <div className="flex items-center gap-1.5 flex-1">
                              <input
                                type="text"
                                value={editMsText}
                                onChange={(e) => setEditMsText(e.target.value)}
                                className="flex-1 px-2 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!editMsText.trim()) return;
                                  onSetDreams(
                                    workspace.dreams.map((d) =>
                                      d.id === dream.id
                                        ? {
                                            ...d,
                                            milestones: d.milestones.map((item) =>
                                              item.id === m.id ? {...item, text: editMsText.trim()} : item
                                            ),
                                          }
                                        : d
                                    )
                                  );
                                  setEditingMsKey(null);
                                }}
                                className="p-1 rounded bg-[var(--primary)] text-white"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMsKey(null)}
                                className="p-1 rounded border border-[var(--border-subtle)]"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleMilestone(dream.id, m.id)}
                                className="flex items-center gap-2 text-left flex-1 min-w-0"
                              >
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 ${
                                    m.done ? 'text-emerald-600' : 'text-[var(--text-muted)]'
                                  }`}
                                />
                                <span className={`truncate ${m.done ? 'line-through opacity-60' : ''}`}>
                                  {m.text}
                                </span>
                              </button>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsKey(msKey);
                                    setEditMsText(m.text);
                                  }}
                                  aria-label={`Edit milestone ${m.text}`}
                                  className="p-1 text-[var(--text-muted)] hover:text-[var(--primary)]"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSetDreams(
                                      workspace.dreams.map((d) =>
                                        d.id === dream.id
                                          ? {
                                              ...d,
                                              milestones: d.milestones.filter((item) => item.id !== m.id),
                                            }
                                          : d
                                      )
                                    )
                                  }
                                  aria-label={`Hapus milestone ${m.text}`}
                                  className="p-1 text-[var(--text-muted)] hover:text-rose-600"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {!dream.isAnswered && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newMilestoneText[dream.id] || ''}
                        onChange={(e) =>
                          setNewMilestoneText((p) => ({...p, [dream.id]: e.target.value}))
                        }
                        placeholder="Tambah sub-target..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = (newMilestoneText[dream.id] || '').trim();
                          if (!txt) return;
                          onSetDreams(
                            workspace.dreams.map((d) =>
                              d.id === dream.id
                                ? {
                                    ...d,
                                    milestones: [
                                      ...d.milestones,
                                      {id: `ms_${Date.now()}`, text: txt, done: false},
                                    ],
                                  }
                                : d
                            )
                          );
                          setNewMilestoneText((p) => ({...p, [dream.id]: ''}));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-medium"
                      >
                        +
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (!dream.isAnswered) {
                        void confetti({particleCount: 80, spread: 80, origin: {y: 0.65}});
                      }
                      onSetDreams(
                        workspace.dreams.map((d) =>
                          d.id === dream.id ? {...d, isAnswered: !d.isAnswered} : d
                        )
                      );
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {dream.isAnswered
                      ? 'Kembalikan ke Impian Aktif'
                      : 'Pindahkan ke Galeri Impian & Doa Terkabul'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
