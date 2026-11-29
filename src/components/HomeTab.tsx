'use client';

import React, { useState } from 'react';
import { Brain, ArrowRight, Sparkles, Link2, Copy, Check } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import { QuizMode } from '@/types/vocu';

interface HomeTabProps {
  onStartQuiz: (mode: QuizMode) => void;
}

const MCP_URL = 'https://my-project-3-liart.vercel.app/api/mcp';

const MODES: { id: QuizMode; title: string; desc: string }[] = [
  { id: 'zh-to-fr', title: '看中選法', desc: '依中文詞義選出正確法文單字' },
  { id: 'fr-to-zh', title: '看法選中', desc: '依法文單字與發音選出正確中文' },
  { id: 'hint-fill', title: '首尾字母填空', desc: '依首尾字母提示拼寫法文（含重音鍵盤）' },
  { id: 'cloze', title: '單句克漏字', desc: '在法文例句語境中選出缺漏單字' },
];

export default function HomeTab({ onStartQuiz }: HomeTabProps) {
  const { allWords, history, profile } = useVocu();
  const [copiedMcp, setCopiedMcp] = useState(false);

  const mastered = allWords.filter(
    (w) => w.correct >= 2 && w.correct / (w.correct + w.wrong) >= 0.7
  ).length;
  const totalAttempts = history.length;
  const totalCorrect = history.filter((h) => h.isCorrect).length;
  const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const handleCopyMcp = async () => {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Bonjour, {profile.name}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
              準備好練習法文單字了嗎？
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              系統會根據你的作答紀錄動態調整出題權重，並自動避開近期已練習過的單字。
            </p>
          </div>
          <button
            onClick={() => onStartQuiz('zh-to-fr')}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200"
          >
            <Brain className="h-4 w-4" />
            <span>快速開始測驗</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <div className="text-xs text-zinc-500">總單字數</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{allWords.length}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <div className="text-xs text-zinc-500">已精熟</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{mastered}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <div className="text-xs text-zinc-500">累計作答</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{totalAttempts}</div>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4">
          <div className="text-xs text-zinc-500">整體正確率</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-white">{accuracy}%</div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-zinc-400" />
          <h2 className="text-base font-semibold text-white">選擇測驗模式</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => onStartQuiz(m.id)}
              className="group rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-left transition hover:border-zinc-600 hover:bg-zinc-900"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{m.title}</span>
                <ArrowRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">{m.desc}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-zinc-400" />
              <h2 className="text-sm font-semibold text-white">MCP AI 助理串接連結</h2>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              複製此 MCP 端點連結，即可在支援 MCP 的 AI 助理中直接存取法文單字庫。
            </p>
          </div>
          <div className="flex items-center gap-2">
            <code className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-200">
              {MCP_URL}
            </code>
            <button
              type="button"
              onClick={handleCopyMcp}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black transition hover:bg-zinc-200"
            >
              {copiedMcp ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedMcp ? '已複製' : '複製'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
