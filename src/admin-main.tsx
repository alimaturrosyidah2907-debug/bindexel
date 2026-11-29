import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Coins,
  Crown,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {BrandLogo} from './components/BrandLogo';
import {ErrorBoundary} from './components/ErrorBoundary';
import {
  auth,
  db,
  formatFirebaseAuthError,
  handleFirestoreError,
  OperationType,
  signInWithGooglePopup,
  signOutUser,
} from './firebase';
import './index.css';
import type {PaymentClaim, SystemConfig, UserProfile} from './types/pixelbind';
import {isSingleAdminEmail, OWNER_EMAIL} from './utils/analytics';
import {hashSaltedCredential, verifySaltedCredential} from './utils/crypto';

interface AdminTx {
  id: string;
  claimId: string;
  uid: string;
  userEmail: string;
  claimType: 'premium' | 'topup';
  amountRp: number;
  approvedBy: string;
  createdAtMs: number;
}

interface AdminSecurityDoc {
  passwordHash: string;
  passwordSalt: string;
  pinHash: string;
  pinSalt: string;
}

type AdminTab = 'overview' | 'claims' | 'users' | 'config';
type TwoFaStatus = 'loading' | 'needs_setup' | 'locked' | 'verified';

function OwnerPortalApp() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authErrMsg, setAuthErrMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Database-backed 2FA (Sandi + PIN) state
  const [twoFaStatus, setTwoFaStatus] = useState<TwoFaStatus>('loading');
  const [twoFaDoc, setTwoFaDoc] = useState<AdminSecurityDoc | null>(null);
  const [inputPassword, setInputPassword] = useState('');
  const [inputPin, setInputPin] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupPasswordConfirm, setSetupPasswordConfirm] = useState('');
  const [setupPin, setSetupPin] = useState('');
  const [setupPinConfirm, setSetupPinConfirm] = useState('');
  const [twoFaErr, setTwoFaErr] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);

  // Rotate 2FA credentials inside Config tab
  const [newSecPass, setNewSecPass] = useState('');
  const [newSecPin, setNewSecPin] = useState('');
  const [secUpdateMsg, setSecUpdateMsg] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [claims, setClaims] = useState<PaymentClaim[]>([]);
  const [txs, setTxs] = useState<AdminTx[]>([]);
  const [sysConfig, setSysConfig] = useState<SystemConfig>({
    qrisImageUrl: '',
    whatsappAdmin: '6281234567890',
    premiumPriceRp: 49000,
    globalAnnouncement: '',
    maintenanceMode: false,
  });

  const [userSearch, setUserSearch] = useState('');

  const isOwner = isSingleAdminEmail(authUser?.email);

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersSnap, claimsSnap, txSnap, cfgSnap] = await Promise.all([
        getDocs(collection(db, 'users')).catch((e) => handleFirestoreError(e, OperationType.LIST, 'users')),
        getDocs(collection(db, 'paymentClaims')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'paymentClaims')
        ),
        getDocs(collection(db, 'admin_transactions')).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'admin_transactions')
        ),
        getDoc(doc(db, 'system_config', 'app')).catch((e) =>
          handleFirestoreError(e, OperationType.GET, 'system_config/app')
        ),
      ]);

      const uList: UserProfile[] = [];
      usersSnap.forEach((d) => {
        const val = d.data();
        uList.push({
          uid: val.uid || d.id,
          email: val.email || '',
          role: val.role || 'user',
          isPremium: Boolean(val.isPremium),
          firstTopupUsed: Boolean(val.firstTopupUsed),
          createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
          nickname: val.nickname || 'BindexelUser',
          fullName: val.fullName || '',
          birthDate: val.birthDate || '',
          mbtiType: val.mbtiType || 'INFP',
          loveLanguage: Array.isArray(val.loveLanguage) ? val.loveLanguage : [],
          coreValues: Array.isArray(val.coreValues) ? val.coreValues : [],
          energyLevel: val.energyLevel ?? 80,
          energyNote: val.energyNote || '',
          religionMode: val.religionMode || 'islam',
          streakCount: val.streakCount ?? 0,
          longestStreak: val.longestStreak ?? 0,
          sparkCoins: val.sparkCoins ?? 0,
          weeklyXP: val.weeklyXP ?? 0,
          leagueTier: val.leagueTier || 'bronze',
          streakShields: val.streakShields ?? 0,
          phoenixFeathers: val.phoenixFeathers ?? 0,
          lastActiveDate: val.lastActiveDate || '',
          lastRewardDate: val.lastRewardDate || '',
          hideFromLeague: Boolean(val.hideFromLeague),
          twinFlameCode: val.twinFlameCode || '',
          partnerCode: val.partnerCode || '',
          themePreset: val.themePreset || 'ocean_blue',
          customHex: val.customHex || '#2563EB',
          darkMode: Boolean(val.darkMode),
          trackerPalette: val.trackerPalette || 'default',
          secretPinHash: val.secretPinHash || '',
          unlockedStickers: [],
          unlockedPapers: [],
          customAppIcon: 'classic_blue',
          blocked: Boolean(val.blocked),
        });
      });
      uList.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setUsers(uList);

      const cList: PaymentClaim[] = [];
      claimsSnap.forEach((d) => {
        const val = d.data();
        cList.push({
          id: d.id,
          uid: val.uid,
          userEmail: val.userEmail || '',
          claimType: val.claimType || 'premium',
          packageId: val.packageId || 'premium_lifetime',
          amountRp: val.amountRp || 0,
          coinsAmount: val.coinsAmount,
          senderName: val.senderName || '',
          transferTime: val.transferTime || '',
          proofNote: val.proofNote || '',
          status: val.status || 'pending',
          createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
        });
      });
      cList.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setClaims(cList);

      const tList: AdminTx[] = [];
      txSnap.forEach((d) => {
        const val = d.data();
        tList.push({
          id: d.id,
          claimId: val.claimId || '',
          uid: val.uid || '',
          userEmail: val.userEmail || '',
          claimType: val.claimType || 'premium',
          amountRp: val.amountRp || 0,
          approvedBy: val.approvedBy || '',
          createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
        });
      });
      tList.sort((a, b) => b.createdAtMs - a.createdAtMs);
      setTxs(tList);

      if (cfgSnap.exists()) {
        const c = cfgSnap.data();
        setSysConfig({
          qrisImageUrl: c.qrisImageUrl || '',
          whatsappAdmin: c.whatsappAdmin || '6281234567890',
          premiumPriceRp: typeof c.premiumPriceRp === 'number' ? c.premiumPriceRp : 49000,
          globalAnnouncement: c.globalAnnouncement || '',
          maintenanceMode: Boolean(c.maintenanceMode),
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const checkTwoFactorSecurity = useCallback(async () => {
    setTwoFaStatus('loading');
    setTwoFaErr('');
    try {
      const snap = await getDoc(doc(db, 'admin_security', 'auth'));
      if (!snap.exists()) {
        setTwoFaDoc(null);
        setTwoFaStatus('needs_setup');
      } else {
        const d = snap.data() as Partial<AdminSecurityDoc>;
        if (!d.passwordHash || !d.passwordSalt || !d.pinHash || !d.pinSalt) {
          setTwoFaDoc(null);
          setTwoFaStatus('needs_setup');
        } else {
          setTwoFaDoc({
            passwordHash: d.passwordHash,
            passwordSalt: d.passwordSalt,
            pinHash: d.pinHash,
            pinSalt: d.pinSalt,
          });
          setTwoFaStatus('locked');
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'admin_security/auth');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      setAuthErrMsg(null);
      if (user && isSingleAdminEmail(user.email)) {
        void checkTwoFactorSecurity();
      } else {
        setTwoFaDoc(null);
        setTwoFaStatus('loading');
      }
    });
    return () => unsub();
  }, [checkTwoFactorSecurity]);

  const handleSetupTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFaErr('');
    if (setupPassword.length < 8) {
      setTwoFaErr('Sandi admin minimal harus 8 karakter.');
      return;
    }
    if (setupPassword !== setupPasswordConfirm) {
      setTwoFaErr('Konfirmasi sandi tidak cocok.');
      return;
    }
    if (!/^\d{6}$/.test(setupPin)) {
      setTwoFaErr('PIN keamanan 2FA harus berupa tepat 6 angka.');
      return;
    }
    if (setupPin !== setupPinConfirm) {
      setTwoFaErr('Konfirmasi PIN tidak cocok.');
      return;
    }
    setLoading(true);
    try {
      const passRes = await hashSaltedCredential(setupPassword);
      const pinRes = await hashSaltedCredential(setupPin);
      const nextDoc: AdminSecurityDoc = {
        passwordHash: passRes.hash,
        passwordSalt: passRes.salt,
        pinHash: pinRes.hash,
        pinSalt: pinRes.salt,
      };
      await setDoc(doc(db, 'admin_security', 'auth'), {
        ...nextDoc,
        updatedAt: serverTimestamp(),
      });
      setTwoFaDoc(nextDoc);
      setTwoFaStatus('verified');
      setSetupPassword('');
      setSetupPasswordConfirm('');
      setSetupPin('');
      setSetupPinConfirm('');
      await loadAllAdminData();
    } catch (err) {
      setTwoFaErr('Gagal menyimpan kredensial 2FA ke database.');
      handleFirestoreError(err, OperationType.WRITE, 'admin_security/auth');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFaErr('');
    if (Date.now() < cooldownUntilMs) {
      const secs = Math.ceil((cooldownUntilMs - Date.now()) / 1000);
      setTwoFaErr(`Terlalu banyak percobaan gagal. Tunggu ${secs} detik lagi.`);
      return;
    }
    if (!twoFaDoc) return;
    if (!inputPassword || !/^\d{6}$/.test(inputPin)) {
      setTwoFaErr('Masukkan Sandi dan PIN 6-digit dengan benar.');
      return;
    }
    setLoading(true);
    try {
      const [okPass, okPin] = await Promise.all([
        verifySaltedCredential(inputPassword, twoFaDoc.passwordHash, twoFaDoc.passwordSalt),
        verifySaltedCredential(inputPin, twoFaDoc.pinHash, twoFaDoc.pinSalt),
      ]);
      if (!okPass || !okPin) {
        const nextFail = failedAttempts + 1;
        setFailedAttempts(nextFail);
        if (nextFail >= 5) {
          setCooldownUntilMs(Date.now() + 30000);
          setFailedAttempts(0);
          setTwoFaErr('Sandi atau PIN salah 5x. Akses dikunci selama 30 detik.');
        } else {
          setTwoFaErr(`Sandi atau PIN keamanan salah (${nextFail}/5).`);
        }
        return;
      }
      setFailedAttempts(0);
      setInputPassword('');
      setInputPin('');
      setTwoFaStatus('verified');
      await loadAllAdminData();
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTwoFactorCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecUpdateMsg(null);
    if (newSecPass.length < 8) {
      setSecUpdateMsg('Sandi baru minimal 8 karakter.');
      return;
    }
    if (!/^\d{6}$/.test(newSecPin)) {
      setSecUpdateMsg('PIN baru harus tepat 6 angka.');
      return;
    }
    setLoading(true);
    try {
      const passRes = await hashSaltedCredential(newSecPass);
      const pinRes = await hashSaltedCredential(newSecPin);
      const nextDoc: AdminSecurityDoc = {
        passwordHash: passRes.hash,
        passwordSalt: passRes.salt,
        pinHash: pinRes.hash,
        pinSalt: pinRes.salt,
      };
      await setDoc(doc(db, 'admin_security', 'auth'), {
        ...nextDoc,
        updatedAt: serverTimestamp(),
      });
      setTwoFaDoc(nextDoc);
      setNewSecPass('');
      setNewSecPin('');
      setSecUpdateMsg('Sandi & PIN 2FA di database berhasil diperbarui!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'admin_security/auth');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveClaim = async (claim: PaymentClaim) => {
    if (!authUser?.email) return;
    setLoading(true);
    try {
      const targetUser = users.find((u) => u.uid === claim.uid);
      const batch = writeBatch(db);

      batch.update(doc(db, 'paymentClaims', claim.id), {status: 'approved'});

      if (targetUser) {
        if (claim.claimType === 'premium') {
          batch.update(doc(db, 'users', claim.uid), {
            isPremium: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(doc(db, 'users', claim.uid), {
            sparkCoins: Math.min(1000000, targetUser.sparkCoins + (claim.coinsAmount || 0)),
            firstTopupUsed: true,
            updatedAt: serverTimestamp(),
          });
        }
      }

      batch.set(doc(db, 'admin_transactions', `tx_${claim.id}`), {
        claimId: claim.id,
        uid: claim.uid,
        userEmail: claim.userEmail,
        claimType: claim.claimType,
        amountRp: claim.amountRp,
        approvedBy: authUser.email,
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, `users/${claim.uid}/inbox`, `receipt_${claim.id}`), {
        uid: claim.uid,
        title:
          claim.claimType === 'premium'
            ? 'Aktivasi Bindexel Premium Berhasil'
            : `Top-Up +${claim.coinsAmount || 0} Spark Coins Diterima`,
        body: `Pembayaran Rp ${claim.amountRp.toLocaleString('id-ID')} (${claim.packageId}) telah diverifikasi oleh Admin Utama.`,
        type: 'receipt',
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setStatusMsg(`Klaim ${claim.userEmail} disetujui & dieksekusi.`);
      await loadAllAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `paymentClaims/${claim.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRejectClaim = async (claim: PaymentClaim) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'paymentClaims', claim.id), {status: 'rejected'});
      await setDoc(doc(db, `users/${claim.uid}/inbox`, `reject_${claim.id}`), {
        uid: claim.uid,
        title: 'Klaim Pembayaran Ditolak',
        body: `Klaim ${claim.packageId} belum dapat diverifikasi. Periksa kembali bukti transfer dan ajukan ulang pembayaran Anda.`,
        type: 'receipt',
        read: false,
        createdAt: serverTimestamp(),
      });
      setStatusMsg(`Klaim ${claim.userEmail} ditolak.`);
      await loadAllAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `paymentClaims/${claim.id}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTargetUser = async (
    u: UserProfile,
    patch: Partial<{isPremium: boolean; blocked: boolean; sparkCoins: number; streakShields: number}>
  ) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Profil ${u.nickname} diperbarui.`);
      await loadAllAdminData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSystemConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await setDoc(doc(db, 'system_config', 'app'), {
        qrisImageUrl: sysConfig.qrisImageUrl.trim(),
        whatsappAdmin: sysConfig.whatsappAdmin.trim() || '6281234567890',
        premiumPriceRp: Math.max(0, Number(sysConfig.premiumPriceRp) || 49000),
        globalAnnouncement: sysConfig.globalAnnouncement.trim(),
        maintenanceMode: Boolean(sysConfig.maintenanceMode),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg('Konfigurasi Remote Config berhasil disimpan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system_config/app');
    } finally {
      setLoading(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.nickname.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const totalRevenueRp = useMemo(() => txs.reduce((s, t) => s + t.amountRp, 0), [txs]);
  const pendingClaimsCount = useMemo(
    () => claims.filter((c) => c.status === 'pending').length,
    [claims]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500 bg-slate-50">
        Memeriksa sesi Admin Utama...
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div className="flex justify-center">
            <BrandLogo size={52} variant="classic_blue" />
          </div>
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
              <ShieldCheck className="w-4 h-4" />
              <span>Akses 1 Admin Eksklusif + 2FA</span>
            </div>
            <h1 className="font-editorial text-2xl font-bold text-slate-900">
              Bindexel Admin Control Portal
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Masuk terlebih dahulu dengan akun Google pemilik, lalu verifikasi Sandi &amp; PIN 2FA yang tersimpan aman di database.
            </p>
          </div>
          {authErrMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 text-left">
              {authErrMsg}
            </div>
          )}
          <button
            type="button"
            onClick={async () => {
              setAuthErrMsg(null);
              try {
                await signInWithGooglePopup();
              } catch (err) {
                setAuthErrMsg(formatFirebaseAuthError(err));
              }
            }}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            <LogIn className="w-4 h-4" /> Masuk dengan Akun Admin Google
          </button>
          <a
            href="./"
            className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 hover:text-blue-600 hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Aplikasi Bindexel
          </a>
        </div>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl bg-white border border-rose-200 p-6 sm:p-8 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-editorial text-xl font-bold text-slate-900">Akses Ditolak</h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Akun Google <strong>{authUser.email}</strong> tidak memiliki izin pengelola untuk membuka halaman kontrol ini.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" /> Keluar &amp; Ganti Akun Google
            </button>
            <a
              href="./"
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Aplikasi Bindexel
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (twoFaStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500 bg-slate-50">
        Memuat verifikasi keamanan 2FA dari database...
      </div>
    );
  }

  if (twoFaStatus === 'needs_setup') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 sm:p-6">
        <form
          onSubmit={handleSetupTwoFactor}
          className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-editorial text-xl font-bold text-slate-900">
                Aktivasi Awal 2FA Admin
              </h1>
              <p className="text-xs text-slate-500">
                Buat Sandi &amp; PIN 6-digit untuk disimpan aman (PBKDF2) di database Firestore.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Sandi Admin Baru (min. 8 karakter)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="Minimal 8 karakter"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Konfirmasi Sandi Admin
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={setupPasswordConfirm}
                onChange={(e) => setSetupPasswordConfirm(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                placeholder="Ulangi sandi"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  PIN 2FA (6 Angka)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={setupPin}
                  onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-num text-center"
                  placeholder="••••••"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Konfirmasi PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={setupPinConfirm}
                  onChange={(e) => setSetupPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-num text-center"
                  placeholder="••••••"
                />
              </div>
            </div>
          </div>

          {twoFaErr && <p className="text-xs text-rose-600 font-medium">{twoFaErr}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            Simpan 2FA ke Database &amp; Masuk
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full text-xs text-slate-500 hover:underline"
          >
            Keluar dari Akun Google
          </button>
        </form>
      </div>
    );
  }

  if (twoFaStatus === 'locked') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 sm:p-6">
        <form
          onSubmit={handleVerifyTwoFactor}
          className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-editorial text-xl font-bold text-slate-900">
                Verifikasi 2-Faktor (Sandi + PIN)
              </h1>
              <p className="text-xs text-slate-500">
                Sesi Google: {authUser.email}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Faktor 1 · Sandi Admin
              </label>
              <input
                type="password"
                required
                value={inputPassword}
                onChange={(e) => setInputPassword(e.target.value)}
                autoFocus
                placeholder="Masukkan sandi admin"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Faktor 2 · PIN Keamanan (6 Angka)
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={inputPin}
                onChange={(e) => setInputPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digit PIN"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-num text-center tracking-widest"
              />
            </div>
          </div>

          {twoFaErr && <p className="text-xs text-rose-600 font-medium">{twoFaErr}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            Verifikasi &amp; Buka Portal Admin
          </button>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="hover:text-rose-600 hover:underline"
            >
              Keluar Akun
            </button>
            <a href="./" className="hover:text-blue-600 hover:underline">
              Kembali ke Bindexel
            </a>
          </div>
        </form>
      </div>
    );
  }

  const navItems: Array<{id: AdminTab; label: string; shortLabel: string; icon: React.ComponentType<{className?: string}>}> = [
    {id: 'overview', label: 'Ringkasan', shortLabel: 'Ringkas', icon: Wallet},
    {id: 'claims', label: `Klaim (${pendingClaimsCount})`, shortLabel: `Klaim (${pendingClaimsCount})`, icon: CheckCircle2},
    {id: 'users', label: `Pengguna (${users.length})`, shortLabel: `User (${users.length})`, icon: Users},
    {id: 'config', label: 'Remote Config', shortLabel: 'Config', icon: Settings},
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo size={30} variant="classic_blue" />
          <div className="min-w-0">
            <span className="font-editorial font-bold text-base sm:text-lg block leading-tight truncate">
              Bindexel Admin
            </span>
            <span className="hidden sm:block text-[10px] font-medium text-blue-600 truncate">
              1 Admin Eksklusif · {OWNER_EMAIL}
            </span>
          </div>
        </div>

        {/* Desktop Inline Tabs */}
        <nav aria-label="Navigasi Admin Desktop" className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <a
            href="./"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-100 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bindexel App</span>
          </a>
          <button
            type="button"
            onClick={() => void loadAllAdminData()}
            aria-label="Muat ulang data admin"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            aria-label="Keluar Admin"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-100"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Compact 4-Column Tab Bar */}
      <nav
        aria-label="Navigasi Admin Seluler"
        className="lg:hidden grid grid-cols-4 gap-1 bg-white border-b border-slate-200 px-2 py-1.5"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] flex flex-col sm:flex-row items-center justify-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                tab === item.id
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {statusMsg && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900">
            {statusMsg}
          </div>
        )}

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
                <p className="text-xs text-slate-500">Total Pengguna</p>
                <p className="text-2xl font-bold font-mono-num mt-1">{users.length}</p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
                <p className="text-xs text-slate-500">Pengguna Premium</p>
                <p className="text-2xl font-bold font-mono-num text-blue-600 mt-1">
                  {users.filter((u) => u.isPremium).length}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
                <p className="text-xs text-slate-500">Klaim Pending</p>
                <p className="text-2xl font-bold font-mono-num text-amber-600 mt-1">
                  {pendingClaimsCount}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5">
                <p className="text-xs text-slate-500">Total Pendapatan</p>
                <p className="text-lg sm:text-2xl font-bold font-mono-num text-emerald-600 mt-1">
                  Rp {totalRevenueRp.toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
              <h2 className="text-base font-semibold mb-4">Riwayat Transaksi Terverifikasi</h2>
              {txs.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada transaksi terverifikasi.</p>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="md:hidden space-y-2.5">
                    {txs.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1 text-xs">
                        <div className="flex justify-between gap-2 font-semibold">
                          <span className="truncate">{t.userEmail}</span>
                          <span className="uppercase text-blue-600 shrink-0">{t.claimType}</span>
                        </div>
                        <div className="flex justify-between text-slate-500 font-mono-num">
                          <span>Rp {t.amountRp.toLocaleString('id-ID')}</span>
                          <span>{new Date(t.createdAtMs).toLocaleDateString('id-ID')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-500 border-b border-slate-200">
                          <th className="py-2 pr-3">Email</th>
                          <th className="py-2 pr-3">Tipe</th>
                          <th className="py-2 pr-3">Nominal</th>
                          <th className="py-2">Tanggal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {txs.map((t) => (
                          <tr key={t.id} className="border-b border-slate-100">
                            <td className="py-2 pr-3 font-medium">{t.userEmail}</td>
                            <td className="py-2 pr-3 uppercase">{t.claimType}</td>
                            <td className="py-2 pr-3 font-mono-num">
                              Rp {t.amountRp.toLocaleString('id-ID')}
                            </td>
                            <td className="py-2 font-mono-num text-slate-500">
                              {new Date(t.createdAtMs).toLocaleString('id-ID')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'claims' && (
          <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-semibold">Antrean Klaim Pembayaran (QRIS / WhatsApp)</h2>
            {claims.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada pengajuan klaim pembayaran.</p>
            ) : (
              <div className="space-y-3">
                {claims.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 text-xs min-w-0">
                      <p className="font-semibold text-sm break-all">
                        {c.userEmail} · <span className="uppercase">{c.claimType}</span> ({c.packageId})
                      </p>
                      <p className="text-slate-600 font-mono-num">
                        Nominal: Rp {c.amountRp.toLocaleString('id-ID')} · Pengirim: {c.senderName} · Jam:{' '}
                        {c.transferTime || '-'}
                      </p>
                      {c.proofNote && <p className="text-slate-500">Catatan: {c.proofNote}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {c.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleApproveClaim(c)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Setujui &amp; Eksekusi
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRejectClaim(c)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-300 text-rose-600 text-xs font-semibold hover:bg-rose-50"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Tolak
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-semibold uppercase text-slate-500">
                          Status: {c.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'users' && (
          <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold">Direktori &amp; Kontrol Akun Pengguna</h2>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari email / nickname / UID..."
                  className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs w-full"
                />
              </div>
            </div>

            {/* Mobile User Cards */}
            <div className="md:hidden space-y-3">
              {filteredUsers.map((u) => (
                <div key={u.uid} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{u.nickname}</p>
                      <p className="text-slate-500 break-all">{u.email}</p>
                    </div>
                    <span className={`font-semibold shrink-0 ${u.isPremium ? 'text-blue-600' : 'text-slate-600'}`}>
                      {u.isPremium ? 'Premium' : 'Trial/Free'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono-num text-slate-600">
                    <span>Streak {u.streakCount}h · {u.leagueTier}</span>
                    <span>{u.sparkCoins} Coins · {u.streakShields} Shield</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleUpdateTargetUser(u, {isPremium: !u.isPremium})}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      <Crown className="w-3 h-3 text-amber-500" />
                      {u.isPremium ? 'Cabut VIP' : 'Aktifkan VIP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateTargetUser(u, {sparkCoins: u.sparkCoins + 100})}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono-num"
                    >
                      <Coins className="w-3 h-3 text-amber-600" /> +100
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateTargetUser(u, {streakShields: Math.min(10, u.streakShields + 1)})}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                    >
                      <Shield className="w-3 h-3 text-sky-600" /> +1 Shield
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateTargetUser(u, {blocked: !u.blocked})}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 bg-white"
                    >
                      <Ban className="w-3 h-3" /> {u.blocked ? 'Unblock' : 'Blokir'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-3">User</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Streak &amp; Liga</th>
                    <th className="py-2 pr-3">Coins &amp; Shield</th>
                    <th className="py-2 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="border-b border-slate-100">
                      <td className="py-3 pr-3">
                        <p className="font-semibold">{u.nickname}</p>
                        <p className="text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="font-semibold">
                          {u.isPremium ? 'Premium' : 'Trial/Free'}
                        </span>
                        {u.blocked && <span className="block text-rose-600">Diblokir</span>}
                      </td>
                      <td className="py-3 pr-3 font-mono-num">
                        {u.streakCount}h · {u.leagueTier}
                      </td>
                      <td className="py-3 pr-3 font-mono-num">
                        {u.sparkCoins} Coins · {u.streakShields} Shield
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleUpdateTargetUser(u, {isPremium: !u.isPremium})}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100"
                          >
                            <Crown className="w-3 h-3 text-amber-500" />
                            {u.isPremium ? 'Cabut VIP' : 'Aktifkan VIP'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateTargetUser(u, {sparkCoins: u.sparkCoins + 100})
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 font-mono-num"
                          >
                            <Coins className="w-3 h-3 text-amber-600" /> +100
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateTargetUser(u, {
                                streakShields: Math.min(10, u.streakShields + 1),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100"
                          >
                            <Shield className="w-3 h-3 text-sky-600" /> +1 Shield
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateTargetUser(u, {blocked: !u.blocked})}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          >
                            <Ban className="w-3 h-3" /> {u.blocked ? 'Unblock' : 'Blokir'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'config' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <form
              onSubmit={handleSaveSystemConfig}
              className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
            >
              <h2 className="text-base font-semibold">Pengaturan Sistem Global (Remote Config)</h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  URL Gambar Kode QRIS Pembayaran
                </label>
                <input
                  type="url"
                  value={sysConfig.qrisImageUrl}
                  onChange={(e) => setSysConfig((c) => ({...c, qrisImageUrl: e.target.value}))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nomor Kontak Layanan (opsional)
                  </label>
                  <input
                    type="text"
                    value={sysConfig.whatsappAdmin}
                    onChange={(e) => setSysConfig((c) => ({...c, whatsappAdmin: e.target.value}))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Harga Paket Premium (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={sysConfig.premiumPriceRp}
                    onChange={(e) =>
                      setSysConfig((c) => ({...c, premiumPriceRp: Number(e.target.value)}))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Pengumuman Global Banner (kosongkan jika tidak ada)
                </label>
                <input
                  type="text"
                  maxLength={280}
                  value={sysConfig.globalAnnouncement}
                  onChange={(e) => setSysConfig((c) => ({...c, globalAnnouncement: e.target.value}))}
                  placeholder="Contoh: Promo Akhir Bulan Diskon Paket Spark Coins!"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={sysConfig.maintenanceMode}
                  onChange={(e) => setSysConfig((c) => ({...c, maintenanceMode: e.target.checked}))}
                />
                <span>Aktifkan Mode Pemeliharaan Ringan</span>
              </label>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
              >
                Simpan Perubahan Remote Config
              </button>
            </form>

            <form
              onSubmit={handleUpdateTwoFactorCredentials}
              className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold">Ubah Sandi &amp; PIN 2FA Database</h2>
              </div>
              <p className="text-xs text-slate-500">
                Kredensial di-hash menggunakan PBKDF2 + salt unik di server Firestore (`admin_security/auth`) dan tidak pernah disimpan di kode aplikasi.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Sandi Admin Baru (min. 8 karakter)
                </label>
                <input
                  type="password"
                  minLength={8}
                  required
                  value={newSecPass}
                  onChange={(e) => setNewSecPass(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  placeholder="Masukkan sandi baru"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  PIN 2FA Baru (6 Angka)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newSecPin}
                  onChange={(e) => setNewSecPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono-num"
                  placeholder="6 angka PIN baru"
                />
              </div>
              {secUpdateMsg && (
                <p className="text-xs font-medium text-blue-700">{secUpdateMsg}</p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                Perbarui Sandi &amp; PIN 2FA
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById('admin-root')!).render(
  <ErrorBoundary>
    <OwnerPortalApp />
  </ErrorBoundary>
);
