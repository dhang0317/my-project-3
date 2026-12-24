'use client';

import React, { useState } from 'react';
import { Home, BookOpen, ClipboardList, Layers, Cloud, CloudOff, Loader2 } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import HomeTab from '@/components/HomeTab';
import VocabTab from '@/components/VocabTab';
import QuestionBankTab from '@/components/QuestionBankTab';
import FlashcardTab from '@/components/FlashcardTab';
import QuizModal from '@/components/QuizModal';
import CustomQuizModal from '@/components/CustomQuizModal';
import { QuizMode } from '@/types/vocu';

type TabId = 'home' | 'vocab' | 'flashcards' | 'questions';

export default function VocuApp() {
  const { cloudStatus } = useVocu();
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
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              title="重新整理頁面"
              aria-label="重新整理 Vocu Français"
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1 -ml-1.5 transition hover:bg-zinc-900/80 active:scale-95"
            >
              <svg
                viewBox="0 0 256 256"
                className="h-7 w-7 shrink-0"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="navBgBold" x1="0" y1="0" x2="256" y2="256" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor="#F4F4F5" />
                  </linearGradient>
                  <linearGradient id="navBlueStroke" x1="128" y1="212" x2="206" y2="48" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#1D4ED8" />
                    <stop offset="100%" stopColor="#3B82F6" />
                  </linearGradient>
                </defs>
                <rect
                  x="6"
                  y="6"
                  width="244"
                  height="244"
                  rx="56"
                  fill="url(#navBgBold)"
                  stroke="#E4E4E7"
                  strokeWidth="3"
                />
                <rect x="148" y="28" width="22" height="9" rx="4.5" fill="#2563EB" />
                <rect x="175" y="28" width="22" height="9" rx="4.5" fill="#D4D4D8" />
                <rect x="202" y="28" width="22" height="9" rx="4.5" fill="#EF4444" />
                <path
                  d="M128 214 L204 60 C208 51 202 42 192 42 L171 42 C165 42 159 46 157 51 L112 154 L128 214 Z"
                  fill="url(#navBlueStroke)"
                />
                <path
                  d="M52 60 C48 51 54 42 64 42 L88 42 C94 42 100 46 102 51 L147 166 L130 214 C125 224 112 224 107 214 L52 60 Z"
                  fill="#09090B"
                />
                <path
                  d="M108 214 L128 172 L138 193 L125 218 C119 223 111 221 108 214 Z"
                  fill="#EF4444"
                />
              </svg>
              <span className="text-sm font-semibold tracking-tight text-white">Vocu Français</span>
            </button>

            <span
              className={`hidden items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] sm:inline-flex ${
                cloudStatus === 'loading' || cloudStatus === 'saving'
                  ? 'border-zinc-800 bg-zinc-900/80 text-zinc-400'
                  : cloudStatus === 'error'
                    ? 'border-red-900/60 bg-red-950/40 text-red-400'
                    : 'border-zinc-800/80 bg-zinc-950 text-zinc-500'
              }`}
              title="雲端同步狀態"
            >
              {cloudStatus === 'loading' && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>雲端載入中</span>
                </>
              )}
              {cloudStatus === 'saving' && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>同步中</span>
                </>
              )}
              {cloudStatus === 'synced' && (
                <>
                  <Cloud className="h-3 w-3 text-emerald-500" />
                  <span>已同步</span>
                </>
              )}
              {cloudStatus === 'error' && (
                <>
                  <CloudOff className="h-3 w-3" />
                  <span>離線</span>
                </>
              )}
            </span>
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
