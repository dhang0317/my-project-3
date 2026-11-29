'use client';

import React, { useState } from 'react';
import { ArrowRight, Sparkles, Link2, Copy, Check } from 'lucide-react';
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
  const [copiedMcp, setCopiedMcp] = useState(false);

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
