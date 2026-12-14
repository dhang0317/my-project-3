'use client';

import React, { useState } from 'react';
import { Home, BookOpen, ClipboardList, Layers } from 'lucide-react';
import HomeTab from '@/components/HomeTab';
import VocabTab from '@/components/VocabTab';
import QuestionBankTab from '@/components/QuestionBankTab';
import FlashcardTab from '@/components/FlashcardTab';
import QuizModal from '@/components/QuizModal';
import CustomQuizModal from '@/components/CustomQuizModal';
import { QuizMode } from '@/types/vocu';

type TabId = 'home' | 'vocab' | 'flashcards' | 'questions';

export default function VocuApp() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [quizConfig, setQuizConfig] = useState<{ mode: QuizMode; deckId: string } | null>(null);
  const [customQuizCategory, setCustomQuizCategory] = useState<string | null>(null);

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: '首頁', icon: <Home className="h-4 w-4" /> },
    { id: 'vocab', label: '單字庫', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'flashcards', label: '閃卡', icon: <Layers className="h-4 w-4" /> },
    { id: 'questions', label: '獨立題庫', icon: <ClipboardList className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-black text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-zinc-900 bg-black/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <svg
              viewBox="0 0 64 64"
              className="h-7 w-7 shrink-0"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="60"
                height="60"
                rx="16"
                fill="#09090B"
                stroke="#27272A"
                strokeWidth="3"
              />
              <path
                d="M19 18L32 45L45 18"
                stroke="#FAFAFA"
                strokeWidth="6.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="19" y="51" width="8.5" height="3.5" rx="1.75" fill="#3B82F6" />
              <rect x="27.75" y="51" width="8.5" height="3.5" rx="1.75" fill="#FAFAFA" />
              <rect x="36.5" y="51" width="8.5" height="3.5" rx="1.75" fill="#EF4444" />
            </svg>
            <span className="text-sm font-semibold tracking-tight text-white">Vocu Français</span>
          </div>

          <nav className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeTab === t.id
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {t.icon}
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-7">
        {activeTab === 'home' && (
          <HomeTab onStartQuiz={(mode, deckId) => setQuizConfig({ mode, deckId })} />
        )}
        {activeTab === 'vocab' && <VocabTab />}
        {activeTab === 'flashcards' && <FlashcardTab />}
        {activeTab === 'questions' && (
          <QuestionBankTab onStartCustomQuiz={(cat) => setCustomQuizCategory(cat)} />
        )}
      </main>

      {quizConfig && (
        <QuizModal
          initialMode={quizConfig.mode}
          deckId={quizConfig.deckId}
          onClose={() => setQuizConfig(null)}
        />
      )}

      {customQuizCategory !== null && (
        <CustomQuizModal
          category={customQuizCategory}
          onClose={() => setCustomQuizCategory(null)}
        />
      )}
    </div>
  );
}
