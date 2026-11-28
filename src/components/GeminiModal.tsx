'use client';

import React, { useState } from 'react';
import { X, Sparkles, ExternalLink, Copy, Check } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

interface GeminiModalProps {
  onClose: () => void;
}

export default function GeminiModal({ onClose }: GeminiModalProps) {
  const { allWords } = useVocu();
  const [copied, setCopied] = useState(false);

  const openGeminiWindow = () => {
    window.open(
      'https://gemini.google.com/app',
      'gemini_francais_window',
      'width=480,height=780,menubar=no,toolbar=no,location=yes,status=no'
    );
  };

  const copyVocabPrompt = async () => {
    const weakOrAll = allWords.slice(0, 20).map((w) => `${w.word} (${w.meaning})`).join('、');
    const prompt = `我正在學習法文單字，以下是我目前的單字庫：${weakOrAll}。\n請幫我用這些單字出 3 題法文克漏字練習，或解釋它們的用法與發音重點（使用繁體中文回答）。`;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-white" />
            <h2 className="text-base font-semibold text-white">開啟 Gemini 視窗</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
            aria-label="關閉"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-zinc-400">
          Google Gemini 網頁版因安全限制禁止被其他網站以 iframe 內嵌，請點擊下方按鈕開啟獨立視窗使用。
        </p>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={openGeminiWindow}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-black transition hover:bg-zinc-200"
          >
            <ExternalLink className="h-4 w-4" />
            <span>開啟 Gemini 獨立視窗</span>
          </button>

          <button
            type="button"
            onClick={copyVocabPrompt}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? '已複製單字庫提問詞！' : '複製我的法文單字庫（貼給 Gemini 用）'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
