export type ReligionMode =
  | 'islam'
  | 'kristen'
  | 'katolik'
  | 'hindu'
  | 'buddha'
  | 'konghucu'
  | 'universal';

export type LeagueTier =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'emerald'
  | 'sapphire'
  | 'pearl'
  | 'obsidian';

export type ThemePresetId =
  | 'ocean_blue'
  | 'pink_rose'
  | 'crimson_red'
  | 'royal_purple'
  | 'sunset_orange'
  | 'emerald_green'
  | 'warm_amber'
  | 'dark_burgundy'
  | 'monochrome'
  | 'custom';

export type TrackerPaletteId = 'default' | 'lavender' | 'matcha' | 'caramel' | 'midnight';

export type MainTabId =
  | 'dashboard'
  | 'calendar'
  | 'trackers'
  | 'finance'
  | 'scrapbook'
  | 'spiritual'
  | 'self_discovery'
  | 'leagues_shop'
  | 'settings';

export type LinkedModuleId =
  | 'dashboard'
  | 'calendar'
  | 'trackers'
  | 'finance'
  | 'scrapbook'
  | 'spiritual'
  | 'self_discovery';

export type AppIconVariant = 'classic_blue' | 'ocean_3d' | 'midnight_navy';

export type PaperTexture = 'dotted' | 'grid' | 'lined' | 'plain';
export type JournalTemplate = 'curhat' | 'gratitude' | 'todo' | 'weekly' | 'blank';
export type WorkoutLevel = 'intense' | 'normal' | 'light' | 'rest';
export type SelfCareLevel = 'everything' | 'hair' | 'normal' | 'skip';
export type AnxietyLevel = 'none' | 'low' | 'medium' | 'high';
export type MoodShape = 'pumpkin' | 'cloud' | 'star' | 'cat';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  note?: string;
  category: 'reminder' | 'habit' | 'study' | 'spiritual' | 'dream' | 'savings';
  linkedModule?: LinkedModuleId;
  linkedItemId?: string;
  linkedLabel?: string;
  completed: boolean;
  reminderMinutesBefore?: number;
  createdAtMs: number;
}

export type AlarmSoundType = 'chime' | 'bell' | 'digital';

export interface AlarmItem {
  id: string;
  label: string;
  time: string; // HH:MM
  daysOfWeek: number[]; // 0=Min .. 6=Sab; empty = sekali / setiap hari saat tanggal cocok
  date?: string; // YYYY-MM-DD opsional untuk alarm satu kali
  enabled: boolean;
  soundType: AlarmSoundType;
  linkedModule: LinkedModuleId;
  linkedItemId?: string;
  linkedLabel?: string;
  lastTriggeredKey?: string; // YYYY-MM-DD HH:MM untuk mencegah bunyi berulang di menit sama
  createdAtMs: number;
}

export interface FinanceTransaction {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  wallet: string;
  title: string;
  date: string; // YYYY-MM-DD
  note?: string;
  deletedAt?: string;
  createdAtMs: number;
}

export interface FinanceBudget {
  id: string;
  category: string;
  limitAmount: number;
  monthKey: string; // YYYY-MM
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  role: 'user' | 'owner';
  isPremium: boolean;
  firstTopupUsed: boolean;
  createdAtMs: number;
  nickname: string;
  fullName: string;
  birthDate: string;
  mbtiType: string;
  loveLanguage: string[];
  hateLanguage?: string[];
  temperament?: string;
  intelligenceType?: string;
  chronotype?: string;
  stressResponse?: string;
  enneagramType?: string;
  personalitySyncedAtMs?: number;
  journalReminderEnabled?: boolean;
  journalReminderTime?: string;
  coreValues: string[];
  energyLevel: number;
  energyNote: string;
  religionMode: ReligionMode;
  streakCount: number;
  longestStreak: number;
  sparkCoins: number;
  weeklyXP: number;
  leagueTier: LeagueTier;
  streakShields: number;
  phoenixFeathers: number;
  lastActiveDate: string;
  lastRewardDate: string;
  hideFromLeague: boolean;
  twinFlameCode: string;
  partnerCode: string;
  themePreset: ThemePresetId;
  customHex: string;
  darkMode: boolean;
  trackerPalette: TrackerPaletteId;
  secretPinHash: string;
  unlockedStickers: string[];
  unlockedPapers: string[];
  customAppIcon: AppIconVariant;
  wagerActive?: {
    startDate: string;
    targetDays: number;
    stakeCoins: number;
    daysCompleted: number;
  } | null;
  blocked?: boolean;
}

export interface TrackerLog {
  date: string; // YYYY-MM-DD
  mood?: number; // 1..5
  workout?: WorkoutLevel;
  workoutNote?: string;
  selfCare?: SelfCareLevel;
  anxiety?: AnxietyLevel;
  anxietyNote?: string;
  sleepStart?: string; // HH:MM
  sleepEnd?: string; // HH:MM
  sleepHours?: number;
  steps?: number; // 1000..20000+
  affirmation?: string;
  veggieServes?: number; // 0..6
  uzurMode?: boolean;
  spiritualCompleted?: string[];
  tilawahPages?: number;
  tilawahSurah?: string;
  tilawahAyah?: number;
  updatedAtMs?: number;
}

export interface HabitCalendar {
  id: string;
  habitName: string;
  iconEmoji: string;
  targetDaysPerMonth: number;
  completedDates: string[]; // YYYY-MM-DD
  deletedAt?: string;
  createdAtMs: number;
}

export interface SavingsBox {
  id: string;
  amount: number;
  checked: boolean;
  checkedAt?: string;
}

export interface SavingsGoal {
  id: string;
  goalName: string;
  targetAmount: number;
  mode: 'manual' | 'auto';
  durationDays?: number;
  boxes: SavingsBox[];
  deletedAt?: string;
  createdAtMs: number;
}

export interface JournalPage {
  id: string;
  title: string;
  template: JournalTemplate;
  paperTexture: PaperTexture;
  fontFamily: 'Caveat' | 'Patrick Hand' | 'Playfair Display' | 'Plus Jakarta Sans';
  date: string; // YYYY-MM-DD
  contentText: string;
  hashtags: string[];
  konvaJson: string;
  isSecretLocked: boolean;
  encryptedContent?: string;
  timeCapsuleUnlockDate?: string;
  deletedAt?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DreamMilestone {
  id: string;
  text: string;
  done: boolean;
}

export interface DreamItem {
  id: string;
  dreamTitle: string;
  category: 'Karir' | 'Pendidikan' | 'Finansial' | 'Spiritual' | 'Personal';
  targetDate: string;
  coverImage?: string;
  milestones: DreamMilestone[];
  isAnswered: boolean;
  deletedAt?: string;
  createdAtMs: number;
}

export interface StudyGoal {
  id: string;
  topicName: string;
  category: string;
  targetMinutes: number;
  completedMinutes: number;
  completed: boolean;
  deletedAt?: string;
  createdAtMs: number;
}

export interface CustomRitual {
  id: string;
  title: string;
  kind: 'ritual' | 'prayer';
  iconEmoji: string;
  frequency: string;
  completedDates: string[];
  answered?: boolean;
  createdAtMs: number;
}

export interface TilawahEntry {
  id: string;
  date: string; // YYYY-MM-DD
  surah: string;
  ayahStart: number;
  ayahEnd: number;
  juz?: number;
  pages: number;
  note?: string;
  createdAtMs: number;
}

export interface InboxMessage {
  id: string;
  title: string;
  body: string;
  type: 'receipt' | 'milestone' | 'league' | 'system';
  read: boolean;
  createdAtMs: number;
}

export interface PaymentClaim {
  id: string;
  uid: string;
  userEmail: string;
  claimType: 'premium' | 'topup';
  packageId: string;
  amountRp: number;
  coinsAmount?: number;
  senderName: string;
  transferTime: string;
  proofNote: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAtMs: number;
}

export interface LeagueEntry {
  uid: string;
  nickname: string;
  mbtiType: string;
  streakCount: number;
  weeklyXP: number;
  isSelf?: boolean;
}

export interface SystemConfig {
  qrisImageUrl: string;
  whatsappAdmin: string;
  premiumPriceRp: number;
  globalAnnouncement: string;
  maintenanceMode: boolean;
}

export interface WorkspaceState {
  profile: UserProfile;
  logs: Record<string, TrackerLog>;
  habits: HabitCalendar[];
  savingsGoals: SavingsGoal[];
  journalPages: JournalPage[];
  dreams: DreamItem[];
  studyGoals: StudyGoal[];
  customRituals: CustomRitual[];
  tilawahEntries: TilawahEntry[];
  calendarEvents: CalendarEvent[];
  alarms: AlarmItem[];
  financeTransactions: FinanceTransaction[];
  financeBudgets: FinanceBudget[];
  inbox: InboxMessage[];
  leagueEntries: LeagueEntry[];
  systemConfig: SystemConfig;
}
