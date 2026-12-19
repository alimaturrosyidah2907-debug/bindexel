import React, {useState} from 'react';
import {Sparkles} from 'lucide-react';
import {FAITH_CONFIGS} from '../data/spiritualData';
import type {GenderOption, ReligionMode, UserProfile} from '../types/pixelbind';

interface OnboardingBiodataModalProps {
  profile: UserProfile;
  onComplete: (patch: Partial<UserProfile>) => void;
}

export const OnboardingBiodataModal: React.FC<OnboardingBiodataModalProps> = ({
  profile,
  onComplete,
}) => {
  const [nickname, setNickname] = useState(profile.nickname || '');
  const [birthDate, setBirthDate] = useState(profile.birthDate || '');
  const [gender, setGender] = useState<GenderOption>(profile.gender || 'unspecified');
  const [religionMode, setReligionMode] = useState<ReligionMode>(profile.religionMode || 'islam');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) {
      setError('Mohon isi nama panggilanmu.');
      return;
    }
    setError('');
    onComplete({
      nickname: nickname.trim(),
      birthDate: birthDate.trim(),
      gender,
      religionMode,
      profileCompleted: true,
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5 shadow-2xl my-8"
      >
        <div className="space-y-1.5 text-center">
          <div className="w-11 h-11 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <h2 className="font-editorial text-xl font-bold">Lengkapi Biodata Singkat</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Digunakan untuk menyesuaikan pengalaman Spiritual, kutipan harian, dan fitur pribadi yang relevan untukmu.
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold">Nama Panggilan</span>
            <input
              type="text"
              required
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Contoh: Aisyah / Budi"
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold">Tanggal Lahir</span>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold">Jenis Kelamin</span>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as GenderOption)}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            >
              <option value="female">Perempuan</option>
              <option value="male">Laki-laki</option>
              <option value="unspecified">Memilih Tidak Menyebutkan</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold">Agama / Mode Spiritual</span>
            <select
              value={religionMode}
              onChange={(e) => setReligionMode(e.target.value as ReligionMode)}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            >
              {(Object.keys(FAITH_CONFIGS) as ReligionMode[]).map((rid) => (
                <option key={rid} value={rid}>
                  {FAITH_CONFIGS[rid].label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="text-xs text-rose-600">{error}</p>}

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold hover:opacity-95"
        >
          Simpan &amp; Mulai Bindexel
        </button>

        <p className="text-[11px] text-center text-[var(--text-muted)]">
          Kamu bisa mengubah biodata ini kapan saja di menu Pengaturan → Profil &amp; Biodata.
        </p>
      </form>
    </div>
  );
};
