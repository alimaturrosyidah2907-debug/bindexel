import React, {useState} from 'react';
import {
  Bell,
  Bug,
  Download,
  FileJson,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {THEME_PRESETS} from '../data/palettes';
import {FAITH_CONFIGS} from '../data/spiritualData';
import type {GenderOption, ReligionMode, ThemePresetId, WorkspaceState} from '../types/pixelbind';
import type {StudyHubData} from '../types/study';
import {computeAnalyticsSummary} from '../utils/analytics';
import {createPersonalBackupJson, parsePersonalBackupJson} from '../services/studyService';
import {BrandLogo} from './BrandLogo';
import {PWAInstallButton} from './PWAComponents';

interface SettingsAndExtrasProps {
  workspace: WorkspaceState;
  studyHub?: StudyHubData;
  authEmail?: string | null;
  isCloudSignedIn?: boolean;
  reducedMotion?: boolean;
  onToggleReducedMotion?: (enabled: boolean) => void;
  onGoogleSignIn?: () => void;
  onGoogleSignOut?: () => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onMarkInboxRead: (id: string) => void;
  onDeleteInboxMsg: (id: string) => void;
  onClearInbox: () => void;
  onResetWorkspace: () => void;
  onRestoreBackup?: (workspace: WorkspaceState, studyHub: StudyHubData) => void;
  onDeleteAccountForever?: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const SettingsAndExtras: React.FC<SettingsAndExtrasProps> = ({
  workspace,
  studyHub,
  authEmail,
  isCloudSignedIn = false,
  reducedMotion = false,
  onToggleReducedMotion,
  onGoogleSignIn,
  onGoogleSignOut,
  onUpdateProfile,
  onMarkInboxRead,
  onDeleteInboxMsg,
  onClearInbox,
  onResetWorkspace,
  onRestoreBackup,
  onDeleteAccountForever,
  onNotify,
}) => {
  const {profile} = workspace;
  const [censorSavingsInWrapped, setCensorSavingsInWrapped] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deleteTextConfirm, setDeleteTextConfirm] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [bugNote, setBugNote] = useState('');
  const [backupError, setBackupError] = useState('');

  // Profil & Biodata states with confirmation before updating faith/biodata
  const [bioName, setBioName] = useState(profile.nickname || '');
  const [bioBirthDate, setBioBirthDate] = useState(profile.birthDate || '');
  const [bioGender, setBioGender] = useState<GenderOption>(profile.gender || 'unspecified');
  const [bioFaith, setBioFaith] = useState<ReligionMode>(profile.religionMode || 'islam');
  const [confirmBioSave, setConfirmBioSave] = useState(false);

  const handleDownloadBackup = () => {
    if (!studyHub) {
      onNotify('Data belajar belum siap dicadangkan.');
      return;
    }
    const json = createPersonalBackupJson(workspace, studyHub);
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    a.download = `bindexel-backup-${dateStamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Backup JSON pribadi berhasil diunduh!');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    try {
      const text = await file.text();
      const parsed = parsePersonalBackupJson(text);
      if (!parsed.ok) {
        setBackupError(parsed.error);
        return;
      }
      onRestoreBackup?.(parsed.backup.workspace, parsed.backup.studyHub);
      onNotify('Backup pribadi berhasil dipulihkan!');
    } catch {
      setBackupError('Gagal membaca file cadangan.');
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateMonthlyWrapped = () => {
    const summary = computeAnalyticsSummary(
      Object.values(workspace.logs),
      workspace.habits,
      workspace.savingsGoals,
      workspace.journalPages,
      30
    );

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Blue-tone aesthetic gradient backdrop
    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#EFF6FF');
    grad.addColorStop(0.5, '#DBEAFE');
    grad.addColorStop(1, '#F0F9FF');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 68px "Playfair Display", Georgia, serif';
    ctx.fillText('Monthly Wrapped', 96, 220);

    ctx.fillStyle = '#2563EB';
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${profile.nickname} · ${profile.mbtiType}`, 96, 285);

    const cards = [
      {label: 'Soul Flame Streak', val: `${profile.streakCount} Hari`},
      {label: 'Rata-rata Mood', val: `${summary.avgMood || '-'} / 5.0`},
      {label: 'Rata-rata Tidur', val: `${summary.avgSleep || '-'} Jam`},
      {label: 'Konsistensi Habit', val: `${summary.habitRate}%`},
      {
        label: 'Tabungan Terkumpul',
        val: censorSavingsInWrapped
          ? 'Rp •••••••• (Disensor)'
          : `Rp ${summary.totalSavedRp.toLocaleString('id-ID')}`,
      },
    ];

    let y = 410;
    cards.forEach((c) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(96, y, 888, 195, 28);
      ctx.fill();

      ctx.fillStyle = '#64748B';
      ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.label, 140, y + 72);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 52px "JetBrains Mono", monospace';
      ctx.fillText(c.val, 140, y + 145);

      y += 230;
    });

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Bindexel — Your Aesthetic Space for Soul, Habits, & Pixels', 96, 1780);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `bindexel-monthly-wrapped-${new Date().toISOString().slice(0, 7)}.png`;
    a.click();
    onNotify('Poster Monthly Wrapped (1080x1920) siap dibagikan ke Story!');
  };

  return (
    <div className="space-y-6">
      {/* Akun Google & Logout */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-semibold">Akun Google &amp; Sesi Cloud</h1>
            {isCloudSignedIn ? (
              <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                Masuk sebagai <strong className="text-[var(--text-main)]">{authEmail || profile.email}</strong> ({profile.nickname}) · Sinkronisasi Cloud aktif
              </p>
            ) : (
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Saat ini menggunakan Mode Tamu Lokal. Masuk dengan akun Google untuk sinkronisasi lintas perangkat.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCloudSignedIn ? (
            onGoogleSignOut && (
              <button
                type="button"
                onClick={onGoogleSignOut}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar (Logout)</span>
              </button>
            )
          ) : (
            onGoogleSignIn && (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk Google</span>
              </button>
            )
          )}
        </div>
      </section>

      {/* Profil & Biodata (Agama, Gender, Tanggal Lahir) */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold">Profil &amp; Biodata Pribadi</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Pengaturan agama dan jenis kelamin menentukan konten halaman Spiritual dan kutipan harian.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-muted)]">Nama Panggilan</span>
            <input
              type="text"
              value={bioName}
              onChange={(e) => setBioName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-muted)]">Tanggal Lahir</span>
            <input
              type="date"
              value={bioBirthDate}
              onChange={(e) => setBioBirthDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono-num"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-muted)]">Jenis Kelamin</span>
            <select
              value={bioGender}
              onChange={(e) => setBioGender(e.target.value as GenderOption)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <option value="female">Perempuan</option>
              <option value="male">Laki-laki</option>
              <option value="unspecified">Memilih Tidak Menyebutkan</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-muted)]">Agama / Mode Spiritual</span>
            <select
              value={bioFaith}
              onChange={(e) => setBioFaith(e.target.value as ReligionMode)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              {(Object.keys(FAITH_CONFIGS) as ReligionMode[]).map((rid) => (
                <option key={rid} value={rid}>{FAITH_CONFIGS[rid].label}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setConfirmBioSave(true)}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90"
          >
            Simpan Biodata
          </button>
        </div>
      </section>

      {confirmBioSave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold">Konfirmasi Perubahan Biodata</h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Apakah kamu yakin ingin menyimpan perubahan biodata{bioFaith !== profile.religionMode ? ` dan mengganti mode Spiritual menjadi ${FAITH_CONFIGS[bioFaith].label}` : ''}? Halaman Spiritual akan langsung menyesuaikan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBioSave(false)}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile({
                    nickname: bioName.trim() || profile.nickname,
                    birthDate: bioBirthDate,
                    gender: bioGender,
                    religionMode: bioFaith,
                    profileCompleted: true,
                  });
                  setConfirmBioSave(false);
                  onNotify('Biodata & pengaturan Spiritual diperbarui.');
                }}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
              >
                Ya, Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Inbox & Notifications */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold">Kotak Masuk &amp; Struk Digital</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-num text-[var(--text-muted)]">
              {workspace.inbox.filter((m) => !m.read).length} belum dibaca
            </span>
            {workspace.inbox.length > 0 && (
              <button
                type="button"
                onClick={onClearInbox}
                className="text-xs font-medium text-rose-600 hover:underline"
              >
                Hapus Semua
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {workspace.inbox.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Belum ada notifikasi di kotak masuk.</p>
          ) : (
            workspace.inbox.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl border transition-colors flex items-start justify-between gap-3 ${
                  msg.read
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] opacity-80'
                    : 'border-[var(--primary)] bg-[var(--primary-soft)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onMarkInboxRead(msg.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-xs font-semibold">{msg.title}</span>
                    <span className="text-[11px] font-mono-num text-[var(--text-muted)] shrink-0">
                      {new Date(msg.createdAtMs).toLocaleDateString('id-ID')}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">{msg.body}</p>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteInboxMsg(msg.id)}
                  aria-label={`Hapus pesan ${msg.title}`}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Monthly Wrapped Generator & Workspace Reset */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold">Generator &ldquo;Monthly Wrapped&rdquo; Story</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Buat poster rangkuman pencapaian 30 hari terakhir ukuran 1080×1920px siap unggah ke IG/TikTok Story dengan watermark Bindexel.
          </p>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={censorSavingsInWrapped}
              onChange={(e) => setCensorSavingsInWrapped(e.target.checked)}
              className="accent-[var(--primary)]"
            />
            <span>Sensor nominal tabungan pada poster</span>
          </label>
          <button
            type="button"
            onClick={handleGenerateMonthlyWrapped}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" /> Unduh Poster Monthly Wrapped
          </button>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <h2 className="text-base font-semibold">Atur Ulang Ruang Kerja</h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Kosongkan seluruh catatan, tracker, jadwal kalender, dan transaksi keuangan apabila Anda ingin memulai lembaran baru dari nol pada akun Google ini.
            </p>
          </div>
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-muted)]">
              Ingin memulai ulang ruang kerja kosong?
            </span>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetWorkspace();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                >
                  Ya, Kosongkan Data
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Kosongkan Workspace
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Full Appearance & All-Color Theme Customizer (Bottom of Settings) */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Tampilan &amp; Tema Aplikasi (All-Color Theme Picker)</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Mengubah seluruh aksen antarmuka secara instan menggunakan CSS Variables
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateProfile({darkMode: !profile.darkMode})}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold"
          >
            {profile.darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            {profile.darkMode ? 'Light Mode (Terang)' : 'Dark Mode (Gelap)'}
          </button>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
          {THEME_PRESETS.map((preset) => {
            const active = profile.themePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onUpdateProfile({themePreset: preset.id, customHex: preset.primary})}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  active ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/25' : 'border-[var(--border-subtle)]'
                }`}
              >
                <div
                  style={{backgroundColor: preset.primary}}
                  className="w-full h-6 rounded-lg mb-1.5"
                />
                <p className="text-[11px] font-medium truncate">{preset.label}</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <span className="text-[var(--text-muted)]">Custom Hex Color:</span>
            <input
              type="color"
              value={profile.customHex || '#2563EB'}
              onChange={(e) => onUpdateProfile({themePreset: 'custom' as ThemePresetId, customHex: e.target.value})}
              className="w-9 h-9 rounded-lg cursor-pointer border border-[var(--border-subtle)]"
            />
            <span className="font-mono-num">{profile.customHex}</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium">
            <span className="text-[var(--text-muted)]">Ikon Binder:</span>
            <select
              value={profile.customAppIcon}
              onChange={(e) =>
                onUpdateProfile({
                  customAppIcon: e.target.value as WorkspaceState['profile']['customAppIcon'],
                })
              }
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="classic_blue">Classic Blue Binder (SVG)</option>
              <option value="ocean_3d">Ocean Blue 3D Binder</option>
              <option value="midnight_navy">Midnight Navy Binder</option>
            </select>
          </label>
        </div>
      </section>

      {/* Personal JSON Backup & Restore + PWA + Reduced Motion */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold">Backup &amp; Restore JSON Pribadi</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Unduh salinan lengkap seluruh catatan, tracker, keuangan, dan ruang belajarmu dalam format JSON. Simpan di perangkatmu sebagai cadangan aman.
          </p>
          {backupError && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/30 rounded-xl px-3 py-2">{backupError}</p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-4 h-4" /> Unduh Backup JSON
            </button>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold cursor-pointer">
              <Upload className="w-4 h-4" /> Pulihkan JSON
              <input type="file" accept="application/json,.json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <h2 className="text-base font-semibold">Kenyamanan &amp; Aplikasi</h2>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs cursor-pointer">
            <div>
              <p className="font-semibold">Mode Ringan (Kurangi Animasi)</p>
              <p className="text-[11px] text-[var(--text-muted)]">Matikan efek latar 3D &amp; transisi agar hemat baterai di HP spek rendah.</p>
            </div>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => onToggleReducedMotion?.(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)] shrink-0"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setBugModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-semibold cursor-pointer"
            >
              <Bug className="w-3.5 h-3.5" /> Lapor Bug Ringan
            </button>
          </div>
        </div>
      </section>

      {/* Privacy, Subscription Rules & Self-Service Account Deletion */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h2 className="text-base font-semibold">Privasi, Aturan Langganan &amp; Hapus Akun Mandiri</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[var(--text-muted)] leading-relaxed">
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-1.5">
            <p className="font-semibold text-[var(--text-main)]">Privasi &amp; Pemrosesan Teks</p>
            <p>
              Data pribadi ruang belajar, catatan, keuangan, dan jurnal terkunci khusus untuk akun Google milikmu sendiri.
            </p>
            <p>
              Saat kamu memakai Generator Kuis dari teks PDF, hanya potongan teks yang kamu tempel yang dikirim sementara ke layanan pihak ketiga untuk pembuatan soal dan tidak disimpan di server.
            </p>
          </div>
          <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-1.5">
            <p className="font-semibold text-[var(--text-main)]">Aturan Langganan &amp; Gangguan</p>
            <p>
              Pengguna baru memperoleh masa coba penuh 7 hari. Setelah berakhir, fitur inti tetap dapat dipakai gratis dengan batas aman kuota.
            </p>
            <p>
              Apabila terjadi kegagalan sistem pada fitur berbayar atau kesalahan transaksi, pengguna berhak mengajukan peninjauan ulang maupun pengembalian dana melalui kotak masuk layanan.
            </p>
          </div>
        </div>

        {/* Permanent Self-Delete Account */}
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-semibold text-rose-700 dark:text-rose-300">Hapus Akun &amp; Seluruh Data Secara Permanen</p>
            <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80">
              Tindakan ini menghapus permanen seluruh data di cloud dan perangkat ini tanpa bisa dipulihkan. Unduh backup JSON terlebih dahulu.
            </p>
          </div>
          {!confirmDeleteAccount ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(true)}
              className="shrink-0 px-3.5 py-2 rounded-xl border border-rose-400 text-rose-600 dark:text-rose-300 text-xs font-semibold cursor-pointer"
            >
              Hapus Akun Permanen
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                type="text"
                value={deleteTextConfirm}
                onChange={(e) => setDeleteTextConfirm(e.target.value)}
                placeholder='Ketik "HAPUS"'
                className="w-28 px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white dark:bg-slate-900 text-xs"
              />
              <button
                type="button"
                disabled={deletingAccount || deleteTextConfirm.trim().toUpperCase() !== 'HAPUS'}
                onClick={async () => {
                  if (!onDeleteAccountForever) return;
                  setDeletingAccount(true);
                  try {
                    await onDeleteAccountForever();
                  } finally {
                    setDeletingAccount(false);
                    setConfirmDeleteAccount(false);
                    setDeleteTextConfirm('');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                {deletingAccount ? 'Menghapus...' : 'Konfirmasi Hapus'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteAccount(false);
                  setDeleteTextConfirm('');
                }}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Bug report modal (sends page + browser only, zero private notes) */}
      {bugModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Lapor Kendala Ringan</h3>
              <button type="button" onClick={() => setBugModalOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Laporan hanya menyertakan halaman aktif dan info peramban — tanpa menyertakan catatan pribadi atau isi ruang belajarmu.
            </p>
            <textarea
              rows={3}
              value={bugNote}
              onChange={(e) => setBugNote(e.target.value)}
              placeholder="Ceritakan singkat kendala tampilan/tombol..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setBugModalOpen(false)} className="px-3 py-1.5 text-xs text-[var(--text-muted)] cursor-pointer">Batal</button>
              <button
                type="button"
                onClick={() => {
                  const info = `Halaman: ${window.location.pathname} | Peramban: ${navigator.userAgent} | Catatan: ${bugNote.trim() || '-'}`;
                  if (navigator.clipboard) {
                    void navigator.clipboard.writeText(info).catch(() => {});
                  }
                  setBugNote('');
                  setBugModalOpen(false);
                  onNotify('Ringkasan kendala (tanpa data pribadi) disalin ke clipboard.');
                }}
                className="px-4 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold cursor-pointer"
              >
                Salin Ringkasan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* About Bindexel */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandLogo size={52} variant={profile.customAppIcon} />
            <div>
              <h2 className="font-editorial text-xl font-bold">Bindexel (v1.0.0)</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Your Aesthetic Space for Soul, Habits, &amp; Pixels
              </p>
              <p className="text-xs font-semibold text-[var(--primary)] mt-1">
                RosseStudio Developer
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-start gap-3 p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Seluruh catatan jurnal, kalender, alarm, ruang belajar, keuangan, dan target tabungan Anda tersimpan aman dan terisolasi per akun Google Cloud masing-masing pengguna (offline-ready dengan sinkronisasi otomatis). Ruang &ldquo;Curhat Rahasia&rdquo; dilindungi enkripsi AES-GCM sisi klien.
          </span>
        </div>
      </section>
    </div>
  );
};
