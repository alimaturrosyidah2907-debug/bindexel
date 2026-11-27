import React, {useState} from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  Coins,
  Crown,
  Flame,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type {LeagueTier, WorkspaceState} from '../types/pixelbind';
import {submitPaymentClaim} from '../services/workspaceService';
import {computeFlameStatus, toDateKey} from '../utils/analytics';

interface LeaguesAndShopProps {
  workspace: WorkspaceState;
  isCloudSignedIn: boolean;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onNotify: (msg: string) => void;
}

const LEAGUE_ORDER: Array<{id: LeagueTier; label: string; color: string}> = [
  {id: 'bronze', label: 'Liga Perunggu (Bronze)', color: '#B45309'},
  {id: 'silver', label: 'Liga Perak (Silver)', color: '#64748B'},
  {id: 'gold', label: 'Liga Emas (Gold)', color: '#D97706'},
  {id: 'emerald', label: 'Liga Zamrud (Emerald)', color: '#059669'},
  {id: 'sapphire', label: 'Liga Safir (Sapphire)', color: '#2563EB'},
  {id: 'pearl', label: 'Liga Mutiara (Pearl)', color: '#DB2777'},
  {id: 'obsidian', label: 'Liga Obsidian (Elit)', color: '#6D28D9'},
];

export const LeaguesAndShop: React.FC<LeaguesAndShopProps> = ({
  workspace,
  isCloudSignedIn,
  onUpdateProfile,
  onNotify,
}) => {
  const {profile, systemConfig} = workspace;
  const flame = computeFlameStatus(profile.streakCount, profile.lastActiveDate);

  const [partnerInput, setPartnerInput] = useState(profile.partnerCode || '');
  const [topupPkg, setTopupPkg] = useState<{
    id: string;
    label: string;
    coins: number;
    priceRp: number;
  } | null>(null);
  const [senderName, setSenderName] = useState('');
  const [transferTime, setTransferTime] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);

  const buyShopItem = (cost: number, label: string, patch: Partial<WorkspaceState['profile']>) => {
    if (profile.sparkCoins < cost) {
      onNotify(`Koin tidak cukup untuk ${label}.`);
      return;
    }
    onUpdateProfile({
      sparkCoins: profile.sparkCoins - cost,
      ...patch,
    });
    void confetti({particleCount: 45, spread: 60, origin: {y: 0.7}});
    onNotify(`Berhasil membeli ${label}!`);
  };

  const handleStartWager = () => {
    if (profile.wagerActive) return;
    if (profile.sparkCoins < 50) {
      onNotify('Minimal 50 Spark Coins untuk Streak Wager.');
      return;
    }
    onUpdateProfile({
      sparkCoins: profile.sparkCoins - 50,
      wagerActive: {
        startDate: toDateKey(),
        targetDays: 7,
        stakeCoins: 50,
        daysCompleted: 1,
      },
    });
    onNotify('Streak Wager 7 Hari dimulai! Pertahankan api 7 hari untuk hadiah 100 Coins.');
  };

  const handleReviveFlame = () => {
    if (profile.phoenixFeathers <= 0) {
      onNotify('Kamu belum memiliki Phoenix Feather. Beli di Bindexel Shop seharga 200 Coins.');
      return;
    }
    onUpdateProfile({
      phoenixFeathers: profile.phoenixFeathers - 1,
      streakCount: Math.max(1, profile.longestStreak),
      lastActiveDate: toDateKey(),
    });
    void confetti({particleCount: 70, spread: 75});
    onNotify('Phoenix Feather digunakan! Api Streak hidup kembali!');
  };

  const handleSubmitTopupClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topupPkg || !senderName.trim()) return;
    setSubmittingClaim(true);
    try {
      if (isCloudSignedIn) {
        await submitPaymentClaim({
          uid: profile.uid,
          userEmail: profile.email,
          claimType: 'topup',
          packageId: topupPkg.id,
          amountRp: topupPkg.priceRp,
          coinsAmount: topupPkg.coins,
          senderName: senderName.trim(),
          transferTime: transferTime || new Date().toLocaleTimeString('id-ID'),
          proofNote,
        });
      }
      const waText = encodeURIComponent(
        `Halo Admin Bindexel, saya konfirmasi Top-Up Spark Coins.\nPaket: ${topupPkg.label} (Rp ${topupPkg.priceRp.toLocaleString('id-ID')})\nPengirim: ${senderName}\nEmail: ${profile.email}\nUID: ${profile.uid}`
      );
      window.open(`https://wa.me/${systemConfig.whatsappAdmin}?text=${waText}`, '_blank', 'noopener');
      onNotify('Klaim Top-Up tercatat! Menunggu persetujuan Owner di Admin Portal.');
      setTopupPkg(null);
      setSenderName('');
      setProofNote('');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const baseEntries =
    workspace.leagueEntries.length > 0
      ? workspace.leagueEntries
      : [
          {
            uid: profile.uid,
            nickname: profile.nickname,
            mbtiType: profile.mbtiType,
            streakCount: profile.streakCount,
            weeklyXP: profile.weeklyXP,
            isSelf: true,
          },
        ];

  const sortedLeaderboard = [...baseEntries]
    .map((e) =>
      e.isSelf || e.uid === profile.uid
        ? {
            ...e,
            nickname: profile.nickname,
            mbtiType: profile.mbtiType,
            streakCount: profile.streakCount,
            weeklyXP: profile.weeklyXP,
            isSelf: true,
          }
        : e
    )
    .sort((a, b) => b.weeklyXP - a.weeklyXP || b.streakCount - a.streakCount);

  return (
    <div className="space-y-6">
      {/* Soul Flame Evolution & Wager / Twin Flame */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                style={{backgroundColor: `${flame.tierColor}20`, color: flame.tierColor}}
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
              >
                <Flame className="w-6 h-6" />
              </div>
              <div>
                <h1 className="font-editorial text-xl font-bold">{flame.tierName}</h1>
                <p className="text-xs text-[var(--text-muted)]">
                  {flame.label} · Streak saat ini:{' '}
                  <strong className="font-mono-num text-[var(--text-main)]">{profile.streakCount} hari</strong> (Rekor:{' '}
                  <span className="font-mono-num">{profile.longestStreak}</span>)
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1 text-sm font-bold font-mono-num text-amber-600">
                <Coins className="w-4 h-4" /> {profile.sparkCoins}
              </span>
              <p className="text-[11px] text-[var(--text-muted)] font-mono-num">
                Shield: {profile.streakShields} · Feather: {profile.phoenixFeathers}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
            {[
              {range: '1–2', name: 'Tiny Spark'},
              {range: '3–6', name: 'Cozy Campfire'},
              {range: '7–29', name: 'Blazing Torch'},
              {range: '30–99', name: 'Blue Plasma'},
              {range: '100–149', name: 'Cosmic Magenta'},
              {range: '150+', name: 'Phoenix Crown'},
            ].map((ev) => (
              <div
                key={ev.name}
                className="p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs"
              >
                <p className="font-mono-num text-[11px] text-[var(--text-muted)]">Hari {ev.range}</p>
                <p className="font-semibold">{ev.name}</p>
              </div>
            ))}
          </div>

          {flame.visualState === 'broken' && (
            <button
              type="button"
              onClick={handleReviveFlame}
              className="w-full py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
            >
              Gunakan Phoenix Feather untuk Menghidupkan Api
            </button>
          )}
        </div>

        {/* Streak Wager + Twin Flame */}
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                <span>Streak Wager (Double or Nothing)</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                Taruhkan 50 Spark Coins untuk komitmen journaling 7 hari tanpa bolong. Sukses = 100 Coins!
              </p>
            </div>
            {profile.wagerActive ? (
              <div className="p-3 rounded-xl bg-[var(--primary-soft)] text-xs font-medium text-[var(--primary)]">
                Wager Aktif: Hari {profile.wagerActive.daysCompleted} / {profile.wagerActive.targetDays}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartWager}
                className="w-full py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
              >
                Mulai Taruhan 50 Coins
              </button>
            )}
          </div>

          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Users className="w-4 h-4 text-[var(--primary)]" />
                <span>Twin Flame (Api Kembar)</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Kode kamu: <strong className="font-mono-num">{profile.twinFlameCode}</strong>
              </p>
              <input
                type="text"
                value={partnerInput}
                onChange={(e) => setPartnerInput(e.target.value)}
                placeholder="Kode teman (mis. BX-8810)"
                className="mt-2 w-full px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-mono-num"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile({partnerCode: partnerInput.trim()});
                  onNotify('Kode Twin Flame ditautkan!');
                }}
                className="flex-1 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
              >
                Tautkan
              </button>
              <button
                type="button"
                onClick={() => onNotify(`Percikan pengingat dikirim ke ${partnerInput || 'partner'}!`)}
                className="flex-1 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-medium"
              >
                Colek / Percikan
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bindexel Shop + Top-Up Spark Coins */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold">Bindexel Shop (Ekonomi Terkalibrasi)</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Mystery Sticker &amp; Washi Box</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Paket stiker &amp; motif washi tape baru</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  buyShopItem(30, 'Mystery Sticker Box', {
                    unlockedStickers: [...profile.unlockedStickers, `box_${Date.now()}`],
                  })
                }
                className="w-full py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold font-mono-num"
              >
                Tukar 30 Coins
              </button>
            </div>

            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Tema Kertas / Font Langka</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Koleksi kertas Vintage Kraft &amp; Aesthetic</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  buyShopItem(80, 'Tema Kertas Langka', {
                    unlockedPapers: [...profile.unlockedPapers, 'vintage_kraft'],
                  })
                }
                className="w-full py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold font-mono-num"
              >
                Tukar 80 Coins
              </button>
            </div>

            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-sky-600" /> Streak Shield (Maks 2)
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Lindungi api otomatis saat absen 1 hari</p>
              </div>
              <button
                type="button"
                disabled={profile.streakShields >= 2}
                onClick={() =>
                  buyShopItem(100, 'Streak Shield', {
                    streakShields: Math.min(2, profile.streakShields + 1),
                  })
                }
                className="w-full py-2 rounded-lg bg-[var(--primary)] disabled:opacity-50 text-white text-xs font-semibold font-mono-num"
              >
                {profile.streakShields >= 2 ? 'Penuh (2/2)' : 'Tukar 100 Coins'}
              </button>
            </div>

            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Phoenix Feather (Revive Api)</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Hidupkan api padam maksimal 24 jam</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  buyShopItem(200, 'Phoenix Feather', {
                    phoenixFeathers: profile.phoenixFeathers + 1,
                  })
                }
                className="w-full py-2 rounded-lg bg-[var(--primary)] text-white text-xs font-semibold font-mono-num"
              >
                Tukar 200 Coins
              </button>
            </div>
          </div>
        </div>

        {/* Top-Up Spark Coins */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold">Top-Up Spark Coins</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Pembayaran via QRIS + konfirmasi klaim otomatis ke Admin
            </p>
          </div>

          <div className="space-y-2.5">
            {!profile.firstTopupUsed && (
              <button
                type="button"
                onClick={() =>
                  setTopupPkg({
                    id: 'starter_deal',
                    label: 'Starter Spark Deal (1x Promo 50%)',
                    coins: 100,
                    priceRp: 5000,
                  })
                }
                className="w-full flex items-center justify-between p-3.5 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] text-left"
              >
                <div>
                  <p className="text-xs font-bold text-[var(--primary)]">Starter Spark Deal · 100 Coins</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Diskon 50% promo pengguna baru</p>
                </div>
                <span className="font-mono-num text-sm font-bold text-[var(--primary)]">Rp 5.000</span>
              </button>
            )}

            {[
              {id: 'mini_spark', label: 'Mini Spark · 50 Coins', coins: 50, priceRp: 5000},
              {id: 'cozy_pouch', label: 'Cozy Pouch · 120 Coins', coins: 120, priceRp: 10000},
              {id: 'blazing_chest', label: 'Blazing Chest · 320 Coins (Paling Laris)', coins: 320, priceRp: 25000},
              {id: 'obsidian_vault', label: 'Obsidian Vault · 700 Coins', coins: 700, priceRp: 50000},
            ].map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setTopupPkg(pkg)}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--primary)] text-left"
              >
                <span className="text-xs font-semibold">{pkg.label}</span>
                <span className="font-mono-num text-xs font-bold">
                  Rp {pkg.priceRp.toLocaleString('id-ID')}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Bindexel Leagues Leaderboard */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold">Bindexel Leagues — Kompetisi Mingguan</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Top 5 promosi naik liga · Peringkat 1 +50 Coins &amp; Mahkota · {!isCloudSignedIn ? 'Masuk akun Google untuk bergabung di klasemen mingguan.' : 'Hanya menampilkan Nickname, MBTI, Streak & XP'}
            </p>
          </div>
          <div className="text-xs font-semibold text-[var(--primary)]">
            Liga Saat Ini: {LEAGUE_ORDER.find((l) => l.id === profile.leagueTier)?.label || 'Bronze'}
          </div>
        </div>

        {/* 7 Tier Strip */}
        <div className="flex flex-wrap gap-1.5">
          {LEAGUE_ORDER.map((l) => (
            <span
              key={l.id}
              style={profile.leagueTier === l.id ? {backgroundColor: l.color, color: '#fff'} : undefined}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                profile.leagueTier === l.id
                  ? ''
                  : 'bg-slate-100 dark:bg-slate-800 text-[var(--text-muted)]'
              }`}
            >
              {l.label}
            </span>
          ))}
        </div>

        {profile.hideFromLeague ? (
          <div className="p-6 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-sm text-[var(--text-muted)]">
            Profilmu disembunyikan dari papan liga (Mode Fokus Tenang aktif di Pengaturan).
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <th className="py-2 pr-3">Peringkat</th>
                  <th className="py-2 pr-3">Nickname</th>
                  <th className="py-2 pr-3">MBTI</th>
                  <th className="py-2 pr-3 text-right">Api Streak</th>
                  <th className="py-2 text-right">Spark XP</th>
                </tr>
              </thead>
              <tbody>
                {sortedLeaderboard.map((entry, idx) => (
                  <tr
                    key={entry.uid}
                    className={`border-b border-[var(--border-subtle)] last:border-b-0 ${
                      entry.isSelf ? 'bg-[var(--primary-soft)] font-semibold' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-mono-num">
                      {idx === 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-600">
                          <Crown className="w-3.5 h-3.5" /> #1
                        </span>
                      ) : (
                        `#${idx + 1}`
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {entry.nickname} {entry.isSelf && '(Kamu)'}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-[var(--text-muted)]">{entry.mbtiType}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num">{entry.streakCount} hari</td>
                    <td className="py-2.5 text-right font-mono-num">{entry.weeklyXP} XP</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Monthly Hall of Fame */}
        <div className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            <span>
              <strong>Rekor Pribadi:</strong> {profile.nickname} ({profile.leagueTier} · {profile.streakCount}h streak · {profile.weeklyXP} XP)
            </span>
          </div>
          <span>Reset otomatis Minggu 23.59 WIB</span>
        </div>
      </section>

      {/* Top-Up QRIS Claim Modal */}
      {topupPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSubmitTopupClaim}
            className="w-full max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-4"
          >
            <h3 className="text-base font-semibold">{topupPkg.label}</h3>
            <p className="text-xs text-[var(--text-muted)] font-mono-num">
              Total Pembayaran: Rp {topupPkg.priceRp.toLocaleString('id-ID')}
            </p>
            {systemConfig.qrisImageUrl ? (
              <img
                src={systemConfig.qrisImageUrl}
                alt="QRIS Pembayaran Bindexel"
                referrerPolicy="no-referrer"
                className="w-48 h-48 mx-auto object-contain rounded-xl border border-[var(--border-subtle)]"
              />
            ) : (
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                Scan QRIS resmi Bindexel atau konfirmasi langsung ke WhatsApp Admin.
              </div>
            )}
            <input
              type="text"
              required
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Nama Pengirim di Rekening / E-Wallet"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
            <input
              type="text"
              value={transferTime}
              onChange={(e) => setTransferTime(e.target.value)}
              placeholder="Jam Transfer (mis. 14:25 WIB)"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
            <input
              type="text"
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="Catatan tambahan (opsional)"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTopupPkg(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingClaim}
                className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
              >
                {submittingClaim ? 'Mengirim...' : 'Kirim Klaim & Konfirmasi WA'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
