import { WordSet, WordItem, PracticeLog, QuizItem, UserSettings } from '@/types/vocu';

export const TAG_COLORS = [
  { name: '薄荷綠', hex: '#7CE3B3', key: 'mint' },
  { name: '粉紅', hex: '#F472B6', key: 'pink' },
  { name: '橘黃', hex: '#FBBF24', key: 'amber' },
  { name: '天藍', hex: '#60A5FA', key: 'blue' },
  { name: '薰衣草紫', hex: '#A78BFA', key: 'purple' },
] as const;

export const SET_ICONS = [
  { key: 'book', label: '書本' },
  { key: 'graduation-cap', label: '學士帽' },
  { key: 'briefcase', label: '公事包' },
  { key: 'bookmark', label: '書籤' },
  { key: 'plane', label: '飛機' },
  { key: 'credit-card', label: '卡片' },
] as const;

export const INITIAL_USER_SETTINGS: UserSettings = {
  userName: 'Alex Chen',
  userEmail: 'alex.chen@vocu.fr',
  avatarText: 'AC',
  syncEnabled: true,
  lastSyncedAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
  dailyGoal: 20,
  weaknessMultiplier: 3,
  cooldownThreshold: 15,
  mcpServerUrl: '',
  mcpApiKey: '',
  mcpConnectedAgent: '',
};

export const INITIAL_WORD_SETS: WordSet[] = [
  {
    id: 'set-fr-core',
    title: '法文日常・高頻核心字彙',
    color: '#7CE3B3',
    icon: 'graduation-cap',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString(),
  },
  {
    id: 'set-fr-travel',
    title: '巴黎旅遊與生活會話',
    color: '#60A5FA',
    icon: 'plane',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
  },
];

const tMinusHours = (hrs: number) => new Date(Date.now() - 1000 * 60 * 60 * hrs).toISOString();

export const INITIAL_WORDS: WordItem[] = [
  {
    id: 'fr-1',
    setId: 'set-fr-core',
    term: 'bonjour',
    pos: 'interj.',
    definition: '你好；早安',
    wrongCount: 0,
    consecutiveCorrect: 1,
    lastSeenAt: tMinusHours(2),
  },
  {
    id: 'fr-2',
    setId: 'set-fr-core',
    term: 'merci beaucoup',
    pos: 'phr.',
    definition: '非常感謝',
    wrongCount: 0,
    consecutiveCorrect: 1,
    lastSeenAt: tMinusHours(4),
  },
  {
    id: 'fr-3',
    setId: 'set-fr-core',
    term: 'cependant',
    pos: 'adv.',
    definition: '然而；不過',
    wrongCount: 1,
    consecutiveCorrect: 0,
    lastSeenAt: tMinusHours(3),
  },
  {
    id: 'fr-4',
    setId: 'set-fr-core',
    term: 'améliorer',
    pos: 'v.',
    definition: '改善；提升',
    wrongCount: 0,
    consecutiveCorrect: 0,
    lastSeenAt: null,
  },
  {
    id: 'fr-5',
    setId: 'set-fr-travel',
    term: 'la gare',
    pos: 'n.f.',
    definition: '火車站',
    wrongCount: 0,
    consecutiveCorrect: 0,
    lastSeenAt: null,
  },
  {
    id: 'fr-6',
    setId: 'set-fr-travel',
    term: "l'addition",
    pos: 'n.f.',
    definition: '帳單',
    wrongCount: 0,
    consecutiveCorrect: 0,
    lastSeenAt: null,
  },
];

export const INITIAL_PRACTICE_LOGS: PracticeLog[] = [];

export const INITIAL_QUIZ_BANK: QuizItem[] = [];
