import React, {useState} from 'react';
import {
  Bell,
  Download,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {THEME_PRESETS} from '../data/palettes';
import type {ThemePresetId, WorkspaceState} from '../types/pixelbind';
import {computeAnalyticsSummary} from '../utils/analytics';
import {BrandLogo} from './BrandLogo';

interface SettingsAndExtrasProps {
  workspace: WorkspaceState;
  authEmail?: string | null;
  isCloudSignedIn?: boolean;
  onGoogleSignIn?: () => void;
  onGoogleSignOut?: () => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onMarkInboxRead: (id: string) => void;
  onDeleteInboxMsg: (id: string) => void;
  onClearInbox: () => void;
  onResetWorkspace: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsAndExtras: React.FC<SettingsAndExtrasProps> = ({
  workspace,
  authEmail,
  isCloudSignedIn = false,
  onGoogleSignIn,
  onGoogleSignOut,
  onUpdateProfile,
  onMarkInboxRead,
  onDeleteInboxMsg,
  onClearInbox,
  onResetWorkspace,
  onNotify,
}) => {
  const {profile} = workspace;
  const [censorSavingsInWrapped, setCensorSavingsInWrapped] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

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
            Seluruh catatan jurnal, kalender, alarm, tracker, dan target tabungan Anda tersimpan aman dan terisolasi per akun Google Cloud masing-masing pengguna (offline-ready dengan sinkronisasi otomatis). Ruang &ldquo;Curhat Rahasia&rdquo; dilindungi enkripsi AES-GCM sisi klien.
          </span>
        </div>
      </section>
    </div>
  );
};
