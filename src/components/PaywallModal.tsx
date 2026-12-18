import React, {useState} from 'react';
import {Check, Lock, LogOut} from 'lucide-react';
import type {SystemConfig, UserProfile} from '../types/pixelbind';
import {submitPaymentClaim} from '../services/workspaceService';

interface PaywallModalProps {
  profile: UserProfile;
  systemConfig: SystemConfig;
  isCloudSignedIn: boolean;
  onSignOut?: () => void;
  onNotify: (msg: string) => void;
}

export const PaywallModal: React.FC<PaywallModalProps> = ({
  profile,
  systemConfig,
  isCloudSignedIn,
  onSignOut,
  onNotify,
}) => {
  const [senderName, setSenderName] = useState('');
  const [transferTime, setTransferTime] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName.trim()) return;
    setSubmitting(true);
    try {
      if (isCloudSignedIn) {
        await submitPaymentClaim({
          uid: profile.uid,
          userEmail: profile.email,
          claimType: 'premium',
          packageId: 'premium_lifetime',
          amountRp: systemConfig.premiumPriceRp || 49000,
          senderName: senderName.trim(),
          transferTime: transferTime || new Date().toLocaleTimeString('id-ID'),
          proofNote,
        });
      }
      onNotify('Klaim aktivasi Premium terkirim! Status akun Anda akan segera diperbarui setelah verifikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5 my-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-editorial text-xl font-bold">Masa Uji Coba 7 Hari Telah Berakhir</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Aktifkan Akses Premium untuk membuka seluruh tracker, analitik, dan kanvas scrapbook tanpa batas.
            </p>
          </div>
        </div>

        <ul className="space-y-2 text-xs">
          {[
            'Akses penuh 12 Visual Bullet Journal Trackers & Dashboard Korelasi',
            'Kanvas Konva.js tak terbatas + Enkripsi AES-GCM Curhat Rahasia',
            'Sinkronisasi Cloud Firestore aman lintas perangkat',
            'Monthly Wrapped Poster Generator & Full JSON Backup',
          ].map((feat) => (
            <li key={feat} className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>

        <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center space-y-2">
          <p className="text-xs font-semibold">
            Paket Premium: Rp {(systemConfig.premiumPriceRp || 49000).toLocaleString('id-ID')}
          </p>
          {systemConfig.qrisImageUrl && (
            <img
              src={systemConfig.qrisImageUrl}
              alt="QRIS Pembayaran Premium"
              referrerPolicy="no-referrer"
              className="w-44 h-44 mx-auto object-contain rounded-lg"
            />
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            required
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="Nama Pengirim di Rekening / E-Wallet"
            className="w-full px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={transferTime}
              onChange={(e) => setTransferTime(e.target.value)}
              placeholder="Jam Transfer"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
            <input
              type="text"
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="Metode / Bank"
              className="px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold"
          >
            {submitting ? 'Mengirim...' : 'Kirim Konfirmasi Pembayaran'}
          </button>
        </form>

        {onSignOut && (
          <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-muted)] truncate">{profile.email}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
