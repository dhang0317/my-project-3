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

export type CloudStatus = 'loading' | 'synced' | 'saving' | 'error';

interface VocuContextValue {
  decks: Deck[];
  history: QuizHistoryItem[];
  profile: UserProfile;
  customQuestions: CustomQuestion[];
  syncId: string;
  cloudStatus: CloudStatus;
  allWords: (VocabWord & { deckId: string; deckName: string })[];
  speakFrench: (text: string) => void;
  addDeck: (name: string, description: string) => void;
  togglePinDeck: (deckId: string) => void;
  toggleArchiveDeck: (deckId: string) => void;
  reorderDecks: (fromId: string, toId: string) => void;
  splitDeck: (deckId: string, chunkSize: number) => number;
  deduplicateWords: (deckId?: string) => number;
  exportJson: (deckId?: string) => void;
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
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>('loading');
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
    setCloudStatus('saving');
    void saveToFirestore(id, {
      decks: patch.decks ?? cur.decks,
      history: patch.history ?? cur.history,
      profile: patch.profile ?? cur.profile,
      customQuestions: patch.customQuestions ?? cur.customQuestions,
      updatedAt: Date.now(),
    }).then((ok) => {
      setCloudStatus(ok ? 'synced' : 'error');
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
    setCloudStatus('loading');
    const unsubscribe = subscribeToFirestore(
      syncId,
      (cloud) => {
        if (Array.isArray(cloud.decks)) setDecks(cloud.decks);
        if (Array.isArray(cloud.history)) setHistory(cloud.history);
        if (cloud.profile) setProfile(cloud.profile);
        if (Array.isArray(cloud.customQuestions)) setCustomQuestions(cloud.customQuestions);
      },
      (status) => {
        setCloudStatus(status);
      }
    );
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

  const togglePinDeck = (deckId: string) => {
    const nextDecks = latestRef.current.decks.map((d) =>
      d.id === deckId ? { ...d, pinned: !d.pinned } : d
    );
    setDecks(nextDecks);
    persistToCloud({ decks: nextDecks });
  };

  const toggleArchiveDeck = (deckId: string) => {
    const nextDecks = latestRef.current.decks.map((d) =>
      d.id === deckId ? { ...d, belowDivider: !d.belowDivider } : d
    );
    setDecks(nextDecks);
    persistToCloud({ decks: nextDecks });
  };

  const reorderDecks = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const list = [...latestRef.current.decks];
    const fromIdx = list.findIndex((d) => d.id === fromId);
    const toIdx = list.findIndex((d) => d.id === toId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setDecks(list);
    persistToCloud({ decks: list });
  };

  const splitDeck = (deckId: string, chunkSize: number): number => {
    const size = Math.max(5, Math.floor(chunkSize));
    const list = [...latestRef.current.decks];
    const idx = list.findIndex((d) => d.id === deckId);
    if (idx === -1) return 0;
    const target = list[idx];
    if (target.words.length <= size) return 0;

    const totalParts = Math.ceil(target.words.length / size);
    const now = Date.now();
    const subDecks: Deck[] = [];
    for (let i = 0; i < totalParts; i++) {
      const slice = target.words.slice(i * size, (i + 1) * size);
      subDecks.push({
        id: `${target.id}-p${i + 1}-${now}`,
        name: `${target.name} (${i + 1}/${totalParts})`,
        description: target.description,
        words: slice,
        pinned: target.pinned,
      });
    }
    list.splice(idx, 1, ...subDecks);
    setDecks(list);
    persistToCloud({ decks: list });
    return subDecks.length;
  };

  const deduplicateWords = (deckId?: string): number => {
    let removed = 0;
    const dedupeList = (words: VocabWord[]) => {
      const map = new Map<string, VocabWord>();
      for (const w of words) {
        const key = w.word.trim().toLowerCase();
        if (!key) continue;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, w);
        } else {
          removed++;
          const existingScore = existing.correct + existing.wrong;
          const currentScore = w.correct + w.wrong;
          if (currentScore > existingScore) {
            map.set(key, w);
          }
        }
      }
      return Array.from(map.values());
    };

    const nextDecks = latestRef.current.decks.map((d) => {
      if (deckId && deckId !== 'all' && d.id !== deckId) return d;
      return { ...d, words: dedupeList(d.words) };
    });

    if (removed > 0) {
      setDecks(nextDecks);
      persistToCloud({ decks: nextDecks });
    }
    return removed;
  };

  const exportJson = (deckId?: string) => {
    if (typeof window === 'undefined') return;
    const cur = latestRef.current;
    let payload: unknown;
    let filename: string;
    if (deckId && deckId !== 'all') {
      const deck = cur.decks.find((d) => d.id === deckId);
      if (!deck) return;
      payload = deck.words;
      filename = `vocu-fr-${deck.name.replace(/\s+/g, '_')}.json`;
    } else {
      payload = {
        exportedAt: new Date().toISOString(),
        decks: cur.decks,
        customQuestions: cur.customQuestions,
      };
      filename = `vocu-fr-backup-${new Date().toISOString().slice(0, 10)}.json`;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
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
        cloudStatus,
        allWords,
        speakFrench,
        addDeck,
        togglePinDeck,
        toggleArchiveDeck,
        reorderDecks,
        splitDeck,
        deduplicateWords,
        exportJson,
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
