export type QuizMode = 'zh-to-fr' | 'fr-to-zh' | 'hint-fill' | 'cloze';

export interface VocabWord {
  id: string;
  word: string;
  ipa?: string;
  pos: string;
  meaning: string;
  example?: string;
  exampleZh?: string;
  correct: number;
  wrong: number;
  lastReviewed: number | null;
}

export interface Deck {
  id: string;
  name: string;
  description: string;
  words: VocabWord[];
}

export interface QuizHistoryItem {
  id: string;
  wordId: string;
  word: string;
  meaning: string;
  mode: QuizMode;
  isCorrect: boolean;
  timestamp: number;
}

export interface QuizQuestion {
  target: VocabWord & { deckId: string; deckName: string };
  options: (VocabWord & { deckId: string; deckName: string })[];
  mode: QuizMode;
}

export interface UserProfile {
  name: string;
  dailyGoal: number;
  autoSpeak?: boolean;
}

export interface CustomQuestion {
  id: string;
  question: string;
  options: string[];
  answer: string;
  explanation?: string;
  category?: string;
  correct: number;
  wrong: number;
  lastReviewed: number | null;
}
