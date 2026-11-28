'use client';

import React, { useState } from 'react';
import { Home, BookOpen, History, User, Sparkles } from 'lucide-react';
import HomeTab from '@/components/HomeTab';
import VocabTab from '@/components/VocabTab';
import HistoryTab from '@/components/HistoryTab';
import ProfileTab from '@/components/ProfileTab';
import QuizModal from '@/components/QuizModal';
import GeminiModal from '@/components/GeminiModal';
import { QuizMode } from '@/types/vocu';

type TabId = 'home' | 'vocab' | 'history' | 'profile';

export default function VocuApp() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [quizMode, setQuizMode] = useState<QuizMode | null>(null);
  const [showGemini, setShowGemini] = useState(false);

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: '首頁', icon: <Home className="h-4 w-4" /> },
    { id: 'vocab', label: '單字庫', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'history', label: '紀錄', icon: <History className="h-4 w-4" /> },
    { id: 'profile', label: '設定', icon: <User className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-black text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-zinc-900 bg-black/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-white text-xs font-bold text-black">
              V
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">Vocu Français</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGemini(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Gemini</span>
            </button>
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
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-7">
        {activeTab === 'home' && <HomeTab onStartQuiz={(m) => setQuizMode(m)} />}
        {activeTab === 'vocab' && <VocabTab />}
        {activeTab === 'history' && <HistoryTab />}
        {activeTab === 'profile' && <ProfileTab />}
      </main>

      {quizMode && <QuizModal initialMode={quizMode} onClose={() => setQuizMode(null)} />}
      {showGemini && <GeminiModal onClose={() => setShowGemini(false)} />}
    </div>
  );
}
