'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CustomQuestion, Deck, QuizHistoryItem, QuizMode, UserProfile, VocabWord } from '@/types/vocu';
import { INITIAL_DECKS } from '@/lib/seedData';
import { loadFromFirestore, saveToFirestore, subscribeToFirestore } from '@/lib/firestoreSync';

const DECKS_KEY = 'vocu_fr_decks_v2';
const HISTORY_KEY = 'vocu_fr_history_v2';
const PROFILE_KEY = 'vocu_fr_profile_v2';
const QUESTIONS_KEY = 'vocu_fr_questions_v1';
const SYNC_ID_KEY = 'vocu_fr_sync_id_v1';

interface VocuContextValue {
  decks: Deck[];
  history: QuizHistoryItem[];
  profile: UserProfile;
  customQuestions: CustomQuestion[];
  syncId: string;
  allWords: (VocabWord & { deckId: string; deckName: string })[];
  speakFrench: (text: string) => void;
  addDeck: (name: string, description: string) => void;
  addWord: (deckId: string, word: Omit<VocabWord, 'id' | 'correct' | 'wrong' | 'lastReviewed'>) => void;
  importWords: (deckId: string, words: Omit<VocabWord, 'id' | 'correct' | 'wrong' | 'lastReviewed'>[]) => void;
  deleteWord: (deckId: string, wordId: string) => void;
  recordQuizResult: (word: VocabWord, mode: QuizMode, isCorrect: boolean) => void;
  addCustomQuestion: (q: Omit<CustomQuestion, 'id' | 'correct' | 'wrong' | 'lastReviewed'>) => void;
  importCustomQuestions: (qs: Omit<CustomQuestion, 'id' | 'correct' | 'wrong' | 'lastReviewed'>[]) => void;
  deleteCustomQuestion: (id: string) => void;
  recordCustomQuestionResult: (id: string, isCorrect: boolean) => void;
  updateProfile: (profile: UserProfile) => void;
  clearHistory: () => void;
  syncToCloud: (customSyncId?: string) => Promise<boolean>;
  loadFromCloud: (customSyncId?: string) => Promise<boolean>;
}

const VocuContext = createContext<VocuContextValue | null>(null);

export function VocuProvider({ children }: { children: React.ReactNode }) {
  const [decks, setDecks] = useState<Deck[]>(INITIAL_DECKS);
  const [history, setHistory] = useState<QuizHistoryItem[]>([]);
  const [profile, setProfile] = useState<UserProfile>({ name: '法文學習者', dailyGoal: 20 });
  const [customQuestions, setCustomQuestions] = useState<CustomQuestion[]>([]);
  const [syncId, setSyncId] = useState<string>('default-fr-user');
  const [hydrated, setHydrated] = useState(false);

  const latestRef = useRef({ decks, history, profile, customQuestions, syncId });
  latestRef.current = { decks, history, profile, customQuestions, syncId };

  const persistToCloud = (patch: {
    decks?: Deck[];
    history?: QuizHistoryItem[];
    profile?: UserProfile;
    customQuestions?: CustomQuestion[];
  }) => {
    const cur = latestRef.current;
    const id = cur.syncId.trim();
    if (!id) return;
    void saveToFirestore(id, {
      decks: patch.decks ?? cur.decks,
      history: patch.history ?? cur.history,
      profile: patch.profile ?? cur.profile,
      customQuestions: patch.customQuestions ?? cur.customQuestions,
      updatedAt: Date.now(),
    });
  };

  useEffect(() => {
    try {
      const savedDecks = localStorage.getItem(DECKS_KEY);
      if (savedDecks) setDecks(JSON.parse(savedDecks));
      const savedHistory = localStorage.getItem(HISTORY_KEY);
      if (savedHistory) setHistory(JSON.parse(savedHistory));
      const savedProfile = localStorage.getItem(PROFILE_KEY);
      if (savedProfile) setProfile(JSON.parse(savedProfile));
      const savedQuestions = localStorage.getItem(QUESTIONS_KEY);
      if (savedQuestions) setCustomQuestions(JSON.parse(savedQuestions));
      const savedSyncId = localStorage.getItem(SYNC_ID_KEY);
      if (savedSyncId) setSyncId(savedSyncId);
    } catch {
      // ignore
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const unsubscribe = subscribeToFirestore(syncId, (cloud) => {
      if (Array.isArray(cloud.decks)) setDecks(cloud.decks);
      if (Array.isArray(cloud.history)) setHistory(cloud.history);
      if (cloud.profile) setProfile(cloud.profile);
      if (Array.isArray(cloud.customQuestions)) setCustomQuestions(cloud.customQuestions);
    });
    return () => unsubscribe();
  }, [hydrated, syncId]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
    } catch {
      // ignore
    }
  }, [decks, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(QUESTIONS_KEY, JSON.stringify(customQuestions));
    } catch {
      // ignore
    }
  }, [customQuestions, hydrated]);

  const allWords = useMemo(
    () => decks.flatMap((d) => d.words.map((w) => ({ ...w, deckId: d.id, deckName: d.name }))),
    [decks]
  );

  const speakFrench = (text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'fr-FR';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  };

  const addDeck = (name: string, description: string) => {
    const newDeck: Deck = {
      id: `deck-${Date.now()}`,
      name: name.trim(),
      description: description.trim() || '自訂法文單字集',
      words: [],
    };
    const nextDecks = [...latestRef.current.decks, newDeck];
    setDecks(nextDecks);
    persistToCloud({ decks: nextDecks });
  };

  const addWord = (
    deckId: string,
    word: Omit<VocabWord, 'id' | 'correct' | 'wrong' | 'lastReviewed'>
  ) => {
    const item: VocabWord = {
      ...word,
      id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      correct: 0,
      wrong: 0,
      lastReviewed: null,
    };
    const nextDecks = latestRef.current.decks.map((d) =>
      d.id === deckId ? { ...d, words: [item, ...d.words] } : d
    );
    setDecks(nextDecks);
    persistToCloud({ decks: nextDecks });
  };

  const importWords = (
    deckId: string,
    words: Omit<VocabWord, 'id' | 'correct' | 'wrong' | 'lastReviewed'>[]
  ) => {
    const items: VocabWord[] = words.map((w, idx) => ({
      ...w,
      id: `w-${Date.now()}-${idx}`,
      correct: 0,
      wrong: 0,
      lastReviewed: null,
    }));
    const nextDecks = latestRef.current.decks.map((d) =>
      d.id === deckId ? { ...d, words: [...items, ...d.words] } : d
    );
    setDecks(nextDecks);
    persistToCloud({ decks: nextDecks });
  };

  const deleteWord = (deckId: string, wordId: string) => {
    const nextDecks = latestRef.current.decks.map((d) =>
      d.id === deckId ? { ...d, words: d.words.filter((w) => w.id !== wordId) } : d
    );
    setDecks(nextDecks);
    persistToCloud({ decks: nextDecks });
  };

  const recordQuizResult = (word: VocabWord, mode: QuizMode, isCorrect: boolean) => {
    const now = Date.now();
    const nextDecks = latestRef.current.decks.map((d) => ({
      ...d,
      words: d.words.map((w) =>
        w.id === word.id
          ? {
              ...w,
              correct: isCorrect ? w.correct + 1 : w.correct,
              wrong: isCorrect ? w.wrong : w.wrong + 1,
              lastReviewed: now,
            }
          : w
      ),
    }));
    const nextHistory: QuizHistoryItem[] = [
      {
        id: `h-${now}-${Math.random().toString(36).slice(2, 6)}`,
        wordId: word.id,
        word: word.word,
        meaning: word.meaning,
        mode,
        isCorrect,
        timestamp: now,
      },
      ...latestRef.current.history.slice(0, 199),
    ];
    setDecks(nextDecks);
    setHistory(nextHistory);
    persistToCloud({ decks: nextDecks, history: nextHistory });
  };

  const addCustomQuestion = (
    q: Omit<CustomQuestion, 'id' | 'correct' | 'wrong' | 'lastReviewed'>
  ) => {
    const item: CustomQuestion = {
      ...q,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      correct: 0,
      wrong: 0,
      lastReviewed: null,
    };
    const nextQuestions = [item, ...latestRef.current.customQuestions];
    setCustomQuestions(nextQuestions);
    persistToCloud({ customQuestions: nextQuestions });
  };

  const importCustomQuestions = (
    qs: Omit<CustomQuestion, 'id' | 'correct' | 'wrong' | 'lastReviewed'>[]
  ) => {
    const items: CustomQuestion[] = qs.map((q, idx) => ({
      ...q,
      id: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      correct: 0,
      wrong: 0,
      lastReviewed: null,
    }));
    const nextQuestions = [...items, ...latestRef.current.customQuestions];
    setCustomQuestions(nextQuestions);
    persistToCloud({ customQuestions: nextQuestions });
  };

  const deleteCustomQuestion = (id: string) => {
    const nextQuestions = latestRef.current.customQuestions.filter((q) => q.id !== id);
    setCustomQuestions(nextQuestions);
    persistToCloud({ customQuestions: nextQuestions });
  };

  const recordCustomQuestionResult = (id: string, isCorrect: boolean) => {
    const now = Date.now();
    const nextQuestions = latestRef.current.customQuestions.map((q) =>
      q.id === id
        ? {
            ...q,
            correct: isCorrect ? q.correct + 1 : q.correct,
            wrong: isCorrect ? q.wrong : q.wrong + 1,
            lastReviewed: now,
          }
        : q
    );
    setCustomQuestions(nextQuestions);
    persistToCloud({ customQuestions: nextQuestions });
  };

  const updateProfile = (next: UserProfile) => {
    setProfile(next);
    persistToCloud({ profile: next });
  };
  const clearHistory = () => {
    setHistory([]);
    persistToCloud({ history: [] });
  };

  const syncToCloud = async (customSyncId?: string) => {
    const id = (customSyncId ?? syncId).trim();
    if (!id) return false;
    setSyncId(id);
    try {
      localStorage.setItem(SYNC_ID_KEY, id);
    } catch {
      // ignore
    }
    return saveToFirestore(id, {
      decks,
      history,
      profile,
      customQuestions,
      updatedAt: Date.now(),
    });
  };

  const loadFromCloud = async (customSyncId?: string) => {
    const id = (customSyncId ?? syncId).trim();
    if (!id) return false;
    setSyncId(id);
    try {
      localStorage.setItem(SYNC_ID_KEY, id);
    } catch {
      // ignore
    }
    const data = await loadFromFirestore(id);
    if (!data) return false;
    if (data.decks) setDecks(data.decks);
    if (data.history) setHistory(data.history);
    if (data.profile) setProfile(data.profile);
    if (Array.isArray(data.customQuestions)) setCustomQuestions(data.customQuestions);
    return true;
  };

  return (
    <VocuContext.Provider
      value={{
        decks,
        history,
        profile,
        customQuestions,
        syncId,
        allWords,
        speakFrench,
        addDeck,
        addWord,
        importWords,
        deleteWord,
        recordQuizResult,
        addCustomQuestion,
        importCustomQuestions,
        deleteCustomQuestion,
        recordCustomQuestionResult,
        updateProfile,
        clearHistory,
        syncToCloud,
        loadFromCloud,
      }}
    >
      {children}
    </VocuContext.Provider>
  );
}

export function useVocu() {
  const ctx = useContext(VocuContext);
  if (!ctx) throw new Error('useVocu must be used inside VocuProvider');
  return ctx;
}
