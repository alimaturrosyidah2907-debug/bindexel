import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import type {
  AlarmItem,
  AppIconVariant,
  CalendarEvent,
  CustomRitual,
  DreamItem,
  FinanceBudget,
  FinanceTransaction,
  HabitCalendar,
  InboxMessage,
  JournalPage,
  LeagueEntry,
  PaymentClaim,
  SavingsGoal,
  StudyGoal,
  SystemConfig,
  TilawahEntry,
  TrackerLog,
  UserProfile,
  WorkspaceState,
} from '../types/pixelbind';
import {createEmptyWorkspaceData, OWNER_EMAIL} from '../utils/analytics';

const LOCAL_STORAGE_KEY = 'bindexel_workspace_v1';

// Track known cloud document IDs per `${uid}:${subcollection}` to satisfy
// immutable `createdAt` rules on create vs update and clean up deleted docs.
const knownCloudDocIds = new Map<string, Set<string>>();

function getKnownSet(uid: string, colName: string): Set<string> {
  const key = `${uid}:${colName}`;
  let s = knownCloudDocIds.get(key);
  if (!s) {
    s = new Set<string>();
    knownCloudDocIds.set(key, s);
  }
  return s;
}

function cleanDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function normalizeIconVariant(raw?: string): AppIconVariant {
  if (raw === 'ocean_3d' || raw === 'midnight_navy' || raw === 'classic_blue') return raw;
  if (raw === 'obsidian_crown') return 'midnight_navy';
  return 'classic_blue';
}

export function loadLocalWorkspace(): WorkspaceState {
  const empty = createEmptyWorkspaceData();
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!parsed || !parsed.profile) return empty;
    return {
      ...empty,
      ...parsed,
      profile: {
        ...empty.profile,
        ...parsed.profile,
        customAppIcon: normalizeIconVariant(parsed.profile.customAppIcon),
      },
      logs: parsed.logs || {},
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
      journalPages: Array.isArray(parsed.journalPages) ? parsed.journalPages : [],
      dreams: Array.isArray(parsed.dreams) ? parsed.dreams : [],
      studyGoals: Array.isArray(parsed.studyGoals) ? parsed.studyGoals : [],
      customRituals: Array.isArray(parsed.customRituals) ? parsed.customRituals : [],
      tilawahEntries: Array.isArray(parsed.tilawahEntries) ? parsed.tilawahEntries : [],
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      alarms: Array.isArray(parsed.alarms) ? parsed.alarms : [],
      financeTransactions: Array.isArray(parsed.financeTransactions) ? parsed.financeTransactions : [],
      financeBudgets: Array.isArray(parsed.financeBudgets) ? parsed.financeBudgets : [],
      inbox: Array.isArray(parsed.inbox) ? parsed.inbox : [],
      leagueEntries: Array.isArray(parsed.leagueEntries) ? parsed.leagueEntries : [],
      systemConfig: parsed.systemConfig || empty.systemConfig,
    };
  } catch {
    return empty;
  }
}

export function saveLocalWorkspace(state: WorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('localStorage save warning:', err);
  }
}

export function clearLocalWorkspace(): void {
  knownCloudDocIds.clear();
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch (err) {
    console.warn('localStorage clear warning:', err);
  }
}

export async function loadOrCreateCloudUser(
  uid: string,
  email: string,
  displayName: string | null
): Promise<WorkspaceState> {
  const userRef = doc(db, 'users', uid);
  const path = `users/${uid}`;
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  const isOwner = email.toLowerCase() === OWNER_EMAIL.toLowerCase();
  const baseEmpty = createEmptyWorkspaceData();

  if (!snap.exists()) {
    const cleanNick =
      (displayName || email.split('@')[0] || 'BindexelUser')
        .replace(/[^a-zA-Z0-9 _-]/g, '')
        .slice(0, 18) || 'BindexelUser';
    const safeNick = cleanNick.length >= 3 ? cleanNick : `${cleanNick}BX`;
    const newProfilePayload = {
      uid,
      email,
      role: isOwner ? 'owner' : 'user',
      isPremium: isOwner,
      firstTopupUsed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      nickname: safeNick,
      fullName: displayName || safeNick,
      birthDate: '',
      gender: 'unspecified',
      profileCompleted: false,
      mbtiType: 'INFP',
      loveLanguage: [],
      hateLanguage: [],
      temperament: '',
      intelligenceType: '',
      chronotype: '',
      stressResponse: '',
      enneagramType: '',
      journalReminderEnabled: false,
      journalReminderTime: '20:30',
      coreValues: [],
      energyLevel: 75,
      energyNote: '',
      religionMode: 'islam',
      streakCount: 0,
      longestStreak: 0,
      sparkCoins: 0,
      weeklyXP: 0,
      leagueTier: 'bronze',
      streakShields: 0,
      phoenixFeathers: 0,
      lastActiveDate: '',
      lastRewardDate: '',
      hideFromLeague: false,
      twinFlameCode: `BX-${uid.slice(0, 4).toUpperCase()}`,
      partnerCode: '',
      themePreset: 'ocean_blue',
      customHex: '#2563EB',
      darkMode: false,
      trackerPalette: 'default',
      secretPinHash: '',
      customAppIcon: 'classic_blue',
    };

    try {
      await setDoc(userRef, newProfilePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    const hydratedProfile: UserProfile = {
      ...baseEmpty.profile,
      uid,
      email,
      role: isOwner ? 'owner' : 'user',
      isPremium: isOwner,
      firstTopupUsed: false,
      createdAtMs: Date.now(),
      nickname: safeNick,
      fullName: newProfilePayload.fullName,
      twinFlameCode: newProfilePayload.twinFlameCode,
    };

    return {
      ...baseEmpty,
      profile: hydratedProfile,
    };
  }

  const data = snap.data();
  const createdMs = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
  const profile: UserProfile = {
    ...baseEmpty.profile,
    uid,
    email: data.email || email,
    role: data.role === 'owner' || isOwner ? 'owner' : 'user',
    isPremium: Boolean(data.isPremium || isOwner),
    firstTopupUsed: Boolean(data.firstTopupUsed),
    createdAtMs: createdMs,
    nickname: data.nickname || 'BindexelUser',
    fullName: data.fullName || '',
    birthDate: data.birthDate || '',
    gender: data.gender === 'female' || data.gender === 'male' ? data.gender : 'unspecified',
    profileCompleted: Boolean(data.profileCompleted),
    mbtiType: data.mbtiType || 'INFP',
    loveLanguage: Array.isArray(data.loveLanguage) ? data.loveLanguage : [],
    hateLanguage: Array.isArray(data.hateLanguage) ? data.hateLanguage : [],
    temperament: data.temperament || '',
    intelligenceType: data.intelligenceType || '',
    chronotype: data.chronotype || '',
    stressResponse: data.stressResponse || '',
    enneagramType: data.enneagramType || '',
    personalitySyncedAtMs: typeof data.personalitySyncedAtMs === 'number' ? data.personalitySyncedAtMs : undefined,
    journalReminderEnabled: Boolean(data.journalReminderEnabled),
    journalReminderTime: data.journalReminderTime || '20:30',
    coreValues: Array.isArray(data.coreValues) ? data.coreValues : [],
    energyLevel: typeof data.energyLevel === 'number' ? data.energyLevel : 75,
    energyNote: data.energyNote || '',
    religionMode: data.religionMode || 'islam',
    streakCount: typeof data.streakCount === 'number' ? data.streakCount : 0,
    longestStreak: typeof data.longestStreak === 'number' ? data.longestStreak : 0,
    sparkCoins: typeof data.sparkCoins === 'number' ? data.sparkCoins : 0,
    weeklyXP: typeof data.weeklyXP === 'number' ? data.weeklyXP : 0,
    leagueTier: data.leagueTier || 'bronze',
    streakShields: typeof data.streakShields === 'number' ? data.streakShields : 0,
    phoenixFeathers: typeof data.phoenixFeathers === 'number' ? data.phoenixFeathers : 0,
    lastActiveDate: data.lastActiveDate || '',
    lastRewardDate: data.lastRewardDate || '',
    hideFromLeague: Boolean(data.hideFromLeague),
    twinFlameCode: data.twinFlameCode || `BX-${uid.slice(0, 4).toUpperCase()}`,
    partnerCode: data.partnerCode || '',
    themePreset: data.themePreset || 'ocean_blue',
    customHex: data.customHex || '#2563EB',
    darkMode: Boolean(data.darkMode),
    trackerPalette: data.trackerPalette || 'default',
    secretPinHash: data.secretPinHash || '',
    customAppIcon: normalizeIconVariant(data.customAppIcon),
    blocked: Boolean(data.blocked),
  };

  // Fetch all user subcollections cleanly
  const [
    logsSnap,
    habitsSnap,
    savingsSnap,
    pagesSnap,
    dreamsSnap,
    studySnap,
    ritualSnap,
    tilawahSnap,
    eventsSnap,
    alarmsSnap,
    financeTxSnap,
    financeBudgetSnap,
    inboxSnap,
  ] = await Promise.all([
    getDocs(collection(db, `users/${uid}/trackerLogs`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/trackerLogs`)
    ),
    getDocs(collection(db, `users/${uid}/habits`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/habits`)
    ),
    getDocs(collection(db, `users/${uid}/savingsGoals`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/savingsGoals`)
    ),
    getDocs(collection(db, `users/${uid}/journalPages`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/journalPages`)
    ),
    getDocs(collection(db, `users/${uid}/dreams`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/dreams`)
    ),
    getDocs(collection(db, `users/${uid}/studyGoals`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/studyGoals`)
    ),
    getDocs(collection(db, `users/${uid}/customRituals`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/customRituals`)
    ),
    getDocs(collection(db, `users/${uid}/tilawahEntries`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/tilawahEntries`)
    ),
    getDocs(collection(db, `users/${uid}/calendarEvents`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/calendarEvents`)
    ),
    getDocs(collection(db, `users/${uid}/alarms`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/alarms`)
    ),
    getDocs(collection(db, `users/${uid}/financeTransactions`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/financeTransactions`)
    ),
    getDocs(collection(db, `users/${uid}/financeBudgets`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/financeBudgets`)
    ),
    getDocs(collection(db, `users/${uid}/inbox`)).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `users/${uid}/inbox`)
    ),
  ]);

  const knownLogs = getKnownSet(uid, 'trackerLogs');
  knownLogs.clear();
  const logs: Record<string, TrackerLog> = {};
  logsSnap.forEach((d) => {
    knownLogs.add(d.id);
    const val = d.data();
    const dateKey = val.date || d.id;
    logs[dateKey] = {
      ...val,
      date: dateKey,
      updatedAtMs: val.updatedAt?.toMillis ? val.updatedAt.toMillis() : Date.now(),
    } as TrackerLog;
  });

  const knownHabits = getKnownSet(uid, 'habits');
  knownHabits.clear();
  const habits: HabitCalendar[] = [];
  habitsSnap.forEach((d) => {
    knownHabits.add(d.id);
    const val = d.data();
    habits.push({
      id: d.id,
      habitName: val.habitName,
      iconEmoji: val.iconEmoji || 'sparkles',
      targetDaysPerMonth: val.targetDaysPerMonth || 25,
      completedDates: Array.isArray(val.completedDates) ? val.completedDates : [],
      deletedAt: val.deletedAt,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownSavings = getKnownSet(uid, 'savingsGoals');
  knownSavings.clear();
  const savingsGoals: SavingsGoal[] = [];
  savingsSnap.forEach((d) => {
    knownSavings.add(d.id);
    const val = d.data();
    savingsGoals.push({
      id: d.id,
      goalName: val.goalName,
      targetAmount: val.targetAmount,
      mode: val.mode || 'auto',
      durationDays: val.durationDays,
      boxes: Array.isArray(val.boxes) ? val.boxes : [],
      deletedAt: val.deletedAt,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownPages = getKnownSet(uid, 'journalPages');
  knownPages.clear();
  const journalPages: JournalPage[] = [];
  pagesSnap.forEach((d) => {
    knownPages.add(d.id);
    const val = d.data();
    journalPages.push({
      id: d.id,
      title: val.title,
      template: val.template || 'curhat',
      paperTexture: val.paperTexture || 'dotted',
      paperColor: typeof val.paperColor === 'string' ? val.paperColor : undefined,
      paperPatternColor: typeof val.paperPatternColor === 'string' ? val.paperPatternColor : undefined,
      paperPatternOpacity: typeof val.paperPatternOpacity === 'number' ? val.paperPatternOpacity : undefined,
      fontFamily: val.fontFamily || 'Caveat',
      date: val.date,
      contentText: val.contentText || '',
      hashtags: Array.isArray(val.hashtags) ? val.hashtags : [],
      konvaJson: val.konvaJson || '',
      isSecretLocked: Boolean(val.isSecretLocked),
      encryptedContent: val.encryptedContent,
      timeCapsuleUnlockDate: val.timeCapsuleUnlockDate,
      deletedAt: val.deletedAt,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
      updatedAtMs: val.updatedAt?.toMillis ? val.updatedAt.toMillis() : Date.now(),
    });
  });

  const knownDreams = getKnownSet(uid, 'dreams');
  knownDreams.clear();
  const dreams: DreamItem[] = [];
  dreamsSnap.forEach((d) => {
    knownDreams.add(d.id);
    const val = d.data();
    dreams.push({
      id: d.id,
      dreamTitle: val.dreamTitle,
      category: val.category || 'Personal',
      targetDate: val.targetDate || '',
      coverImage: val.coverImage,
      milestones: Array.isArray(val.milestones) ? val.milestones : [],
      isAnswered: Boolean(val.isAnswered),
      deletedAt: val.deletedAt,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownStudy = getKnownSet(uid, 'studyGoals');
  knownStudy.clear();
  const studyGoals: StudyGoal[] = [];
  studySnap.forEach((d) => {
    knownStudy.add(d.id);
    const val = d.data();
    studyGoals.push({
      id: d.id,
      topicName: val.topicName,
      category: val.category || 'Umum',
      targetMinutes: val.targetMinutes || 25,
      completedMinutes: val.completedMinutes || 0,
      completed: Boolean(val.completed),
      deletedAt: val.deletedAt,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownRituals = getKnownSet(uid, 'customRituals');
  knownRituals.clear();
  const customRituals: CustomRitual[] = [];
  ritualSnap.forEach((d) => {
    knownRituals.add(d.id);
    const val = d.data();
    customRituals.push({
      id: d.id,
      title: val.title,
      kind: val.kind || 'ritual',
      iconEmoji: val.iconEmoji || 'sparkles',
      frequency: val.frequency || 'Harian',
      completedDates: Array.isArray(val.completedDates) ? val.completedDates : [],
      answered: Boolean(val.answered),
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownTilawah = getKnownSet(uid, 'tilawahEntries');
  knownTilawah.clear();
  const tilawahEntries: TilawahEntry[] = [];
  tilawahSnap.forEach((d) => {
    knownTilawah.add(d.id);
    const val = d.data();
    tilawahEntries.push({
      id: d.id,
      date: val.date || '',
      surah: val.surah || 'Al-Fatihah',
      ayahStart: typeof val.ayahStart === 'number' ? val.ayahStart : 1,
      ayahEnd: typeof val.ayahEnd === 'number' ? val.ayahEnd : 7,
      juz: typeof val.juz === 'number' ? val.juz : 1,
      pages: typeof val.pages === 'number' ? val.pages : 1,
      note: val.note || undefined,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });
  tilawahEntries.sort((a, b) => b.createdAtMs - a.createdAtMs);

  const knownEvents = getKnownSet(uid, 'calendarEvents');
  knownEvents.clear();
  const calendarEvents: CalendarEvent[] = [];
  eventsSnap.forEach((d) => {
    knownEvents.add(d.id);
    const val = d.data();
    calendarEvents.push({
      id: d.id,
      title: val.title,
      date: val.date,
      time: val.time,
      note: val.note,
      category: val.category || 'reminder',
      linkedModule: val.linkedModule,
      linkedItemId: val.linkedItemId,
      linkedLabel: val.linkedLabel,
      completed: Boolean(val.completed),
      reminderMinutesBefore: val.reminderMinutesBefore,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownAlarms = getKnownSet(uid, 'alarms');
  knownAlarms.clear();
  const alarms: AlarmItem[] = [];
  alarmsSnap.forEach((d) => {
    knownAlarms.add(d.id);
    const val = d.data();
    alarms.push({
      id: d.id,
      label: val.label,
      time: val.time,
      daysOfWeek: Array.isArray(val.daysOfWeek) ? val.daysOfWeek : [],
      date: val.date,
      enabled: Boolean(val.enabled),
      soundType: val.soundType || 'chime',
      linkedModule: val.linkedModule || 'calendar',
      linkedItemId: val.linkedItemId,
      linkedLabel: val.linkedLabel,
      lastTriggeredKey: val.lastTriggeredKey,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownFinanceTx = getKnownSet(uid, 'financeTransactions');
  knownFinanceTx.clear();
  const financeTransactions: FinanceTransaction[] = [];
  financeTxSnap.forEach((d) => {
    knownFinanceTx.add(d.id);
    const val = d.data();
    financeTransactions.push({
      id: d.id,
      type: val.type === 'income' ? 'income' : 'expense',
      amount: typeof val.amount === 'number' ? val.amount : 0,
      category: val.category || 'Lainnya',
      wallet: val.wallet || 'Tunai',
      title: val.title || 'Transaksi',
      date: val.date || '',
      note: val.note,
      deletedAt: val.deletedAt,
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const knownFinanceBudgets = getKnownSet(uid, 'financeBudgets');
  knownFinanceBudgets.clear();
  const financeBudgets: FinanceBudget[] = [];
  financeBudgetSnap.forEach((d) => {
    knownFinanceBudgets.add(d.id);
    const val = d.data();
    financeBudgets.push({
      id: d.id,
      category: val.category || 'Lainnya',
      limitAmount: typeof val.limitAmount === 'number' ? val.limitAmount : 0,
      monthKey: val.monthKey || '',
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });

  const inbox: InboxMessage[] = [];
  inboxSnap.forEach((d) => {
    const val = d.data();
    inbox.push({
      id: d.id,
      title: val.title,
      body: val.body,
      type: val.type || 'system',
      read: Boolean(val.read),
      createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
    });
  });
  inbox.sort((a, b) => b.createdAtMs - a.createdAtMs);

  return {
    ...baseEmpty,
    profile,
    logs,
    habits,
    savingsGoals,
    journalPages,
    dreams,
    studyGoals,
    customRituals,
    tilawahEntries,
    calendarEvents,
    alarms,
    financeTransactions,
    financeBudgets,
    inbox,
    leagueEntries: profile.nickname
      ? [
          {
            uid,
            nickname: profile.nickname,
            mbtiType: profile.mbtiType,
            streakCount: profile.streakCount,
            weeklyXP: profile.weeklyXP,
            isSelf: true,
          },
        ]
      : [],
  };
}

export async function syncWorkspaceToCloud(uid: string, state: WorkspaceState): Promise<void> {
  const {profile} = state;
  if (!uid || uid === 'demo-user' || uid === 'guest-local') return;

  const userRef = doc(db, 'users', uid);
  const safeNick = (profile.nickname || 'BindexelUser').trim();
  const profilePatch = {
    updatedAt: serverTimestamp(),
    nickname: (safeNick.length >= 3 ? safeNick : `${safeNick}BX`).slice(0, 20),
    fullName: (profile.fullName || '').slice(0, 80),
    birthDate: (profile.birthDate || '').slice(0, 20),
    ...(profile.gender ? {gender: profile.gender} : {}),
    ...(typeof profile.profileCompleted === 'boolean' ? {profileCompleted: profile.profileCompleted} : {}),
    mbtiType: (profile.mbtiType || 'INFP').slice(0, 8),
    loveLanguage: profile.loveLanguage.slice(0, 5),
    hateLanguage: (profile.hateLanguage || []).slice(0, 8),
    temperament: (profile.temperament || '').slice(0, 24),
    intelligenceType: (profile.intelligenceType || '').slice(0, 40),
    chronotype: (profile.chronotype || '').slice(0, 64),
    stressResponse: (profile.stressResponse || '').slice(0, 64),
    enneagramType: (profile.enneagramType || '').slice(0, 64),
    ...(typeof profile.personalitySyncedAtMs === 'number' ? {personalitySyncedAtMs: profile.personalitySyncedAtMs} : {}),
    journalReminderEnabled: Boolean(profile.journalReminderEnabled),
    journalReminderTime: (profile.journalReminderTime || '20:30').slice(0, 10),
    coreValues: profile.coreValues.slice(0, 5),
    energyLevel: Math.max(0, Math.min(100, profile.energyLevel)),
    energyNote: (profile.energyNote || '').slice(0, 280),
    religionMode: profile.religionMode,
    streakCount: profile.streakCount,
    longestStreak: profile.longestStreak,
    sparkCoins: profile.sparkCoins,
    weeklyXP: profile.weeklyXP,
    streakShields: profile.streakShields,
    phoenixFeathers: profile.phoenixFeathers,
    lastActiveDate: profile.lastActiveDate,
    lastRewardDate: profile.lastRewardDate,
    hideFromLeague: profile.hideFromLeague,
    twinFlameCode: profile.twinFlameCode,
    partnerCode: profile.partnerCode,
    themePreset: profile.themePreset,
    customHex: profile.customHex,
    darkMode: profile.darkMode,
    trackerPalette: profile.trackerPalette,
    secretPinHash: profile.secretPinHash,
    customAppIcon: profile.customAppIcon,
  };

  try {
    await updateDoc(userRef, profilePatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  // Prepare batched writes across all subcollections (chunked <= 400 ops per batch)
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  // 1. Tracker Logs
  const knownLogs = getKnownSet(uid, 'trackerLogs');
  const activeLogIds = new Set<string>();
  for (const log of Object.values(state.logs)) {
    const cleanId = cleanDocId(log.date);
    if (!cleanId) continue;
    activeLogIds.add(cleanId);
    const logRef = doc(db, `users/${uid}/trackerLogs`, cleanId);
    ops.push((b) => {
      b.set(logRef, {
        uid,
        date: log.date,
        ...(log.mood !== undefined ? {mood: log.mood} : {}),
        ...(log.workout ? {workout: log.workout} : {}),
        ...(log.workoutNote !== undefined ? {workoutNote: log.workoutNote.slice(0, 200)} : {}),
        ...(log.selfCare ? {selfCare: log.selfCare} : {}),
        ...(log.anxiety ? {anxiety: log.anxiety} : {}),
        ...(log.anxietyNote !== undefined ? {anxietyNote: log.anxietyNote.slice(0, 200)} : {}),
        ...(log.sleepStart ? {sleepStart: log.sleepStart} : {}),
        ...(log.sleepEnd ? {sleepEnd: log.sleepEnd} : {}),
        ...(log.sleepHours !== undefined ? {sleepHours: log.sleepHours} : {}),
        ...(log.steps !== undefined ? {steps: log.steps} : {}),
        ...(log.affirmation !== undefined ? {affirmation: log.affirmation.slice(0, 240)} : {}),
        ...(log.veggieServes !== undefined ? {veggieServes: log.veggieServes} : {}),
        ...(log.uzurMode !== undefined ? {uzurMode: log.uzurMode} : {}),
        ...(log.spiritualCompleted ? {spiritualCompleted: log.spiritualCompleted.slice(0, 30)} : {}),
        ...(log.tilawahPages !== undefined ? {tilawahPages: log.tilawahPages} : {}),
        ...(log.tilawahSurah ? {tilawahSurah: log.tilawahSurah.slice(0, 80)} : {}),
        ...(log.tilawahAyah !== undefined ? {tilawahAyah: log.tilawahAyah} : {}),
        updatedAt: serverTimestamp(),
      });
      knownLogs.add(cleanId);
    });
  }
  for (const oldId of Array.from(knownLogs)) {
    if (!activeLogIds.has(oldId)) {
      const ref = doc(db, `users/${uid}/trackerLogs`, oldId);
      ops.push((b) => {
        b.delete(ref);
        knownLogs.delete(oldId);
      });
    }
  }

  // Helper for create-or-update + delete sync on subcollections with immutable createdAt
  const enqueueCollectionSync = <T extends {id: string}>(
    colName: string,
    items: T[],
    buildPayload: (item: T, isNew: boolean) => Record<string, unknown>
  ) => {
    const known = getKnownSet(uid, colName);
    const activeIds = new Set<string>();
    for (const item of items) {
      const id = cleanDocId(item.id);
      if (!id) continue;
      activeIds.add(id);
      const isNew = !known.has(id);
      const ref = doc(db, `users/${uid}/${colName}`, id);
      const payload = buildPayload(item, isNew);
      ops.push((b) => {
        if (isNew) {
          b.set(ref, {...payload, createdAt: serverTimestamp()});
          known.add(id);
        } else {
          b.update(ref, payload);
        }
      });
    }
    for (const oldId of Array.from(known)) {
      if (!activeIds.has(oldId)) {
        const ref = doc(db, `users/${uid}/${colName}`, oldId);
        ops.push((b) => {
          b.delete(ref);
          known.delete(oldId);
        });
      }
    }
  };

  // 2. Habits
  enqueueCollectionSync('habits', state.habits, (h, isNew) => ({
    uid,
    habitName: (h.habitName || 'Habit').slice(0, 60),
    iconEmoji: (h.iconEmoji || 'sparkles').slice(0, 12),
    targetDaysPerMonth: Math.max(1, Math.min(31, h.targetDaysPerMonth || 25)),
    completedDates: (h.completedDates || []).slice(0, 400),
    ...(h.deletedAt ? {deletedAt: h.deletedAt.slice(0, 40)} : isNew ? {} : {deletedAt: deleteField()}),
  }));

  // 3. Savings Goals
  enqueueCollectionSync('savingsGoals', state.savingsGoals, (g, isNew) => ({
    uid,
    goalName: (g.goalName || 'Tabungan').slice(0, 80),
    targetAmount: Math.max(1000, Math.min(1000000000, g.targetAmount || 10000)),
    mode: g.mode === 'manual' ? 'manual' : 'auto',
    ...(g.durationDays !== undefined ? {durationDays: Math.max(1, Math.min(366, g.durationDays))} : {}),
    boxes: (g.boxes || []).slice(0, 366),
    ...(g.deletedAt ? {deletedAt: g.deletedAt.slice(0, 40)} : isNew ? {} : {deletedAt: deleteField()}),
  }));

  // 4. Journal Pages
  enqueueCollectionSync('journalPages', state.journalPages, (p, isNew) => ({
    uid,
    title: (p.title || 'Tanpa Judul').slice(0, 140),
    template: p.template || 'curhat',
    paperTexture: p.paperTexture || 'dotted',
    ...(p.paperColor ? {paperColor: p.paperColor.slice(0, 24)} : {}),
    ...(p.paperPatternColor ? {paperPatternColor: p.paperPatternColor.slice(0, 24)} : {}),
    ...(typeof p.paperPatternOpacity === 'number' ? {paperPatternOpacity: Math.max(0, Math.min(1, p.paperPatternOpacity))} : {}),
    fontFamily: (p.fontFamily || 'Caveat').slice(0, 40),
    date: (p.date || '').slice(0, 20),
    contentText: (p.contentText || '').slice(0, 15000),
    hashtags: (p.hashtags || []).slice(0, 20),
    konvaJson: (p.konvaJson || '').slice(0, 250000),
    isSecretLocked: Boolean(p.isSecretLocked),
    ...(p.encryptedContent ? {encryptedContent: p.encryptedContent.slice(0, 30000)} : isNew ? {} : {encryptedContent: deleteField()}),
    ...(p.timeCapsuleUnlockDate ? {timeCapsuleUnlockDate: p.timeCapsuleUnlockDate.slice(0, 20)} : isNew ? {} : {timeCapsuleUnlockDate: deleteField()}),
    ...(p.deletedAt ? {deletedAt: p.deletedAt.slice(0, 40)} : isNew ? {} : {deletedAt: deleteField()}),
    updatedAt: serverTimestamp(),
  }));

  // 5. Dreams
  enqueueCollectionSync('dreams', state.dreams, (d, isNew) => ({
    uid,
    dreamTitle: (d.dreamTitle || 'Impian').slice(0, 100),
    category: d.category || 'Personal',
    ...(d.targetDate ? {targetDate: d.targetDate.slice(0, 20)} : isNew ? {} : {targetDate: deleteField()}),
    ...(d.coverImage ? {coverImage: d.coverImage.slice(0, 220000)} : isNew ? {} : {coverImage: deleteField()}),
    milestones: (d.milestones || []).slice(0, 30),
    isAnswered: Boolean(d.isAnswered),
    ...(d.deletedAt ? {deletedAt: d.deletedAt.slice(0, 40)} : isNew ? {} : {deletedAt: deleteField()}),
  }));

  // 6. Study Goals
  enqueueCollectionSync('studyGoals', state.studyGoals, (s, isNew) => ({
    uid,
    topicName: (s.topicName || 'Target Belajar').slice(0, 100),
    category: (s.category || 'Umum').slice(0, 40),
    targetMinutes: Math.max(5, Math.min(10000, s.targetMinutes || 25)),
    completedMinutes: Math.max(0, Math.min(10000, s.completedMinutes || 0)),
    completed: Boolean(s.completed),
    ...(s.deletedAt ? {deletedAt: s.deletedAt.slice(0, 40)} : isNew ? {} : {deletedAt: deleteField()}),
  }));

  // 7. Custom Rituals
  enqueueCollectionSync('customRituals', state.customRituals, (r) => ({
    uid,
    title: (r.title || 'Ritual').slice(0, 100),
    kind: r.kind === 'prayer' ? 'prayer' : 'ritual',
    iconEmoji: (r.iconEmoji || 'sparkles').slice(0, 12),
    frequency: (r.frequency || 'Harian').slice(0, 40),
    completedDates: (r.completedDates || []).slice(0, 400),
    answered: Boolean(r.answered),
  }));

  // 7b. Tilawah Entries
  enqueueCollectionSync('tilawahEntries', state.tilawahEntries || [], (t, isNew) => ({
    uid,
    date: (t.date || '').slice(0, 20),
    surah: (t.surah || 'Al-Fatihah').slice(0, 80),
    ayahStart: Math.max(1, Math.min(300, Math.round(t.ayahStart || 1))),
    ayahEnd: Math.max(1, Math.min(300, Math.round(t.ayahEnd || 1))),
    juz: Math.max(1, Math.min(30, Math.round(t.juz || 1))),
    pages: Math.max(1, Math.min(604, Math.round(t.pages || 1))),
    ...(t.note ? {note: t.note.slice(0, 240)} : isNew ? {} : {note: deleteField()}),
  }));

  // 8. Calendar Events
  enqueueCollectionSync('calendarEvents', state.calendarEvents, (ev, isNew) => ({
    uid,
    title: (ev.title || 'Pengingat').slice(0, 120),
    date: (ev.date || '').slice(0, 20),
    ...(ev.time ? {time: ev.time.slice(0, 10)} : isNew ? {} : {time: deleteField()}),
    ...(ev.note ? {note: ev.note.slice(0, 300)} : isNew ? {} : {note: deleteField()}),
    category: ev.category || 'reminder',
    ...(ev.linkedModule ? {linkedModule: ev.linkedModule.slice(0, 32)} : isNew ? {} : {linkedModule: deleteField()}),
    ...(ev.linkedItemId ? {linkedItemId: ev.linkedItemId.slice(0, 128)} : isNew ? {} : {linkedItemId: deleteField()}),
    ...(ev.linkedLabel ? {linkedLabel: ev.linkedLabel.slice(0, 120)} : isNew ? {} : {linkedLabel: deleteField()}),
    completed: Boolean(ev.completed),
    ...(ev.reminderMinutesBefore !== undefined ? {reminderMinutesBefore: Math.max(0, Math.min(1440, ev.reminderMinutesBefore))} : isNew ? {} : {reminderMinutesBefore: deleteField()}),
  }));

  // 9. Alarms
  enqueueCollectionSync('alarms', state.alarms, (a, isNew) => ({
    uid,
    label: (a.label || 'Alarm').slice(0, 100),
    time: (a.time || '07:00').slice(0, 10),
    daysOfWeek: (a.daysOfWeek || []).slice(0, 7),
    ...(a.date ? {date: a.date.slice(0, 20)} : isNew ? {} : {date: deleteField()}),
    enabled: Boolean(a.enabled),
    soundType: a.soundType || 'chime',
    linkedModule: (a.linkedModule || 'calendar').slice(0, 32),
    ...(a.linkedItemId ? {linkedItemId: a.linkedItemId.slice(0, 128)} : isNew ? {} : {linkedItemId: deleteField()}),
    ...(a.linkedLabel ? {linkedLabel: a.linkedLabel.slice(0, 120)} : isNew ? {} : {linkedLabel: deleteField()}),
    ...(a.lastTriggeredKey ? {lastTriggeredKey: a.lastTriggeredKey.slice(0, 30)} : isNew ? {} : {lastTriggeredKey: deleteField()}),
  }));

  // 10. Finance Transactions
  enqueueCollectionSync('financeTransactions', state.financeTransactions || [], (tx, isNew) => ({
    uid,
    type: tx.type === 'income' ? 'income' : 'expense',
    amount: Math.max(1, Math.min(100000000000, Math.round(tx.amount || 1))),
    category: (tx.category || 'Lainnya').slice(0, 60),
    wallet: (tx.wallet || 'Tunai').slice(0, 40),
    title: (tx.title || 'Transaksi').slice(0, 120),
    date: (tx.date || '').slice(0, 20),
    ...(tx.note ? {note: tx.note.slice(0, 300)} : isNew ? {} : {note: deleteField()}),
    ...(tx.deletedAt ? {deletedAt: tx.deletedAt.slice(0, 40)} : isNew ? {} : {deletedAt: deleteField()}),
  }));

  // 11. Finance Budgets
  enqueueCollectionSync('financeBudgets', state.financeBudgets || [], (b) => ({
    uid,
    category: (b.category || 'Lainnya').slice(0, 60),
    limitAmount: Math.max(1, Math.min(100000000000, Math.round(b.limitAmount || 1))),
    monthKey: (b.monthKey || '').slice(0, 20),
  }));

  // Commit in chunks of 400
  for (let i = 0; i < ops.length; i += 400) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + 400);
    slice.forEach((fn) => fn(batch));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }
}

export async function markInboxReadCloud(uid: string, msgId: string): Promise<void> {
  if (!uid || uid === 'demo-user' || uid === 'guest-local') return;
  const cleanId = cleanDocId(msgId);
  if (!cleanId) return;
  try {
    await updateDoc(doc(db, `users/${uid}/inbox`, cleanId), {read: true});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/inbox/${cleanId}`);
  }
}

export async function deleteInboxMsgCloud(uid: string, msgId: string): Promise<void> {
  if (!uid || uid === 'demo-user' || uid === 'guest-local') return;
  const cleanId = cleanDocId(msgId);
  if (!cleanId) return;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, `users/${uid}/inbox`, cleanId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/inbox/${cleanId}`);
  }
}

export async function submitPaymentClaim(
  claim: Omit<PaymentClaim, 'id' | 'status' | 'createdAtMs'>
): Promise<string> {
  const claimId = `claim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ref = doc(db, 'paymentClaims', claimId);
  try {
    await setDoc(ref, {
      ...claim,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    return claimId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `paymentClaims/${claimId}`);
  }
}

export function subscribeSystemConfig(onConfig: (cfg: SystemConfig) => void): () => void {
  const ref = doc(db, 'system_config', 'app');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        onConfig({
          qrisImageUrl: d.qrisImageUrl || '',
          whatsappAdmin: d.whatsappAdmin || '6281234567890',
          premiumPriceRp: typeof d.premiumPriceRp === 'number' ? d.premiumPriceRp : 49000,
          globalAnnouncement: d.globalAnnouncement || '',
          maintenanceMode: Boolean(d.maintenanceMode),
        });
      }
    },
    (err) => {
      console.warn('system_config listener warning:', err);
    }
  );
}

export function subscribeUserInbox(uid: string, onMsgs: (msgs: InboxMessage[]) => void): () => void {
  const colRef = collection(db, `users/${uid}/inbox`);
  return onSnapshot(
    colRef,
    (snap) => {
      const list: InboxMessage[] = [];
      snap.forEach((d) => {
        const val = d.data();
        list.push({
          id: d.id,
          title: val.title,
          body: val.body,
          type: val.type || 'system',
          read: Boolean(val.read),
          createdAtMs: val.createdAt?.toMillis ? val.createdAt.toMillis() : Date.now(),
        });
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onMsgs(list);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/inbox`);
    }
  );
}

export type {LeagueEntry};
