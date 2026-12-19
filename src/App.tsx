/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import confetti from 'canvas-confetti';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  AlarmClock,
  ArrowUpRight,
  BarChart3,
  BellOff,
  BellRing,
  BookOpen,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  Grid2x2,
  History,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {AnalyticsDashboard} from './components/AnalyticsDashboard';
import {BindexelThreeBg} from './components/BindexelThreeBg';
import {BrandLogo} from './components/BrandLogo';
import {CalendarAlarmHub} from './components/CalendarAlarmHub';
import {ErrorBoundary} from './components/ErrorBoundary';
import {FinanceHub} from './components/FinanceHub';
import {HistoryHub} from './components/HistoryHub';
import {LeaguesAndShop} from './components/LeaguesAndShop';
import {OnboardingBiodataModal} from './components/OnboardingBiodataModal';
import {PaywallModal} from './components/PaywallModal';
import {OfflineIndicator} from './components/PWAComponents';
import {QuickCaptureModal} from './components/QuickCaptureModal';
import {ScrapbookCanvas} from './components/ScrapbookCanvas';
import {SelfDiscoveryHub} from './components/SelfDiscoveryHub';
import {SettingsAndExtras} from './components/SettingsAndExtras';
import {SpiritualHub} from './components/SpiritualHub';
import {StudyHub} from './components/StudyHub';
import {TodoHub} from './components/TodoHub';
import {TrackersHub} from './components/TrackersHub';
import {
  clearLocalExtraPrivate,
  deleteExtraDoc,
  EMPTY_EXTRA_PRIVATE,
  loadCloudExtraPrivate,
  loadLocalExtraPrivate,
  saveLocalExtraPrivate,
  upsertExtraDoc,
  type ExtraPrivateData,
} from './services/extraPrivateService';
import {FAITH_CONFIGS} from './data/spiritualData';
import {flushOfflineStepQueue} from './utils/stepBridge';
import {
  buildMigratedSubjectsFromLegacyGoals,
  clearLocalStudyHub,
  deleteAllUserCloudData,
  deleteStudyDoc,
  flushStudyOfflineQueue,
  loadCloudStudyHub,
  loadLocalStudyHub,
  materialToFirestorePayload,
  saveLocalStudyHub,
  subjectToFirestorePayload,
  upsertStudyDoc,
} from './services/studyService';
import {
  EMPTY_STUDY_HUB,
  type StudyAttempt,
  type StudyCheatSheet,
  type StudyCycle,
  type StudyDoc,
  type StudyFlashcard,
  type StudyHubData,
  type StudyLab,
  type StudyMaterial,
  type StudyMistake,
  type StudyQuiz,
  type StudySession,
  type StudySubject,
} from './types/study';
import {hexToDarker, hexToSoft, THEME_PRESETS} from './data/palettes';
import {
  auth,
  formatFirebaseAuthError,
  signInWithGooglePopup,
  signOutUser,
  testConnection,
} from './firebase';
import {
  clearLocalWorkspace,
  deleteInboxMsgCloud,
  loadLocalWorkspace,
  loadOrCreateCloudUser,
  markInboxReadCloud,
  saveLocalWorkspace,
  subscribeSystemConfig,
  subscribeUserInbox,
  syncWorkspaceToCloud,
} from './services/workspaceService';
import type {
  AlarmItem,
  CalendarEvent,
  CustomRitual,
  DreamItem,
  FinanceBudget,
  FinanceTransaction,
  HabitCalendar,
  JournalPage,
  LinkedModuleId,
  MainTabId,
  SavingsGoal,
  SpiritualChecklistItem,
  SpiritualLogRecord,
  StepLogEntry,
  StudyGoal,
  StudyPlan,
  StudyPlanDaySession,
  TilawahEntry,
  TodoItem,
  TodoLogEntry,
  TrackerLog,
  UserProfile,
  WorkspaceState,
} from './types/pixelbind';
import {
  computeFlameStatus,
  computeWeeklyXPDelta,
  createEmptyWorkspaceData,
  getMilestoneReward,
  getTrialStatus,
  OWNER_EMAIL,
  shouldTriggerAlarm,
  shouldTriggerCalendarReminder,
  shouldTriggerJournalReminder,
  toDateKey,
  toTimeKey,
} from './utils/analytics';
import {audioEngine} from './utils/audio';

interface TopNotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'alarm' | 'calendar' | 'journal';
  targetTab?: MainTabId;
  createdAtMs: number;
}

const NAV_ITEMS: Array<{
  id: MainTabId;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'dashboard', label: 'Analitik', mobileLabel: 'Analitik', icon: BarChart3},
  {id: 'calendar', label: 'Kalender & Alarm', mobileLabel: 'Kalender', icon: CalendarDays},
  {id: 'todos', label: 'To-Do List', mobileLabel: 'To-Do', icon: CheckSquare},
  {id: 'trackers', label: 'Trackers', mobileLabel: 'Tracker', icon: Grid2x2},
  {id: 'study', label: 'Belajar', mobileLabel: 'Belajar', icon: GraduationCap},
  {id: 'finance', label: 'Keuangan', mobileLabel: 'Uang', icon: Wallet},
  {id: 'scrapbook', label: 'Scrapbook', mobileLabel: 'Jurnal', icon: BookOpen},
  {id: 'spiritual', label: 'Spiritual', mobileLabel: 'Ibadah', icon: Sparkles},
  {id: 'self_discovery', label: 'Kenali Diri', mobileLabel: 'Diriku', icon: Compass},
  {id: 'leagues_shop', label: 'Liga & Shop', mobileLabel: 'Liga', icon: Trophy},
  {id: 'history', label: 'Riwayat', mobileLabel: 'Riwayat', icon: History},
  {id: 'settings', label: 'Pengaturan', mobileLabel: 'Atur', icon: Settings},
];

const MOBILE_PRIMARY_IDS: MainTabId[] = ['dashboard', 'calendar', 'trackers', 'study'];
const MOBILE_DRAWER_IDS: MainTabId[] = [
  'todos',
  'finance',
  'scrapbook',
  'spiritual',
  'self_discovery',
  'leagues_shop',
  'history',
  'settings',
];

function BindexelWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadLocalWorkspace());
  const [activeTab, setActiveTab] = useState<MainTabId>('dashboard');
  const [liveTodayKey, setLiveTodayKey] = useState<string>(() => toDateKey());
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey());
  const [scrapbookTagFilter, setScrapbookTagFilter] = useState<string | null>(null);
  const [calendarPrefill, setCalendarPrefill] = useState<{
    module: LinkedModuleId;
    label: string;
  } | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [dismissedAuthBanner, setDismissedAuthBanner] = useState(false);
  const [bossBlurred, setBossBlurred] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{label: string; undo: () => void} | null>(null);
  const [dismissedMemory, setDismissedMemory] = useState(false);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const [topNotifications, setTopNotifications] = useState<TopNotificationItem[]>([]);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const [customHexDraft, setCustomHexDraft] = useState<string>(
    () => workspace.profile.customHex || '#2563EB'
  );
  const [studyHub, setStudyHub] = useState<StudyHubData>(() => loadLocalStudyHub());
  const [extraPrivate, setExtraPrivate] = useState<ExtraPrivateData>(() => loadLocalExtraPrivate());
  const [studyFocusMode, setStudyFocusMode] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('bindexel_reduced_motion') === '1';
  });

  const syncTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const lastEscTimeRef = useRef<number>(0);
  const themePopoverRef = useRef<HTMLDivElement | null>(null);
  const alarmsRef = useRef<AlarmItem[]>(workspace.alarms);
  const eventsRef = useRef<CalendarEvent[]>(workspace.calendarEvents);
  const profileRef = useRef<UserProfile>(workspace.profile);
  const liveTodayRef = useRef<string>(liveTodayKey);
  const triggeredCalendarStampsRef = useRef<Set<string>>(new Set());
  const lastJournalReminderStampRef = useRef<string>('');

  useEffect(() => {
    alarmsRef.current = workspace.alarms;
  }, [workspace.alarms]);

  useEffect(() => {
    eventsRef.current = workspace.calendarEvents;
  }, [workspace.calendarEvents]);

  useEffect(() => {
    profileRef.current = workspace.profile;
  }, [workspace.profile]);

  useEffect(() => {
    liveTodayRef.current = liveTodayKey;
  }, [liveTodayKey]);

  // Real-time midnight ticker so today's date pin follows immediately at 00:00
  useEffect(() => {
    const syncToday = () => {
      const current = toDateKey();
      if (current !== liveTodayRef.current) {
        const previous = liveTodayRef.current;
        liveTodayRef.current = current;
        setLiveTodayKey(current);
        setSelectedDate((prevSel) => (prevSel === previous ? current : prevSel));
      }
    };
    const timer = window.setInterval(syncToday, 15000);
    window.addEventListener('visibilitychange', syncToday);
    window.addEventListener('focus', syncToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('visibilitychange', syncToday);
      window.removeEventListener('focus', syncToday);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3600);
  }, []);

  const showSoftDeleteToast = useCallback((label: string, undo: () => void) => {
    setUndoToast({label, undo});
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoToast(null), 8000);
  }, []);

  const pushTopNotification = useCallback(
    (item: Omit<TopNotificationItem, 'id' | 'createdAtMs'>) => {
      const id = `topnotif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const nextItem: TopNotificationItem = {
        ...item,
        id,
        createdAtMs: Date.now(),
      };
      setTopNotifications((prev) => [nextItem, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setTopNotifications((prev) => prev.filter((n) => n.id !== id));
      }, 12000);

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const nativeNotif = new Notification(item.title, {
            body: item.body,
            tag: id,
          });
          nativeNotif.onclick = () => {
            window.focus();
            if (item.targetTab) setActiveTab(item.targetTab);
            nativeNotif.close();
          };
        } catch {
          // Ignore notification restrictions in embedded iframes
        }
      }
    },
    []
  );

  // Apply dynamic theme CSS variables + dark mode class
  useEffect(() => {
    const {themePreset, customHex, darkMode} = workspace.profile;
    const preset = THEME_PRESETS.find((p) => p.id === themePreset);
    const primary = preset ? preset.primary : customHex || '#2563EB';
    const primaryHover = preset ? preset.primaryHover : hexToDarker(primary);
    const primarySoft = preset ? preset.primarySoft : hexToSoft(primary);
    const accent = preset ? preset.accent : primary;

    const root = document.documentElement;
    root.style.setProperty('--primary', primary);
    root.style.setProperty('--primary-hover', primaryHover);
    root.style.setProperty('--primary-soft', primarySoft);
    root.style.setProperty('--accent', accent);

    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    setCustomHexDraft(primary.toUpperCase());
  }, [workspace.profile.themePreset, workspace.profile.customHex, workspace.profile.darkMode]);

  // Close header theme popover on click outside or Escape
  useEffect(() => {
    if (!themePopoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (themePopoverRef.current && !themePopoverRef.current.contains(e.target as Node)) {
        setThemePopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemePopoverOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themePopoverOpen]);

  // Boss Key: Double Esc or toggle button
  useEffect(() => {
    const root = document.documentElement;
    if (bossBlurred) root.classList.add('boss-blurred');
    else root.classList.remove('boss-blurred');
  }, [bossBlurred]);

  // Apply reduced motion toggle globally & persist locally
  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion) root.classList.add('reduce-motion');
    else root.classList.remove('reduce-motion');
    try {
      window.localStorage.setItem('bindexel_reduced_motion', reducedMotion ? '1' : '0');
    } catch {
      // ignore
    }
  }, [reducedMotion]);

  // Flush offline study queue whenever connection returns
  useEffect(() => {
    const onOnline = () => {
      if (authUser && authUser.uid !== 'demo-user') {
        void flushStudyOfflineQueue(authUser.uid).then((n) => {
          if (n > 0) showToast(`${n} perubahan belajar offline berhasil disinkronkan.`);
        });
        const pendingSteps = flushOfflineStepQueue();
        pendingSteps.forEach((s) => {
          void upsertExtraDoc(authUser.uid, 'step_logs', s.date, {
            date: s.date,
            steps: s.steps,
            distanceMeters: s.distanceMeters || 0,
            source: s.source,
            targetSteps: s.targetSteps || 10000,
            updatedAtMs: s.updatedAtMs,
          });
        });
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [authUser, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const now = Date.now();
        if (now - lastEscTimeRef.current < 450) {
          setBossBlurred((prev) => !prev);
          lastEscTimeRef.current = 0;
        } else {
          lastEscTimeRef.current = now;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Firebase Auth, System Config & Inbox sync
  useEffect(() => {
    void testConnection();
    const unsubConfig = subscribeSystemConfig((cfg) => {
      setWorkspace((prev) => {
        const next = {...prev, systemConfig: cfg};
        saveLocalWorkspace(next);
        return next;
      });
    });

    let unsubInbox: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (unsubInbox) {
        unsubInbox();
        unsubInbox = null;
      }
      if (user && user.email) {
        try {
          const cloudData = await loadOrCreateCloudUser(user.uid, user.email, user.displayName);
          setWorkspace((prev) => {
            const next: WorkspaceState = {
              ...prev,
              ...(cloudData.profile ? {profile: cloudData.profile} : {}),
              ...(cloudData.logs ? {logs: cloudData.logs} : {}),
              ...(cloudData.habits ? {habits: cloudData.habits} : {}),
              ...(cloudData.savingsGoals ? {savingsGoals: cloudData.savingsGoals} : {}),
              ...(cloudData.journalPages ? {journalPages: cloudData.journalPages} : {}),
              ...(cloudData.dreams ? {dreams: cloudData.dreams} : {}),
              ...(cloudData.studyGoals ? {studyGoals: cloudData.studyGoals} : {}),
              ...(cloudData.customRituals ? {customRituals: cloudData.customRituals} : {}),
              ...(cloudData.tilawahEntries ? {tilawahEntries: cloudData.tilawahEntries} : {}),
              ...(cloudData.calendarEvents ? {calendarEvents: cloudData.calendarEvents} : {}),
              ...(cloudData.alarms ? {alarms: cloudData.alarms} : {}),
              ...(cloudData.financeTransactions ? {financeTransactions: cloudData.financeTransactions} : {}),
              ...(cloudData.financeBudgets ? {financeBudgets: cloudData.financeBudgets} : {}),
              ...(cloudData.inbox ? {inbox: cloudData.inbox} : {}),
              ...(cloudData.leagueEntries ? {leagueEntries: cloudData.leagueEntries} : {}),
            };
            saveLocalWorkspace(next);
            return next;
          });
          const migratedGoals = cloudData.studyGoals || [];
          try {
            const cloudStudy = await loadCloudStudyHub(user.uid);
            const {newSubjects, initialSessions} = buildMigratedSubjectsFromLegacyGoals(migratedGoals, cloudStudy.subjects);
            const mergedStudy: StudyHubData = {
              ...cloudStudy,
              subjects: [...cloudStudy.subjects, ...newSubjects],
              sessions: [...initialSessions, ...cloudStudy.sessions],
            };
            setStudyHub(mergedStudy);
            saveLocalStudyHub(mergedStudy);
            newSubjects.forEach((s) => void upsertStudyDoc(user.uid, 'study_subjects', s.id, subjectToFirestorePayload(s)));
            initialSessions.forEach((ses) => void upsertStudyDoc(user.uid, 'study_sessions', ses.id, {...ses}, false));
            void flushStudyOfflineQueue(user.uid);
          } catch (studyErr) {
            console.warn('Study hub cloud load fallback to local:', studyErr);
          }
          try {
            const cloudExtra = await loadCloudExtraPrivate(user.uid);
            setExtraPrivate(cloudExtra);
          } catch (extraErr) {
            console.warn('Extra private cloud load fallback to local:', extraErr);
          }
          unsubInbox = subscribeUserInbox(user.uid, (msgs) => {
            setWorkspace((prev) => {
              const next = {...prev, inbox: msgs};
              saveLocalWorkspace(next);
              return next;
            });
          });
        } catch (err) {
          console.warn('Cloud hydration fallback to local:', err);
        }
      }
    });

    return () => {
      unsubConfig();
      unsubAuth();
      if (unsubInbox) unsubInbox();
    };
  }, []);

  // Persist local immediately & debounce cloud sync 3s
  const commitWorkspace = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        saveLocalWorkspace(next);
        if (authUser && authUser.uid !== 'demo-user') {
          if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = window.setTimeout(() => {
            void syncWorkspaceToCloud(authUser.uid, next).catch((err) => {
              console.warn('Debounced cloud sync deferred:', err);
            });
          }, 3000);
        }
        return next;
      });
    },
    [authUser]
  );

  // Connected Live Alarm, Calendar Reminder & Daily Journaling Reminder Scheduler (every 10 seconds)
  useEffect(() => {
    const checkSchedules = () => {
      const now = new Date();
      const dateStr = toDateKey(now);
      const timeStr = toTimeKey(now);

      // 1. Alarms
      const dueAlarm = alarmsRef.current.find((a) => shouldTriggerAlarm(a, now));
      if (dueAlarm) {
        const trigKey = `${dateStr} ${timeStr}`;
        commitWorkspace((prev) => ({
          ...prev,
          alarms: prev.alarms.map((a) =>
            a.id === dueAlarm.id
              ? {
                  ...a,
                  lastTriggeredKey: trigKey,
                  enabled: a.daysOfWeek.length === 0 && a.date ? false : a.enabled,
                }
              : a
          ),
        }));

        setRingingAlarm(dueAlarm);
        audioEngine.playAlarmRing(dueAlarm.soundType, true);
        pushTopNotification({
          title: `Alarm Bindexel · ${dueAlarm.time}`,
          body: dueAlarm.label,
          category: 'alarm',
          targetTab: dueAlarm.linkedModule,
        });
      }

      // 2. Calendar Event Reminders
      for (const ev of eventsRef.current) {
        if (shouldTriggerCalendarReminder(ev, now, triggeredCalendarStampsRef.current)) {
          triggeredCalendarStampsRef.current.add(`${ev.id}@${dateStr} ${timeStr}`);
          audioEngine.playClick();
          pushTopNotification({
            title: `Pengingat Agenda · ${ev.time || timeStr}`,
            body: ev.note ? `${ev.title} — ${ev.note}` : ev.title,
            category: 'calendar',
            targetTab: ev.linkedModule || 'calendar',
          });
        }
      }

      // 3. Daily Journaling Reminder
      const prof = profileRef.current;
      if (
        shouldTriggerJournalReminder(
          prof.journalReminderEnabled,
          prof.journalReminderTime,
          now,
          lastJournalReminderStampRef.current
        )
      ) {
        lastJournalReminderStampRef.current = `${dateStr} ${timeStr}`;
        audioEngine.playClick();
        pushTopNotification({
          title: `Waktunya Journaling · ${prof.journalReminderTime || timeStr}`,
          body: 'Luangkan waktu sejenak untuk menulis rasa syukur & catatan harian di Bindexel.',
          category: 'journal',
          targetTab: 'scrapbook',
        });
      }
    };

    checkSchedules();
    const timer = window.setInterval(checkSchedules, 10000);
    return () => window.clearInterval(timer);
  }, [commitWorkspace, pushTopNotification]);

  // Helper to apply daily streak & Spark Coins reward upon meaningful user action
  const applyActivityProgress = (profile: UserProfile): UserProfile => {
    const today = toDateKey();
    if (profile.lastActiveDate === today) {
      return profile;
    }

    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = toDateKey(yesterdayDate);

    let nextStreak = 1;
    let nextShields = profile.streakShields;

    if (profile.lastActiveDate === yesterday) {
      nextStreak = profile.streakCount + 1;
    } else if (profile.streakCount > 0 && profile.streakShields > 0) {
      nextStreak = profile.streakCount + 1;
      nextShields = profile.streakShields - 1;
    }

    const nextLongest = Math.max(profile.longestStreak, nextStreak);
    const canReward = profile.lastRewardDate !== today;
    const reward = canReward ? getMilestoneReward(nextStreak) : null;

    if (reward && [3, 7, 10, 21, 30, 50, 100, 150].includes(nextStreak)) {
      void confetti({particleCount: 75, spread: 80, origin: {y: 0.7}});
      showToast(`Milestone Hari ke-${nextStreak}! +${reward.coins} Spark Coins (${reward.bonusLabel})`);
    }

    let wager = profile.wagerActive;
    let bonusWagerCoins = 0;
    if (wager) {
      const done = wager.daysCompleted + 1;
      if (done >= wager.targetDays) {
        bonusWagerCoins = wager.stakeCoins * 2;
        wager = null;
        void confetti({particleCount: 90, spread: 85});
        showToast(`Streak Wager 7 Hari Sukses! +${bonusWagerCoins} Spark Coins!`);
      } else {
        wager = {...wager, daysCompleted: done};
      }
    }

    const xpGain = computeWeeklyXPDelta(nextStreak, false);

    return {
      ...profile,
      streakCount: nextStreak,
      longestStreak: nextLongest,
      streakShields: nextShields + (reward?.grantShield || 0),
      phoenixFeathers: profile.phoenixFeathers + (reward?.grantFeather || 0),
      sparkCoins: profile.sparkCoins + (reward?.coins || 0) + bonusWagerCoins,
      weeklyXP: profile.weeklyXP + xpGain,
      lastActiveDate: today,
      lastRewardDate: canReward ? today : profile.lastRewardDate,
      wagerActive: wager,
    };
  };

  const handleUpdateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: {...prev.profile, ...patch},
      }));
    },
    [commitWorkspace]
  );

  const handleUpdateLog = useCallback(
    (date: string, patch: Partial<TrackerLog>) => {
      commitWorkspace((prev) => {
        const existing = prev.logs[date] || {date};
        const updatedProfile = applyActivityProgress(prev.profile);
        return {
          ...prev,
          profile: updatedProfile,
          logs: {
            ...prev.logs,
            [date]: {...existing, ...patch, date, updatedAtMs: Date.now()},
          },
        };
      });
    },
    [commitWorkspace]
  );

  const handleDeleteLog = useCallback(
    (date: string) => {
      const prevLogs = workspace.logs;
      if (!prevLogs[date]) return;
      commitWorkspace((prev) => {
        const nextLogs = {...prev.logs};
        delete nextLogs[date];
        return {...prev, logs: nextLogs};
      });
      showSoftDeleteToast(`Catatan ${date} dihapus`, () => {
        commitWorkspace((prev) => ({...prev, logs: prevLogs}));
      });
    },
    [workspace.logs, commitWorkspace, showSoftDeleteToast]
  );

  const handleSetHabits = useCallback(
    (habits: HabitCalendar[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        habits,
      }));
    },
    [commitWorkspace]
  );

  const handleSetSavings = useCallback(
    (savingsGoals: SavingsGoal[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        savingsGoals,
      }));
    },
    [commitWorkspace]
  );

  const handleSetStudyGoals = useCallback(
    (studyGoals: StudyGoal[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        studyGoals,
      }));
    },
    [commitWorkspace]
  );

  const handleSetPages = useCallback(
    (journalPages: JournalPage[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        journalPages,
      }));
    },
    [commitWorkspace]
  );

  const handleSetDreams = useCallback(
    (dreams: DreamItem[]) => {
      commitWorkspace((prev) => ({...prev, dreams}));
    },
    [commitWorkspace]
  );

  const handleSetCustomRituals = useCallback(
    (customRituals: CustomRitual[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        customRituals,
      }));
    },
    [commitWorkspace]
  );

  const handleSetTilawahEntries = useCallback(
    (tilawahEntries: TilawahEntry[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        tilawahEntries,
      }));
    },
    [commitWorkspace]
  );

  const handleSetCalendarEvents = useCallback(
    (calendarEvents: CalendarEvent[]) => {
      commitWorkspace((prev) => ({...prev, calendarEvents}));
    },
    [commitWorkspace]
  );

  const handleSetAlarms = useCallback(
    (alarms: AlarmItem[]) => {
      commitWorkspace((prev) => ({...prev, alarms}));
    },
    [commitWorkspace]
  );

  const handleSetFinanceTransactions = useCallback(
    (financeTransactions: FinanceTransaction[]) => {
      commitWorkspace((prev) => ({
        ...prev,
        profile: applyActivityProgress(prev.profile),
        financeTransactions,
      }));
    },
    [commitWorkspace]
  );

  const handleSetFinanceBudgets = useCallback(
    (financeBudgets: FinanceBudget[]) => {
      commitWorkspace((prev) => ({...prev, financeBudgets}));
    },
    [commitWorkspace]
  );

  const handleJumpToCalendarAlarm = useCallback((module: LinkedModuleId, label: string) => {
    setCalendarPrefill({module, label});
    setActiveTab('calendar');
  }, []);

  const handleMarkInboxRead = useCallback(
    (id: string) => {
      commitWorkspace((prev) => ({
        ...prev,
        inbox: prev.inbox.map((m) => (m.id === id ? {...m, read: true} : m)),
      }));
      if (authUser) {
        void markInboxReadCloud(authUser.uid, id).catch(() => {});
      }
    },
    [commitWorkspace, authUser]
  );

  const handleDeleteInboxMsg = useCallback(
    (id: string) => {
      commitWorkspace((prev) => ({
        ...prev,
        inbox: prev.inbox.filter((m) => m.id !== id),
      }));
      if (authUser) {
        void deleteInboxMsgCloud(authUser.uid, id).catch(() => {});
      }
    },
    [commitWorkspace, authUser]
  );

  const handleClearInbox = useCallback(() => {
    const ids = workspace.inbox.map((m) => m.id);
    commitWorkspace((prev) => ({...prev, inbox: []}));
    if (authUser) {
      ids.forEach((id) => {
        void deleteInboxMsgCloud(authUser.uid, id).catch(() => {});
      });
    }
    showToast('Kotak masuk dibersihkan.');
  }, [workspace.inbox, commitWorkspace, authUser, showToast]);

  const handleResetWorkspace = useCallback(() => {
    const empty = createEmptyWorkspaceData();
    commitWorkspace((prev) => {
      if (authUser && authUser.email) {
        const isOwnerAccount = authUser.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
        return {
          ...empty,
          systemConfig: prev.systemConfig,
          profile: {
            ...empty.profile,
            uid: authUser.uid,
            email: authUser.email,
            role: isOwnerAccount ? 'owner' : 'user',
            isPremium: prev.profile.isPremium || isOwnerAccount,
            createdAtMs: prev.profile.createdAtMs,
            nickname: prev.profile.nickname,
            fullName: prev.profile.fullName,
            twinFlameCode: prev.profile.twinFlameCode,
          },
        };
      }
      return {...empty, systemConfig: prev.systemConfig};
    });
    showToast('Workspace dikosongkan ke kondisi awal.');
  }, [authUser, commitWorkspace, showToast]);

  const handleStopRingingAlarm = () => {
    audioEngine.stopAlarmRing();
    setRingingAlarm(null);
  };

  const handleSnoozeRingingAlarm = () => {
    if (!ringingAlarm) return;
    audioEngine.stopAlarmRing();
    const snoozeDate = new Date(Date.now() + 5 * 60 * 1000);
    const snoozeAlarm: AlarmItem = {
      id: `al_snooze_${Date.now()}`,
      label: `Snooze: ${ringingAlarm.label}`,
      time: toTimeKey(snoozeDate),
      daysOfWeek: [],
      date: toDateKey(snoozeDate),
      enabled: true,
      soundType: ringingAlarm.soundType,
      linkedModule: ringingAlarm.linkedModule,
      linkedItemId: ringingAlarm.linkedItemId,
      linkedLabel: ringingAlarm.linkedLabel,
      createdAtMs: Date.now(),
    };
    commitWorkspace((prev) => ({
      ...prev,
      alarms: [snoozeAlarm, ...prev.alarms],
    }));
    setRingingAlarm(null);
    showToast(`Alarm ditunda 5 menit ke pukul ${snoozeAlarm.time}`);
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGooglePopup();
      showToast('Berhasil masuk dengan akun Google!');
    } catch (err) {
      console.warn('Google sign-in cancelled or failed:', err);
      showToast(formatFirebaseAuthError(err));
    }
  };

  const handleGoogleSignOut = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (authUser && authUser.uid !== 'demo-user') {
        await Promise.race([
          syncWorkspaceToCloud(authUser.uid, workspace).catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      }
      audioEngine.stopAlarmRing();
      setRingingAlarm(null);
      setTopNotifications([]);
      triggeredCalendarStampsRef.current.clear();
      lastJournalReminderStampRef.current = '';
      await signOutUser();
      clearLocalWorkspace();
      clearLocalStudyHub();
      clearLocalExtraPrivate();
      setExtraPrivate({...EMPTY_EXTRA_PRIVATE});
      setStudyHub({...EMPTY_STUDY_HUB});
      setWorkspace((prev) => ({
        ...createEmptyWorkspaceData(),
        systemConfig: prev.systemConfig,
      }));
      setSelectedDate(toDateKey());
      setDismissedAuthBanner(false);
      setMobileMenuOpen(false);
      setLogoutConfirmOpen(false);
      showToast('Berhasil keluar (Logout) dari akun Google.');
    } catch (err) {
      console.warn('Sign out error:', err);
      showToast('Gagal keluar dari sesi Google. Silakan coba lagi.');
    } finally {
      setLoggingOut(false);
    }
  };

  // "On This Day" Memory Card (1 month ago or 1 year ago)
  const memoryPage = useMemo(() => {
    if (dismissedMemory) return null;
    const now = new Date();
    const oneMonthAgo = new Date(now);
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    const oneYearAgo = new Date(now);
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const monthKey = toDateKey(oneMonthAgo);
    const yearKey = toDateKey(oneYearAgo);

    return (
      workspace.journalPages.find(
        (p) => !p.deletedAt && (p.date === monthKey || p.date === yearKey)
      ) || null
    );
  }, [workspace.journalPages, dismissedMemory]);

  const flame = computeFlameStatus(workspace.profile.streakCount, workspace.profile.lastActiveDate);
  const trialStatus = getTrialStatus(workspace.profile);
  const enabledAlarmsCount = workspace.alarms.filter((a) => a.enabled).length;
  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];
  const isMobileDrawerTab = MOBILE_DRAWER_IDS.includes(activeTab);

  const selectTab = (id: MainTabId) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  const activeThemeColors = useMemo(() => {
    const preset = THEME_PRESETS.find((p) => p.id === workspace.profile.themePreset);
    const primary = (preset ? preset.primary : workspace.profile.customHex || '#2563EB').toUpperCase();
    const accent = (preset ? preset.accent : hexToSoft(primary)).toUpperCase();
    return {
      primary,
      accent: preset ? preset.accent.toUpperCase() : primary,
      soft: accent,
    };
  }, [workspace.profile.themePreset, workspace.profile.customHex]);
  const activePrimaryHex = activeThemeColors.primary;

  if (workspace.profile.blocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-surface)]">
        <div className="max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 text-center space-y-4">
          <h1 className="text-lg font-bold text-rose-600">Akun Dinonaktifkan Sementara</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Akses akun ini sedang ditangguhkan sementara. Hubungi dukungan resmi RosseStudio Developer untuk bantuan aktivasi ulang.
          </p>
          {authUser && (
            <button
              type="button"
              onClick={() => void handleGoogleSignOut()}
              disabled={loggingOut}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <LogOut className="w-4 h-4" />
              <span>{loggingOut ? 'Sedang keluar...' : 'Keluar Akun (Logout)'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const ActiveTabIcon = activeNavMeta.icon;

  const uidForStudy = authUser && authUser.uid !== 'demo-user' ? authUser.uid : null;

  const commitStudy = (updater: (prev: StudyHubData) => StudyHubData) => {
    setStudyHub((prev) => {
      const next = updater(prev);
      saveLocalStudyHub(next);
      return next;
    });
  };

  const handleUpsertStudySubject = (sub: StudySubject) => {
    commitStudy((prev) => {
      const exists = prev.subjects.some((x) => x.id === sub.id);
      return {...prev, subjects: exists ? prev.subjects.map((x) => (x.id === sub.id ? sub : x)) : [sub, ...prev.subjects]};
    });
    void upsertStudyDoc(uidForStudy, 'study_subjects', sub.id, subjectToFirestorePayload(sub));
  };

  const handleSoftDeleteStudySubject = (sub: StudySubject) => {
    const softDeleted: StudySubject = {...sub, deletedAt: new Date().toISOString(), updatedAtMs: Date.now()};
    handleUpsertStudySubject(softDeleted);
    showSoftDeleteToast(`Pelajaran "${sub.name}" dipindah ke Sampah`, () => {
      const restored: StudySubject = {...sub, deletedAt: undefined, updatedAtMs: Date.now()};
      handleUpsertStudySubject(restored);
    });
  };

  const handleRestoreStudySubject = (sub: StudySubject) => {
    handleUpsertStudySubject({...sub, deletedAt: undefined, updatedAtMs: Date.now()});
    showToast(`Pelajaran "${sub.name}" dipulihkan.`);
  };

  const handleHardDeleteStudySubject = (id: string) => {
    commitStudy((prev) => ({...prev, subjects: prev.subjects.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_subjects', id);
    showToast('Pelajaran dihapus permanen.');
  };

  const handleUpsertStudyMaterial = (mat: StudyMaterial) => {
    commitStudy((prev) => {
      const exists = prev.materials.some((x) => x.id === mat.id);
      return {...prev, materials: exists ? prev.materials.map((x) => (x.id === mat.id ? mat : x)) : [mat, ...prev.materials]};
    });
    void upsertStudyDoc(uidForStudy, 'study_materials', mat.id, materialToFirestorePayload(mat));
  };

  const handleDeleteStudyMaterial = (id: string) => {
    commitStudy((prev) => ({...prev, materials: prev.materials.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_materials', id);
  };

  const handleSaveStudySession = (ses: StudySession) => {
    commitStudy((prev) => ({...prev, sessions: [ses, ...prev.sessions]}));
    void upsertStudyDoc(uidForStudy, 'study_sessions', ses.id, {...ses}, false);
    if (ses.xpAwarded > 0 || ses.coinsAwarded > 0) {
      const todayKey = toDateKey();
      commitWorkspace((prev) => {
        const nextStreak = prev.profile.lastActiveDate === todayKey ? prev.profile.streakCount : prev.profile.streakCount + 1;
        return {
          ...prev,
          profile: {
            ...prev.profile,
            weeklyXP: prev.profile.weeklyXP + ses.xpAwarded,
            sparkCoins: prev.profile.sparkCoins + ses.coinsAwarded,
            streakCount: nextStreak,
            longestStreak: Math.max(prev.profile.longestStreak, nextStreak),
            lastActiveDate: todayKey,
            lastRewardDate: todayKey,
          },
        };
      });
    }
  };

  const handleUpsertStudyQuiz = (qz: StudyQuiz) => {
    commitStudy((prev) => {
      const exists = prev.quizzes.some((x) => x.id === qz.id);
      return {...prev, quizzes: exists ? prev.quizzes.map((x) => (x.id === qz.id ? qz : x)) : [qz, ...prev.quizzes]};
    });
    void upsertStudyDoc(uidForStudy, 'study_quizzes', qz.id, {
      subjectId: qz.subjectId,
      title: qz.title,
      sourceType: qz.sourceType,
      sourceDocTitle: qz.sourceDocTitle,
      difficulty: qz.difficulty,
      questions: qz.questions,
      updatedAtMs: qz.updatedAtMs,
    });
  };

  const handleDeleteStudyQuiz = (id: string) => {
    commitStudy((prev) => ({...prev, quizzes: prev.quizzes.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_quizzes', id);
  };

  const handleSaveStudyAttempt = (att: StudyAttempt) => {
    commitStudy((prev) => ({...prev, attempts: [att, ...prev.attempts]}));
    void upsertStudyDoc(uidForStudy, 'study_attempts', att.id, {...att}, false);
  };

  const handleUpsertStudyCycle = (c: StudyCycle) => {
    commitStudy((prev) => {
      const exists = prev.cycles.some((x) => x.id === c.id);
      return {...prev, cycles: exists ? prev.cycles.map((x) => (x.id === c.id ? c : x)) : [c, ...prev.cycles]};
    });
    void upsertStudyDoc(uidForStudy, 'study_cycles', c.id, {subjectId: c.subjectId, title: c.title, blocks: c.blocks, updatedAtMs: c.updatedAtMs});
  };

  const handleDeleteStudyCycle = (id: string) => {
    commitStudy((prev) => ({...prev, cycles: prev.cycles.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_cycles', id);
  };

  const handleUpsertStudyMistake = (m: StudyMistake) => {
    commitStudy((prev) => {
      const exists = prev.mistakes.some((x) => x.id === m.id);
      return {...prev, mistakes: exists ? prev.mistakes.map((x) => (x.id === m.id ? m : x)) : [m, ...prev.mistakes]};
    });
    void upsertStudyDoc(uidForStudy, 'study_mistakes', m.id, {
      subjectId: m.subjectId,
      quizId: m.quizId,
      questionId: m.questionId,
      prompt: m.prompt,
      topic: m.topic,
      selectedOptionText: m.selectedOptionText,
      correctOptionText: m.correctOptionText,
      explanation: m.explanation,
      reason: m.reason,
      wrongCount: m.wrongCount,
      resolved: m.resolved,
    });
  };

  const handleRecordStudyMistakes = (items: StudyMistake[]) => {
    items.forEach((m) => handleUpsertStudyMistake(m));
  };

  const handleDeleteStudyMistake = (id: string) => {
    commitStudy((prev) => ({...prev, mistakes: prev.mistakes.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_mistakes', id);
  };

  const handleUpsertStudyLab = (l: StudyLab) => {
    commitStudy((prev) => {
      const exists = prev.labs.some((x) => x.id === l.id);
      return {...prev, labs: exists ? prev.labs.map((x) => (x.id === l.id ? l : x)) : [l, ...prev.labs]};
    });
    void upsertStudyDoc(uidForStudy, 'study_labs', l.id, {
      subjectId: l.subjectId,
      title: l.title,
      description: l.description,
      steps: l.steps,
      notes: l.notes,
      resultUrl: l.resultUrl,
      screenshotDataUrl: l.screenshotDataUrl,
      completed: l.completed,
      updatedAtMs: l.updatedAtMs,
    });
  };

  const handleDeleteStudyLab = (id: string) => {
    commitStudy((prev) => ({...prev, labs: prev.labs.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_labs', id);
  };

  const handleUpsertStudyCheatSheet = (cs: StudyCheatSheet) => {
    commitStudy((prev) => {
      const exists = prev.cheatSheets.some((x) => x.id === cs.id);
      return {...prev, cheatSheets: exists ? prev.cheatSheets.map((x) => (x.id === cs.id ? cs : x)) : [cs, ...prev.cheatSheets]};
    });
    void upsertStudyDoc(uidForStudy, 'study_cheatsheets', cs.id, {subjectId: cs.subjectId, title: cs.title, content: cs.content, updatedAtMs: cs.updatedAtMs});
  };

  const handleDeleteStudyCheatSheet = (id: string) => {
    commitStudy((prev) => ({...prev, cheatSheets: prev.cheatSheets.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_cheatsheets', id);
  };

  const handleUpsertStudyDoc = (d: StudyDoc) => {
    commitStudy((prev) => {
      const exists = prev.docs.some((x) => x.id === d.id);
      return {...prev, docs: exists ? prev.docs.map((x) => (x.id === d.id ? d : x)) : [d, ...prev.docs]};
    });
    void upsertStudyDoc(uidForStudy, 'study_docs', d.id, {
      subjectId: d.subjectId,
      title: d.title,
      author: d.author,
      referenceUrl: d.referenceUrl,
      totalPages: d.totalPages,
      lastReadPage: d.lastReadPage,
      note: d.note,
    });
  };

  const handleDeleteStudyDoc = (id: string) => {
    commitStudy((prev) => ({...prev, docs: prev.docs.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_docs', id);
  };

  const handleUpsertStudyFlashcard = (fc: StudyFlashcard) => {
    commitStudy((prev) => {
      const exists = prev.flashcards.some((x) => x.id === fc.id);
      return {...prev, flashcards: exists ? prev.flashcards.map((x) => (x.id === fc.id ? fc : x)) : [fc, ...prev.flashcards]};
    });
    void upsertStudyDoc(uidForStudy, 'study_flashcards', fc.id, {
      subjectId: fc.subjectId,
      sourceRef: fc.sourceRef,
      front: fc.front,
      back: fc.back,
      status: fc.status,
      reviewDate: fc.reviewDate,
      reviewStage: fc.reviewStage,
    });
  };

  const handleDeleteStudyFlashcard = (id: string) => {
    commitStudy((prev) => ({...prev, flashcards: prev.flashcards.filter((x) => x.id !== id)}));
    void deleteStudyDoc(uidForStudy, 'study_flashcards', id);
  };

  const commitExtra = (updater: (prev: ExtraPrivateData) => ExtraPrivateData) => {
    setExtraPrivate((prev) => {
      const next = updater(prev);
      saveLocalExtraPrivate(next);
      return next;
    });
  };

  const handleUpsertSpiritualItem = (item: SpiritualChecklistItem) => {
    const exists = extraPrivate.spiritualItems.some((x) => x.id === item.id);
    commitExtra((prev) => ({
      ...prev,
      spiritualItems: exists
        ? prev.spiritualItems.map((x) => (x.id === item.id ? item : x))
        : [...prev.spiritualItems, item],
    }));
    if (uidForStudy) {
      void upsertExtraDoc(
        uidForStudy,
        'spiritual_checklist_items',
        item.id,
        {
          religionMode: item.religionMode,
          label: item.label,
          category: item.category,
          frequency: item.frequency,
          isDefault: Boolean(item.isDefault),
          sortOrder: item.sortOrder,
          deletedAt: item.deletedAt,
        },
        {isUpdate: exists}
      );
    }
  };

  const handleDeleteSpiritualItem = (itemId: string) => {
    const existing = extraPrivate.spiritualItems.find((x) => x.id === itemId);
    const delAt = new Date().toISOString();
    commitExtra((prev) => ({
      ...prev,
      spiritualItems: prev.spiritualItems.map((x) =>
        x.id === itemId ? {...x, deletedAt: delAt, updatedAtMs: Date.now()} : x
      ),
    }));
    if (uidForStudy && existing) {
      void upsertExtraDoc(
        uidForStudy,
        'spiritual_checklist_items',
        itemId,
        {
          religionMode: existing.religionMode,
          label: existing.label,
          category: existing.category,
          frequency: existing.frequency,
          isDefault: Boolean(existing.isDefault),
          sortOrder: existing.sortOrder,
          deletedAt: delAt,
        },
        {isUpdate: true}
      );
    }
  };

  const handleRestoreDefaultSpiritual = () => {
    const mode = workspace.profile.religionMode || 'islam';
    const faith = FAITH_CONFIGS[mode];
    const now = Date.now();
    const seeded: SpiritualChecklistItem[] = faith.dailyItems.map((f, idx) => ({
      id: `${mode}_reg_${f.id}`,
      religionMode: mode,
      label: f.label,
      category: f.category,
      frequency: 'daily',
      isDefault: true,
      sortOrder: idx,
      createdAtMs: now,
      updatedAtMs: now,
    }));
    if (mode === 'islam' && faith.uzurItems) {
      faith.uzurItems.forEach((f, idx) => {
        seeded.push({
          id: `${mode}_uzur_${f.id}`,
          religionMode: mode,
          label: f.label,
          category: f.category,
          frequency: 'uzur',
          isDefault: true,
          sortOrder: idx,
          createdAtMs: now,
          updatedAtMs: now,
        });
      });
    }
    commitExtra((prev) => ({
      ...prev,
      spiritualItems: [
        ...prev.spiritualItems.filter((x) => x.religionMode !== mode),
        ...seeded,
      ],
    }));
    if (uidForStudy) {
      seeded.forEach((it) =>
        void upsertExtraDoc(uidForStudy, 'spiritual_checklist_items', it.id, {
          religionMode: it.religionMode,
          label: it.label,
          category: it.category,
          frequency: it.frequency,
          isDefault: true,
          sortOrder: it.sortOrder,
        })
      );
    }
  };

  const handleSaveSpiritualLog = (record: SpiritualLogRecord) => {
    commitExtra((prev) => {
      const exists = prev.spiritualLogs.some((x) => x.id === record.id);
      return {
        ...prev,
        spiritualLogs: exists
          ? prev.spiritualLogs.map((x) => (x.id === record.id ? record : x))
          : [record, ...prev.spiritualLogs],
      };
    });
    if (uidForStudy) {
      void upsertExtraDoc(uidForStudy, 'spiritual_logs', record.id, {
        date: record.date,
        religionMode: record.religionMode,
        completedIds: record.completedIds,
        completedLabels: record.completedLabels,
        totalActiveCount: record.totalActiveCount,
        uzurMode: record.uzurMode,
        updatedAtMs: record.updatedAtMs,
      }, {hasCreatedAt: false});
    }
  };

  const handleUpsertTodo = (item: TodoItem) => {
    const exists = extraPrivate.todos.some((x) => x.id === item.id);
    commitExtra((prev) => ({
      ...prev,
      todos: exists ? prev.todos.map((x) => (x.id === item.id ? item : x)) : [item, ...prev.todos],
    }));
    if (uidForStudy) {
      void upsertExtraDoc(
        uidForStudy,
        'todos',
        item.id,
        {
          title: item.title,
          category: item.category,
          priority: item.priority,
          targetDate: item.targetDate,
          targetTime: item.targetTime,
          note: item.note,
          completed: item.completed,
          completedAtMs: item.completedAtMs,
          deletedAt: item.deletedAt,
        },
        {isUpdate: exists}
      );
    }
  };

  const handleDeleteTodo = (id: string) => {
    const existing = extraPrivate.todos.find((x) => x.id === id);
    const delAt = new Date().toISOString();
    commitExtra((prev) => ({
      ...prev,
      todos: prev.todos.map((x) =>
        x.id === id ? {...x, deletedAt: delAt, updatedAtMs: Date.now()} : x
      ),
    }));
    if (uidForStudy && existing) {
      void upsertExtraDoc(
        uidForStudy,
        'todos',
        id,
        {
          title: existing.title,
          category: existing.category,
          priority: existing.priority,
          targetDate: existing.targetDate,
          targetTime: existing.targetTime,
          note: existing.note,
          completed: existing.completed,
          completedAtMs: existing.completedAtMs,
          deletedAt: delAt,
        },
        {isUpdate: true}
      );
    }
  };

  const handleAppendTodoLog = (log: TodoLogEntry) => {
    commitExtra((prev) => ({...prev, todoLogs: [log, ...prev.todoLogs]}));
    if (uidForStudy) {
      void upsertExtraDoc(
        uidForStudy,
        'todo_logs',
        log.id,
        {
          todoId: log.todoId,
          title: log.title,
          category: log.category,
          priority: log.priority,
          taskDate: log.taskDate,
          action: log.action,
          note: log.note,
          loggedAtMs: log.loggedAtMs,
        },
        {hasCreatedAt: true}
      );
    }
  };

  const handleSaveStepLog = (entry: StepLogEntry) => {
    commitExtra((prev) => {
      const exists = prev.stepLogs.some((x) => x.id === entry.id);
      return {
        ...prev,
        stepLogs: exists
          ? prev.stepLogs.map((x) => (x.id === entry.id ? entry : x))
          : [entry, ...prev.stepLogs],
      };
    });
    if (uidForStudy) {
      void upsertExtraDoc(
        uidForStudy,
        'step_logs',
        entry.id,
        {
          date: entry.date,
          steps: entry.steps,
          distanceMeters: entry.distanceMeters,
          source: entry.source,
          targetSteps: entry.targetSteps,
          updatedAtMs: entry.updatedAtMs,
        },
        {hasCreatedAt: false}
      );
    }
  };

  const handleSaveStudyPlan = (plan: StudyPlan) => {
    const exists = extraPrivate.studyPlans.some((x) => x.id === plan.id);
    commitExtra((prev) => ({
      ...prev,
      studyPlans: exists
        ? prev.studyPlans.map((x) => (x.id === plan.id ? plan : x))
        : [plan, ...prev.studyPlans],
    }));
    if (uidForStudy) {
      void upsertExtraDoc(
        uidForStudy,
        'study_plans',
        plan.id,
        {
          subjectId: plan.subjectId,
          title: plan.title,
          startDate: plan.startDate,
          endDate: plan.endDate,
          restDays: plan.restDays,
          preferredTime: plan.preferredTime,
          maxSessionMinutes: plan.maxSessionMinutes,
          includeBufferDays: plan.includeBufferDays,
          loadLevel: plan.loadLevel,
          recommendedDays: plan.recommendedDays,
          totalMinutes: plan.totalMinutes,
          topics: plan.topics,
          sessions: plan.sessions,
          lazyModeDate: plan.lazyModeDate,
        },
        {isUpdate: exists}
      );
    }
  };

  const handleDeleteStudyPlan = (planId: string) => {
    commitExtra((prev) => ({
      ...prev,
      studyPlans: prev.studyPlans.filter((x) => x.id !== planId),
    }));
    if (uidForStudy) {
      void deleteExtraDoc(uidForStudy, 'study_plans', planId);
    }
    showToast('Rencana belajar dihapus.');
  };

  const handlePushStudyToCalendar = (sessions: StudyPlanDaySession[]) => {
    if (sessions.length === 0) return;
    const newEvents: CalendarEvent[] = sessions.slice(0, 20).map((s) => ({
      id: `ev_sp_${s.id}`,
      title: `[Belajar] ${s.title}`,
      date: s.date,
      time: '19:30',
      category: 'study',
      note: `Slot: ${s.slotLabel} · Durasi ${s.durationMinutes} menit`,
      linkedModule: 'study',
      completed: s.completed,
      createdAtMs: Date.now(),
    }));
    handleSetCalendarEvents([...newEvents, ...workspace.calendarEvents]);
    showToast(`${newEvents.length} sesi belajar ditambahkan ke Kalender.`);
  };

  const handlePushStudyToTodos = (sessions: StudyPlanDaySession[]) => {
    if (sessions.length === 0) {
      showToast('Tidak ada sesi belajar aktif untuk hari ini.');
      return;
    }
    sessions.forEach((s) => {
      handleUpsertTodo({
        id: `todo_sp_${s.id}`,
        targetDate: s.date,
        title: `[Belajar] ${s.title}`,
        category: 'Belajar',
        priority: s.slotLabel === 'Inti' ? 'high' : 'medium',
        note: `${s.durationMinutes} menit (${s.slotLabel})`,
        completed: false,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
    });
    showToast(`${sessions.length} sesi belajar ditambahkan ke To-Do List.`);
  };

  const handleRestorePersonalBackup = (restoredWorkspace: WorkspaceState, restoredStudy: StudyHubData) => {
    commitWorkspace(() => restoredWorkspace);
    commitStudy(() => restoredStudy);
    if (uidForStudy) {
      restoredStudy.subjects.forEach((s) => void upsertStudyDoc(uidForStudy, 'study_subjects', s.id, subjectToFirestorePayload(s)));
      restoredStudy.materials.forEach((m) => void upsertStudyDoc(uidForStudy, 'study_materials', m.id, materialToFirestorePayload(m)));
    }
  };

  const handleDeleteAccountForever = async () => {
    if (uidForStudy) {
      await deleteAllUserCloudData(uidForStudy);
      try {
        await authUser?.delete();
      } catch {
        // Ignore requires-recent-login gracefully after wiping Firestore docs
      }
      await signOutUser().catch(() => {});
    }
    clearLocalWorkspace();
    clearLocalStudyHub();
    clearLocalExtraPrivate();
    setExtraPrivate({...EMPTY_EXTRA_PRIVATE});
    setStudyHub({...EMPTY_STUDY_HUB});
    setWorkspace((prev) => ({...createEmptyWorkspaceData(), systemConfig: prev.systemConfig}));
    showToast('Akun dan seluruh data berhasil dihapus permanen.');
  };

  return (
    <div className="relative min-h-screen flex text-[var(--text-main)]">
      {/* Live Theme-Reactive Three.js Ambient Background (unmounted in reduced motion mode) */}
      {!reducedMotion && (
        <BindexelThreeBg
          primaryHex={activeThemeColors.primary}
          accentHex={activeThemeColors.accent}
          darkMode={workspace.profile.darkMode}
        />
      )}

      {/* Desktop / Laptop / iPad Landscape Floating Glass Binder Sidebar */}
      <aside
        aria-label="Sidebar Navigasi Bindexel"
        className={`relative z-10 ${studyFocusMode ? 'hidden' : 'hidden lg:flex'} flex-col shrink-0 sticky top-3 m-3 mr-0 h-[calc(100vh-1.5rem)] rounded-3xl bindexel-dock overflow-hidden transition-all duration-200 ${
          sidebarCollapsed ? 'w-[78px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-gradient-to-b from-white/50 to-transparent dark:from-white/[0.03]">
          <button
            type="button"
            onClick={() => selectTab('dashboard')}
            className="flex items-center gap-2.5 min-w-0 focus:outline-none cursor-pointer"
            aria-label="Kembali ke Dashboard Analitik"
          >
            <div className="p-0.5 rounded-xl shadow-sm bg-white/80 dark:bg-slate-800/80 border border-[var(--border-subtle)] shrink-0">
              <BrandLogo
                size={30}
                variant={workspace.profile.customAppIcon}
                primaryColor="var(--primary)"
              />
            </div>
            {!sidebarCollapsed && (
              <div className="text-left min-w-0">
                <span className="font-editorial text-lg font-bold tracking-tight whitespace-nowrap block leading-tight">
                  Bindexel
                </span>
                <span className="text-[10px] font-medium text-[var(--text-muted)] block truncate">
                  Personal Binder
                </span>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-inset)] shrink-0 transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav aria-label="Navigasi Utama" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between'
                } ${
                  active
                    ? 'bindexel-btn-primary text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--bg-surface)] text-[var(--primary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.id === 'calendar' && enabledAlarmsCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-lg text-[10px] font-mono-num ${
                      active ? 'bg-white/25 text-white' : 'bg-[var(--primary)] text-white'
                    }`}
                  >
                    {enabledAlarmsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Workspace Session Dock */}
        <div className="p-3 border-t border-[var(--border-subtle)]">
          {sidebarCollapsed ? (
            authUser ? (
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(true)}
                aria-label="Keluar (Logout) dari akun Google"
                title={`Keluar (${authUser.email})`}
                className="w-full flex items-center justify-center p-2.5 rounded-2xl border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                aria-label="Masuk Google"
                title="Masuk dengan akun Google"
                className="w-full flex items-center justify-center p-2.5 rounded-2xl bindexel-btn-primary cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
              </button>
            )
          ) : (
            <div className="p-3 rounded-2xl bindexel-inset space-y-2.5">
              <div>
                <p className="text-[11px] font-bold text-[var(--primary)]">Bindexel Cloud Sync</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                  {authUser ? authUser.email : 'Mode Tamu Lokal'}
                </p>
              </div>
              {authUser ? (
                <button
                  type="button"
                  onClick={() => setLogoutConfirmOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-[11px] font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar (Logout)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bindexel-btn-primary text-[11px] font-semibold cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk Google</span>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Right Workspace Column */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col pb-20 md:pb-8">
        {/* Global Maintenance / Announcement Banner */}
        {(workspace.systemConfig.maintenanceMode || workspace.systemConfig.globalAnnouncement) && (
          <div
            role="status"
            className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-1.5 text-center text-xs font-medium text-amber-900 dark:text-amber-200"
          >
            {workspace.systemConfig.maintenanceMode
              ? 'Mode Pemeliharaan Ringan aktif — data tetap aman tersimpan secara lokal.'
              : workspace.systemConfig.globalAnnouncement}
          </div>
        )}

        {/* Floating Frosted Top Bar (<= 56px height) */}
        <header className="sticky top-2 sm:top-3 z-30 h-14 mx-2 sm:mx-6 lg:mx-8 mt-2 sm:mt-3 rounded-2xl bindexel-dock">
          <div className="max-w-[1400px] mx-auto h-full px-2 sm:px-5 flex items-center justify-between gap-1 sm:gap-3">
            {/* Mobile/Tablet Brand vs Desktop Section Heading */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => selectTab('dashboard')}
                className="lg:hidden flex items-center gap-1.5 sm:gap-2 shrink-0 focus:outline-none cursor-pointer"
                aria-label="Kembali ke Dashboard Analitik"
              >
                <BrandLogo
                  size={25}
                  variant={workspace.profile.customAppIcon}
                  primaryColor="var(--primary)"
                />
                <span className="font-editorial text-[15px] sm:text-lg font-bold tracking-tight whitespace-nowrap">
                  Bindexel
                </span>
              </button>

              <div className="hidden lg:flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--primary)]/20 flex items-center justify-center shrink-0 shadow-xs">
                  <ActiveTabIcon className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span className="text-sm font-bold tracking-tight truncate">{activeNavMeta.label}</span>
                  <span className="text-xs text-[var(--text-muted)] font-mono-num">
                    · {liveTodayKey}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Controls: Streak, Coins, Theme Color Picker + Light/Dark Toggle, Boss Key & Auth */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => selectTab('leagues_shop')}
                title={`${flame.tierName} · ${flame.label} · ${trialStatus.remainingLabel}`}
                className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 sm:py-1.5 rounded-xl bindexel-inset text-xs font-mono-num font-semibold whitespace-nowrap shrink-0 hover:border-[var(--primary)]/40 transition-colors cursor-pointer"
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    flame.visualState === 'danger' ? 'text-amber-500' : 'text-orange-500'
                  }`}
                />
                <span>{workspace.profile.streakCount}</span>
              </button>

              <button
                type="button"
                onClick={() => selectTab('leagues_shop')}
                title="Spark Coins"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bindexel-inset text-xs font-mono-num font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0 hover:border-amber-400/50 transition-colors cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{workspace.profile.sparkCoins}</span>
              </button>

              {/* Grouped Appearance Controls: Theme Color Picker + Light/Dark Toggle */}
              <div
                ref={themePopoverRef}
                className="relative inline-flex items-center p-0.5 rounded-xl bindexel-inset shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setThemePopoverOpen((open) => !open)}
                  aria-expanded={themePopoverOpen}
                  aria-label="Atur warna tema aplikasi"
                  title="Atur Warna Tema Aplikasi"
                  className={`inline-flex items-center justify-center gap-1.5 h-8 px-2 sm:px-2.5 rounded-[10px] text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    themePopoverOpen
                      ? 'bg-[var(--bg-card)] text-[var(--primary)] shadow-sm'
                      : 'text-[var(--text-main)] hover:bg-[var(--bg-card)]/70'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/80 dark:border-slate-900 shadow-xs shrink-0"
                    style={{
                      background: 'linear-gradient(135deg, var(--primary), var(--accent))',
                    }}
                  />
                  <span className="hidden sm:inline">Tema</span>
                </button>

                <span className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => handleUpdateProfile({darkMode: !workspace.profile.darkMode})}
                  aria-label="Ganti tema terang atau gelap"
                  title={workspace.profile.darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)]/70 transition-colors shrink-0 cursor-pointer"
                >
                  {workspace.profile.darkMode ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>

                {/* Header Color Theme Picker Popover */}
                <AnimatePresence>
                  {themePopoverOpen && (
                    <motion.div
                      initial={{opacity: 0, y: 8, scale: 0.97}}
                      animate={{opacity: 1, y: 0, scale: 1}}
                      exit={{opacity: 0, y: 6, scale: 0.97}}
                      transition={{duration: 0.14}}
                      role="dialog"
                      aria-label="Pilih Warna Tema Bindexel"
                      className="fixed sm:absolute right-2 sm:right-0 top-[68px] sm:top-11 w-[calc(100vw-1rem)] max-w-[368px] sm:w-[392px] rounded-2xl bindexel-dock p-4 space-y-3.5 z-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-4 h-4 rounded-full shrink-0 border border-white/80 shadow-xs"
                            style={{
                              background: 'linear-gradient(135deg, var(--primary), var(--accent))',
                            }}
                          />
                          <h2 className="text-xs font-bold truncate">Atur Warna Tema</h2>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-num text-[11px] font-semibold text-[var(--primary)]">
                            {activePrimaryHex}
                          </span>
                          <button
                            type="button"
                            onClick={() => setThemePopoverOpen(false)}
                            aria-label="Tutup pemilih tema"
                            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-inset)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* 9 Preset Swatches */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {THEME_PRESETS.map((preset) => {
                          const active = workspace.profile.themePreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                handleUpdateProfile({
                                  themePreset: preset.id,
                                  customHex: preset.primary,
                                })
                              }
                              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                                active
                                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-xs'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/70 hover:border-[var(--primary)]/40'
                              }`}
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-md shrink-0 flex items-center justify-center shadow-xs"
                                style={{
                                  background: `linear-gradient(135deg, ${preset.primary}, ${preset.accent})`,
                                }}
                              >
                                {active && <Check className="w-2.5 h-2.5 text-white" />}
                              </span>
                              <span className="text-[11px] font-medium whitespace-nowrap truncate">
                                {preset.label.replace('Bindexel ', '')}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Custom Color Picker + Hex Input */}
                      <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Warna Bebas Sesuai Keinginan
                        </p>
                        <div className="flex items-center gap-2">
                          <label className="relative flex items-center justify-center w-9 h-9 rounded-xl border border-[var(--border-subtle)] overflow-hidden cursor-pointer shrink-0 shadow-xs">
                            <input
                              type="color"
                              aria-label="Pilih warna kustom"
                              value={activePrimaryHex}
                              onChange={(e) => {
                                const hex = e.target.value.toUpperCase();
                                setCustomHexDraft(hex);
                                handleUpdateProfile({
                                  themePreset: 'custom',
                                  customHex: hex,
                                });
                              }}
                              className="absolute inset-0 w-12 h-12 -translate-x-1.5 -translate-y-1.5 cursor-pointer border-0 p-0"
                            />
                          </label>
                          <input
                            type="text"
                            aria-label="Kode warna hex kustom"
                            value={customHexDraft}
                            maxLength={7}
                            placeholder="#2563EB"
                            onChange={(e) => {
                              const raw = e.target.value.toUpperCase();
                              setCustomHexDraft(raw);
                              if (/^#[0-9A-F]{6}$/.test(raw)) {
                                handleUpdateProfile({
                                  themePreset: 'custom',
                                  customHex: raw,
                                });
                              }
                            }}
                            className="flex-1 min-w-0 h-9 px-2.5 rounded-xl bindexel-inset font-mono-num text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateProfile({
                                themePreset: 'ocean_blue',
                                customHex: '#2563EB',
                              })
                            }
                            className="h-9 px-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[11px] font-semibold hover:border-[var(--primary)] whitespace-nowrap cursor-pointer"
                          >
                            Default
                          </button>
                        </div>

                        {/* Quick Spectrum Dots */}
                        <div className="flex items-center justify-between gap-1.5 pt-0.5">
                          {['#0EA5E9', '#2563EB', '#6366F1', '#EC4899', '#10B981', '#F59E0B'].map(
                            (hex) => (
                              <button
                                key={hex}
                                type="button"
                                aria-label={`Terapkan warna ${hex}`}
                                onClick={() =>
                                  handleUpdateProfile({
                                    themePreset: 'custom',
                                    customHex: hex,
                                  })
                                }
                                style={{backgroundColor: hex}}
                                className={`h-5 flex-1 rounded-lg transition-transform hover:scale-105 cursor-pointer bindexel-pixel ${
                                  activePrimaryHex === hex ? 'ring-2 ring-[var(--text-main)] ring-offset-1' : ''
                                }`}
                              />
                            )
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={() => setBossBlurred((b) => !b)}
                aria-label="Boss Key Quick Blur (Esc 2x)"
                title="Boss Key Quick Blur (Tekan Esc 2x)"
                className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
                  bossBlurred
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/80 text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {bossBlurred ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              {authUser ? (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => selectTab('settings')}
                    title={`Masuk sebagai ${authUser.email}`}
                    className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium whitespace-nowrap shrink-0 hover:border-[var(--primary)] cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="max-w-[100px] truncate">{workspace.profile.nickname}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoutConfirmOpen(true)}
                    aria-label="Keluar (Logout) dari akun Google"
                    title={`Keluar dari ${authUser.email}`}
                    className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bindexel-btn-primary text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Masuk Google</span>
                  <span className="sm:hidden">Masuk</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Tablet / iPad Portrait Secondary Horizontal Nav (md to lg) */}
        <div className="hidden md:flex lg:hidden mx-6 mt-2 rounded-2xl bindexel-dock px-3 py-1.5 gap-1 items-center justify-between overflow-x-auto">
          <div className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const tabletLabel =
                item.id === 'calendar'
                  ? 'Kalender'
                  : item.id === 'leagues_shop'
                    ? 'Liga'
                    : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bindexel-btn-primary text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-inset)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tabletLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content Container */}
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
          {/* Google Account Cloud Onboarding Strip when Guest */}
          {!authUser && !dismissedAuthBanner && (
            <div className="rounded-2xl bindexel-card bg-gradient-to-r from-[var(--primary-soft)] via-[var(--bg-card)] to-[var(--bg-card)] border border-[var(--primary)]/25 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 text-xs">
                <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <span className="leading-relaxed">
                  <strong>Mode Tamu (Ruang Kosong):</strong> Masuk dengan akun Google untuk mengisi, menyimpan &amp; menyinkronkan jurnal, kalender, alarm, dan tracker milikmu secara otomatis di Cloud.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bindexel-btn-primary text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" /> Masuk Google
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedAuthBanner(true)}
                  aria-label="Tutup banner masuk Google"
                  className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-inset)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* On This Day Memory Card */}
          {memoryPage && activeTab === 'dashboard' && (
            <div className="rounded-2xl bindexel-card bg-gradient-to-r from-[var(--primary-soft)] to-[var(--bg-card)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--primary)]">
                  On This Day · Kenangan Tanggal {memoryPage.date}
                </p>
                <p className="text-sm font-medium mt-0.5 boss-blur-target">
                  {memoryPage.title} — &ldquo;{memoryPage.contentText.slice(0, 110)}...&rdquo;
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => selectTab('scrapbook')}
                  className="px-3.5 py-1.5 rounded-xl bindexel-btn-primary text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Baca di Scrapbook
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedMemory(true)}
                  aria-label="Tutup kartu kenangan"
                  className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{opacity: 0, y: 6}}
              animate={{opacity: 1, y: 0}}
              exit={{opacity: 0, y: -4}}
              transition={{duration: 0.16}}
            >
              {activeTab === 'dashboard' && (
                <AnalyticsDashboard
                  workspace={workspace}
                  todayKey={liveTodayKey}
                  onJumpToTrackerDate={(dk) => {
                    setSelectedDate(dk);
                    selectTab('trackers');
                  }}
                  onFilterByTag={(tag) => {
                    setScrapbookTagFilter(tag);
                    selectTab('scrapbook');
                  }}
                  onDeleteLog={handleDeleteLog}
                  onJumpToCalendar={() => selectTab('calendar')}
                  onJumpToScrapbook={() => selectTab('scrapbook')}
                  onQuickLogToday={(patch) => {
                    handleUpdateLog(liveTodayKey, patch);
                    showToast('Catatan cepat hari ini diperbarui.');
                  }}
                />
              )}

              {activeTab === 'calendar' && (
                <CalendarAlarmHub
                  workspace={workspace}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onSetCalendarEvents={handleSetCalendarEvents}
                  onSetAlarms={handleSetAlarms}
                  onUpdateProfile={handleUpdateProfile}
                  onNavigateModule={(tab) => selectTab(tab)}
                  onSoftDeleteToast={showSoftDeleteToast}
                  onNotify={showToast}
                  onTestTopNotification={() =>
                    pushTopNotification({
                      title: 'Pengingat Bindexel Aktif',
                      body: 'Notifikasi di bagian atas layar & pengingat perangkat sudah terhubung.',
                      category: 'calendar',
                      targetTab: 'calendar',
                    })
                  }
                  prefillModule={calendarPrefill?.module || null}
                  prefillLabel={calendarPrefill?.label || null}
                />
              )}

              {activeTab === 'todos' && (
                <TodoHub
                  selectedDate={selectedDate}
                  todos={extraPrivate.todos}
                  onUpsertTodo={handleUpsertTodo}
                  onDeleteTodo={handleDeleteTodo}
                  onAppendTodoLog={handleAppendTodoLog}
                  onSoftDeleteToast={showSoftDeleteToast}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'trackers' && (
                <TrackersHub
                  workspace={workspace}
                  selectedDate={selectedDate}
                  todayKey={liveTodayKey}
                  onSelectDate={setSelectedDate}
                  onUpdateLog={handleUpdateLog}
                  onDeleteLog={handleDeleteLog}
                  onUpdateProfile={handleUpdateProfile}
                  onSetHabits={handleSetHabits}
                  onSetSavings={handleSetSavings}
                  onSetStudyGoals={handleSetStudyGoals}
                  onSoftDeleteToast={showSoftDeleteToast}
                  onOpenSpiritual={() => selectTab('spiritual')}
                  onOpenStudyHub={() => selectTab('study')}
                  onSaveStepLog={handleSaveStepLog}
                  onJumpToCalendarAlarm={handleJumpToCalendarAlarm}
                />
              )}

              {activeTab === 'study' && (
                <StudyHub
                  profile={workspace.profile}
                  data={studyHub}
                  onUpsertSubject={handleUpsertStudySubject}
                  onSoftDeleteSubject={handleSoftDeleteStudySubject}
                  onRestoreSubject={handleRestoreStudySubject}
                  onHardDeleteSubject={handleHardDeleteStudySubject}
                  onUpsertMaterial={handleUpsertStudyMaterial}
                  onDeleteMaterial={handleDeleteStudyMaterial}
                  onSaveSession={handleSaveStudySession}
                  onUpsertQuiz={handleUpsertStudyQuiz}
                  onDeleteQuiz={handleDeleteStudyQuiz}
                  onSaveAttempt={handleSaveStudyAttempt}
                  onUpsertCycle={handleUpsertStudyCycle}
                  onDeleteCycle={handleDeleteStudyCycle}
                  onUpsertMistake={handleUpsertStudyMistake}
                  onDeleteMistake={handleDeleteStudyMistake}
                  onRecordMistakes={handleRecordStudyMistakes}
                  onUpsertLab={handleUpsertStudyLab}
                  onDeleteLab={handleDeleteStudyLab}
                  onUpsertCheatSheet={handleUpsertStudyCheatSheet}
                  onDeleteCheatSheet={handleDeleteStudyCheatSheet}
                  onUpsertDoc={handleUpsertStudyDoc}
                  onDeleteDoc={handleDeleteStudyDoc}
                  onUpsertFlashcard={handleUpsertStudyFlashcard}
                  onDeleteFlashcard={handleDeleteStudyFlashcard}
                  onFocusModeChange={setStudyFocusMode}
                  onNotify={showToast}
                  studyPlans={extraPrivate.studyPlans}
                  onSaveStudyPlan={handleSaveStudyPlan}
                  onDeleteStudyPlan={handleDeleteStudyPlan}
                  onPushStudyToCalendar={handlePushStudyToCalendar}
                  onPushStudyToTodos={handlePushStudyToTodos}
                  onRequestUpgrade={(reason) => {
                    showToast(reason);
                    selectTab('leagues_shop');
                  }}
                />
              )}

              {activeTab === 'finance' && (
                <FinanceHub
                  transactions={workspace.financeTransactions || []}
                  budgets={workspace.financeBudgets || []}
                  todayKey={liveTodayKey}
                  onChangeTransactions={handleSetFinanceTransactions}
                  onChangeBudgets={handleSetFinanceBudgets}
                  onSoftDeleteToast={showSoftDeleteToast}
                />
              )}

              {activeTab === 'scrapbook' && (
                <ScrapbookCanvas
                  workspace={workspace}
                  initialTagFilter={scrapbookTagFilter}
                  onSetPages={handleSetPages}
                  onUpdateProfile={handleUpdateProfile}
                  onSoftDeleteToast={showSoftDeleteToast}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'spiritual' && (
                <SpiritualHub
                  workspace={workspace}
                  selectedDate={selectedDate}
                  checklistItems={extraPrivate.spiritualItems}
                  onUpsertChecklistItem={handleUpsertSpiritualItem}
                  onDeleteChecklistItem={handleDeleteSpiritualItem}
                  onRestoreDefaultChecklist={handleRestoreDefaultSpiritual}
                  onSaveSpiritualLog={handleSaveSpiritualLog}
                  onUpdateLog={handleUpdateLog}
                  onSetCustomRituals={handleSetCustomRituals}
                  onSetTilawahEntries={handleSetTilawahEntries}
                  onSoftDeleteToast={showSoftDeleteToast}
                  onNotify={showToast}
                  onJumpToCalendarAlarm={handleJumpToCalendarAlarm}
                />
              )}

              {activeTab === 'self_discovery' && (
                <SelfDiscoveryHub
                  workspace={workspace}
                  onUpdateProfile={handleUpdateProfile}
                  onSetDreams={handleSetDreams}
                  onSoftDeleteToast={showSoftDeleteToast}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'leagues_shop' && (
                <LeaguesAndShop
                  workspace={workspace}
                  isCloudSignedIn={Boolean(authUser)}
                  onUpdateProfile={handleUpdateProfile}
                  onNotify={showToast}
                />
              )}

              {activeTab === 'history' && (
                <HistoryHub
                  workspace={workspace}
                  studyHub={studyHub}
                  todoLogs={extraPrivate.todoLogs}
                  spiritualLogs={extraPrivate.spiritualLogs}
                  stepLogs={extraPrivate.stepLogs}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsAndExtras
                  workspace={workspace}
                  studyHub={studyHub}
                  authEmail={authUser?.email || null}
                  isCloudSignedIn={Boolean(authUser)}
                  reducedMotion={reducedMotion}
                  onToggleReducedMotion={setReducedMotion}
                  onGoogleSignIn={() => void handleGoogleSignIn()}
                  onGoogleSignOut={() => setLogoutConfirmOpen(true)}
                  onUpdateProfile={handleUpdateProfile}
                  onMarkInboxRead={handleMarkInboxRead}
                  onDeleteInboxMsg={handleDeleteInboxMsg}
                  onClearInbox={handleClearInbox}
                  onResetWorkspace={handleResetWorkspace}
                  onRestoreBackup={handleRestorePersonalBackup}
                  onDeleteAccountForever={handleDeleteAccountForever}
                  onNotify={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile 5-Item Ergonomic Frosted Bottom Tab Bar (56px height, >=44px touch targets) */}
      <nav
        aria-label="Navigasi Seluler"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bindexel-dock rounded-t-2xl border-b-0 grid grid-cols-5"
      >
        {NAV_ITEMS.filter((item) => MOBILE_PRIMARY_IDS.includes(item.id)).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id && !mobileMenuOpen;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 relative ${
                active ? 'text-[var(--primary)] font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[var(--primary)]" />
              )}
              <Icon className="w-4 h-4" />
              <span>{item.mobileLabel}</span>
              {item.id === 'calendar' && enabledAlarmsCount > 0 && (
                <span className="absolute top-1.5 right-3 w-1.5 h-1.5 rounded-full bg-[var(--primary)]" />
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="Buka menu modul lainnya"
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 relative ${
            mobileMenuOpen || isMobileDrawerTab
              ? 'text-[var(--primary)] font-semibold'
              : 'text-[var(--text-muted)]'
          }`}
        >
          {(mobileMenuOpen || isMobileDrawerTab) && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[var(--primary)]" />
          )}
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Mobile Slide-up Drawer for secondary modules */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <motion.div
              initial={{opacity: 0}}
              animate={{opacity: 1}}
              exit={{opacity: 0}}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            />
            <motion.div
              initial={{y: 260}}
              animate={{y: 0}}
              exit={{y: 260}}
              transition={{type: 'spring', damping: 28, stiffness: 320}}
              className="relative z-10 rounded-t-3xl bindexel-dock border-b-0 p-5 pb-8 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">Modul &amp; Pengaturan Bindexel</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {authUser ? authUser.email : 'Ruang Kerja Personal'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu modul"
                  className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {NAV_ITEMS.filter((item) => MOBILE_DRAWER_IDS.includes(item.id)).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={`min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs font-semibold text-left transition-all ${
                        active
                          ? 'bindexel-btn-primary border-transparent text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[var(--primary)]'}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Theme Preset Strip inside Mobile Drawer */}
              <div className="p-3 rounded-2xl bindexel-inset space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-muted)] inline-flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[var(--primary)]" /> Warna Tema Cepat
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--primary)]">
                    {activePrimaryHex}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {THEME_PRESETS.slice(0, 7).map((preset) => {
                    const active = workspace.profile.themePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-label={`Pilih tema ${preset.label}`}
                        onClick={() =>
                          handleUpdateProfile({themePreset: preset.id, customHex: preset.primary})
                        }
                        style={{
                          background: `linear-gradient(135deg, ${preset.primary}, ${preset.accent})`,
                        }}
                        className={`w-7 h-7 rounded-xl shrink-0 flex items-center justify-center bindexel-pixel ${
                          active ? 'ring-2 ring-[var(--text-main)] ring-offset-1' : ''
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleUpdateProfile({darkMode: !workspace.profile.darkMode})}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-medium"
                >
                  {workspace.profile.darkMode ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                  <span>{workspace.profile.darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
                </button>

                {authUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar Akun</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      void handleGoogleSignIn();
                    }}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Masuk Google</span>
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Quick-Capture 3 Detik Floating Button */}
      <QuickCaptureModal
        selectedDate={selectedDate}
        onUpdateLog={handleUpdateLog}
        onAddCalendarEvent={(ev) =>
          commitWorkspace((prev) => ({
            ...prev,
            calendarEvents: [ev, ...prev.calendarEvents],
          }))
        }
        onAddAlarm={(al) =>
          commitWorkspace((prev) => ({
            ...prev,
            alarms: [al, ...prev.alarms],
          }))
        }
        onNotify={showToast}
      />

      {/* Offline Status Toast */}
      <OfflineIndicator />

      {/* Top Floating Banner Stack (Agenda, Pengingat Jurnal & Alarm) */}
      {topNotifications.length > 0 && (
        <div
          role="region"
          aria-label="Notifikasi Bindexel di Atas Layar"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,440px)] space-y-2 pointer-events-none"
        >
          {topNotifications.map((notif) => (
            <div
              key={notif.id}
              className="pointer-events-auto rounded-2xl border border-[var(--primary)]/40 bg-[var(--bg-card)]/95 backdrop-blur-md shadow-xl p-3.5 flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-[var(--text-main)] truncate">{notif.title}</p>
                <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-0.5">{notif.body}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {notif.targetTab && (
                  <button
                    type="button"
                    onClick={() => {
                      selectTab(notif.targetTab!);
                      setTopNotifications((prev) => prev.filter((x) => x.id !== notif.id));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-white text-[11px] font-semibold"
                  >
                    Buka
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setTopNotifications((prev) => prev.filter((x) => x.id !== notif.id))
                  }
                  aria-label="Tutup notifikasi atas"
                  className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Standard Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg text-center"
        >
          {toastMsg}
        </div>
      )}

      {/* 8-Second Soft Delete Undo Toast */}
      {undoToast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-4 z-50 max-w-[calc(100vw-5.5rem)] flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg"
        >
          <span className="truncate">{undoToast.label}</span>
          <button
            type="button"
            onClick={() => {
              undoToast.undo();
              setUndoToast(null);
            }}
            className="inline-flex items-center gap-1 text-amber-300 font-semibold hover:underline shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Urungkan
          </button>
        </div>
      )}

      {/* Connected Ringing Alarm Modal */}
      {ringingAlarm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alarm Bindexel Berbunyi"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border-2 border-[var(--primary)] p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center animate-bounce">
              <AlarmClock className="w-7 h-7" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                Alarm Bindexel Berbunyi
              </p>
              <p className="font-mono-num text-3xl font-bold mt-1">{ringingAlarm.time}</p>
              <h2 className="text-base font-semibold mt-1">{ringingAlarm.label}</h2>
              {ringingAlarm.linkedLabel && (
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Terhubung ke: {ringingAlarm.linkedLabel}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={handleStopRingingAlarm}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold"
              >
                <BellOff className="w-4 h-4" /> Matikan Alarm
              </button>
              <button
                type="button"
                onClick={handleSnoozeRingingAlarm}
                className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
              >
                <Clock className="w-4 h-4 text-[var(--primary)]" /> Tunda 5 Menit (Snooze)
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetTab = ringingAlarm.linkedModule;
                  handleStopRingingAlarm();
                  selectTab(targetTab);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] text-xs font-semibold"
              >
                Buka Modul Terkait <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Dialog */}
      {logoutConfirmOpen && authUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 id="logout-dialog-title" className="text-base font-bold">
                  Keluar dari Akun Google?
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  Sesi <strong className="text-[var(--text-main)]">{authUser.email}</strong> akan ditutup. Seluruh data Anda tetap aman tersimpan di Google Cloud dan tampilan lokal kembali ke mode tamu.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                disabled={loggingOut}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold hover:bg-[var(--bg-surface)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{loggingOut ? 'Sedang keluar...' : 'Ya, Keluar (Logout)'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* First-login Biodata Onboarding Modal */}
      {authUser && workspace.profile.profileCompleted !== true && !workspace.profile.blocked && (
        <OnboardingBiodataModal
          profile={workspace.profile}
          onComplete={(patch) => {
            handleUpdateProfile(patch);
            showToast('Biodata tersimpan! Selamat datang di Bindexel.');
          }}
        />
      )}

      {/* 7-Day Free Trial Expired Paywall */}
      {trialStatus.isExpired && authUser && (
        <PaywallModal
          profile={workspace.profile}
          systemConfig={workspace.systemConfig}
          isCloudSignedIn={Boolean(authUser)}
          onSignOut={() => void handleGoogleSignOut()}
          onNotify={showToast}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BindexelWorkspace />
    </ErrorBoundary>
  );
}
