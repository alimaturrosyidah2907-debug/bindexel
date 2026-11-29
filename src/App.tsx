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
  Clock,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Grid2x2,
  LogIn,
  LogOut,
  Menu,
  Moon,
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
import {BrandLogo} from './components/BrandLogo';
import {CalendarAlarmHub} from './components/CalendarAlarmHub';
import {ErrorBoundary} from './components/ErrorBoundary';
import {FinanceHub} from './components/FinanceHub';
import {LeaguesAndShop} from './components/LeaguesAndShop';
import {PaywallModal} from './components/PaywallModal';
import {OfflineIndicator} from './components/PWAComponents';
import {QuickCaptureModal} from './components/QuickCaptureModal';
import {ScrapbookCanvas} from './components/ScrapbookCanvas';
import {SelfDiscoveryHub} from './components/SelfDiscoveryHub';
import {SettingsAndExtras} from './components/SettingsAndExtras';
import {SpiritualHub} from './components/SpiritualHub';
import {TrackersHub} from './components/TrackersHub';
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
  StudyGoal,
  TilawahEntry,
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
  {id: 'trackers', label: 'Trackers', mobileLabel: 'Tracker', icon: Grid2x2},
  {id: 'finance', label: 'Keuangan', mobileLabel: 'Uang', icon: Wallet},
  {id: 'scrapbook', label: 'Scrapbook', mobileLabel: 'Jurnal', icon: BookOpen},
  {id: 'spiritual', label: 'Spiritual', mobileLabel: 'Ibadah', icon: Sparkles},
  {id: 'self_discovery', label: 'Kenali Diri', mobileLabel: 'Diriku', icon: Compass},
  {id: 'leagues_shop', label: 'Liga & Shop', mobileLabel: 'Liga', icon: Trophy},
  {id: 'settings', label: 'Pengaturan', mobileLabel: 'Atur', icon: Settings},
];

const MOBILE_PRIMARY_IDS: MainTabId[] = ['dashboard', 'calendar', 'trackers', 'finance'];
const MOBILE_DRAWER_IDS: MainTabId[] = [
  'scrapbook',
  'spiritual',
  'self_discovery',
  'leagues_shop',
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

  const syncTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const lastEscTimeRef = useRef<number>(0);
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
  }, [workspace.profile.themePreset, workspace.profile.customHex, workspace.profile.darkMode]);

  // Boss Key: Double Esc or toggle button
  useEffect(() => {
    const root = document.documentElement;
    if (bossBlurred) root.classList.add('boss-blurred');
    else root.classList.remove('boss-blurred');
  }, [bossBlurred]);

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
    try {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (authUser && authUser.uid !== 'demo-user') {
        await syncWorkspaceToCloud(authUser.uid, workspace).catch(() => {});
      }
      await signOutUser();
      clearLocalWorkspace();
      setWorkspace(createEmptyWorkspaceData());
      setSelectedDate(toDateKey());
      showToast('Berhasil keluar dari akun Google.');
    } catch (err) {
      console.warn('Sign out error:', err);
      showToast('Gagal keluar dari sesi Google.');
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

  if (workspace.profile.blocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-surface)]">
        <div className="max-w-md rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-rose-600">Akun Dinonaktifkan Sementara</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Akses akun ini sedang ditangguhkan sementara. Hubungi dukungan resmi RosseStudio Developer untuk bantuan aktivasi ulang.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-surface)] text-[var(--text-main)]">
      {/* Desktop / Laptop / iPad Landscape Collapsible Left Sidebar */}
      <aside
        aria-label="Sidebar Navigasi Bindexel"
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen border-r border-[var(--border-subtle)] bg-[var(--bg-card)] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-60'
        }`}
      >
        <div className="h-14 px-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => selectTab('dashboard')}
            className="flex items-center gap-2.5 min-w-0 focus:outline-none"
            aria-label="Kembali ke Dashboard Analitik"
          >
            <BrandLogo
              size={30}
              variant={workspace.profile.customAppIcon}
              primaryColor="var(--primary)"
            />
            {!sidebarCollapsed && (
              <span className="font-editorial text-lg font-bold tracking-tight whitespace-nowrap truncate">
                Bindexel
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav aria-label="Navigasi Utama" className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between'
                } ${
                  active
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.id === 'calendar' && enabledAlarmsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--primary)] text-white text-[10px] font-mono-num">
                    {enabledAlarmsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Workspace Tagline */}
        {!sidebarCollapsed && (
          <div className="p-3 border-t border-[var(--border-subtle)]">
            <div className="p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <p className="text-[11px] font-semibold text-[var(--primary)]">Bindexel Cloud Sync</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5 truncate">
                {authUser ? authUser.email : 'Mode Tamu Lokal'}
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 md:pb-8">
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

        {/* Top Bar (<= 56px height) */}
        <header className="sticky top-0 z-30 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/92 backdrop-blur-md">
          <div className="max-w-[1400px] mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
            {/* Mobile/Tablet Brand vs Desktop Section Heading */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => selectTab('dashboard')}
                className="lg:hidden flex items-center gap-2 shrink-0 focus:outline-none"
                aria-label="Kembali ke Dashboard Analitik"
              >
                <BrandLogo
                  size={30}
                  variant={workspace.profile.customAppIcon}
                  primaryColor="var(--primary)"
                />
                <span className="font-editorial text-lg font-bold tracking-tight whitespace-nowrap">
                  Bindexel
                </span>
              </button>

              <div className="hidden lg:flex items-center gap-3 min-w-0">
                <span className="text-sm font-semibold truncate">{activeNavMeta.label}</span>
                <span className="text-xs text-[var(--text-muted)] font-mono-num">
                  {liveTodayKey}
                </span>
              </div>
            </div>

            {/* Right Controls: Streak, Coins, Light/Dark, Boss Key & Auth */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => selectTab('leagues_shop')}
                title={`${flame.tierName} · ${flame.label} · ${trialStatus.remainingLabel}`}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono-num font-semibold whitespace-nowrap shrink-0"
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
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-mono-num font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{workspace.profile.sparkCoins}</span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateProfile({darkMode: !workspace.profile.darkMode})}
                aria-label="Ganti tema terang atau gelap"
                title={workspace.profile.darkMode ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
                className="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] shrink-0"
              >
                {workspace.profile.darkMode ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setBossBlurred((b) => !b)}
                aria-label="Boss Key Quick Blur (Esc 2x)"
                title="Boss Key Quick Blur (Tekan Esc 2x)"
                className={`p-2 rounded-lg border transition-colors shrink-0 ${
                  bossBlurred
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {bossBlurred ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              {authUser ? (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  title={`Masuk sebagai ${authUser.email} — Klik untuk keluar`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {workspace.profile.nickname}
                  </span>
                  <LogOut className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Masuk Google</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Tablet / iPad Portrait Secondary Horizontal Nav (md to lg) */}
        <div className="hidden md:flex lg:hidden border-b border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 gap-1 items-center justify-between overflow-x-auto">
          <div className="flex items-center gap-0.5">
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
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11.5px] font-medium whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                      : 'text-[var(--text-muted)]'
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
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Google Account Cloud Onboarding Strip when Guest */}
          {!authUser && !dismissedAuthBanner && (
            <div className="rounded-2xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs">
                <UserCheck className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <strong>Mode Tamu (Ruang Kosong):</strong> Masuk dengan akun Google untuk mengisi, menyimpan &amp; menyinkronkan jurnal, kalender, alarm, dan tracker milikmu secara otomatis di Cloud.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" /> Masuk Google
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedAuthBanner(true)}
                  aria-label="Tutup banner masuk Google"
                  className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* On This Day Memory Card */}
          {memoryPage && activeTab === 'dashboard' && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--primary-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                  className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-medium whitespace-nowrap"
                >
                  Baca di Scrapbook
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedMemory(true)}
                  aria-label="Tutup kartu kenangan"
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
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
                  onJumpToCalendarAlarm={handleJumpToCalendarAlarm}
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
                />
              )}

              {activeTab === 'spiritual' && (
                <SpiritualHub
                  workspace={workspace}
                  selectedDate={selectedDate}
                  onUpdateProfile={handleUpdateProfile}
                  onUpdateLog={handleUpdateLog}
                  onSetCustomRituals={handleSetCustomRituals}
                  onSetTilawahEntries={handleSetTilawahEntries}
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

              {activeTab === 'settings' && (
                <SettingsAndExtras
                  workspace={workspace}
                  onUpdateProfile={handleUpdateProfile}
                  onMarkInboxRead={handleMarkInboxRead}
                  onDeleteInboxMsg={handleDeleteInboxMsg}
                  onClearInbox={handleClearInbox}
                  onResetWorkspace={handleResetWorkspace}
                  onNotify={showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile 5-Item Ergonomic Bottom Tab Bar (56px height, >=44px touch targets) */}
      <nav
        aria-label="Navigasi Seluler"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md grid grid-cols-5"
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
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
            mobileMenuOpen || isMobileDrawerTab
              ? 'text-[var(--primary)] font-semibold'
              : 'text-[var(--text-muted)]'
          }`}
        >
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
              className="relative z-10 rounded-t-3xl bg-[var(--bg-card)] border-t border-[var(--border-subtle)] p-5 pb-8 space-y-4 shadow-2xl"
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
                  className="p-2 rounded-xl border border-[var(--border-subtle)]"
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
                      className={`min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold text-left ${
                        active
                          ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[var(--primary)] shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleUpdateProfile({darkMode: !workspace.profile.darkMode})}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium"
                >
                  {workspace.profile.darkMode ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                  <span>{workspace.profile.darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
                </button>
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

      {/* 7-Day Free Trial Expired Paywall */}
      {trialStatus.isExpired && authUser && (
        <PaywallModal
          profile={workspace.profile}
          systemConfig={workspace.systemConfig}
          isCloudSignedIn={Boolean(authUser)}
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
