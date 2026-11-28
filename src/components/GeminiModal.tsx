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
      'width=460,height=760,menubar=no,toolbar=no,location=yes,status=no'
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
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-white" />
            <h2 className="text-sm font-semibold text-white">Gemini 網頁版</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyVocabPrompt}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-600"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? '已複製單字' : '複製單字庫'}</span>
            </button>
            <button
              type="button"
              onClick={openGeminiWindow}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-600"
              title="若無法內嵌顯示，可點此開啟獨立視窗"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">獨立視窗</span>
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
              aria-label="關閉"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 bg-black">
          <iframe
            src="https://gemini.google.com/app"
            title="Google Gemini"
            className="h-full w-full border-0"
            allow="clipboard-read; clipboard-write; microphone"
          />
        </div>
      </div>
    </div>
  );
}
