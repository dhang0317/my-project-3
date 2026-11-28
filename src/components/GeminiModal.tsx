'use client';

import React, { useEffect, useState } from 'react';
import { X, Sparkles, Key, Plus, Check } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

interface GeminiModalProps {
  onClose: () => void;
}

export default function GeminiModal({ onClose }: GeminiModalProps) {
  const { decks, addWord } = useVocu();
  const [apiKey, setApiKey] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const [word, setWord] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    ipa: string;
    pos: string;
    meaning: string;
    example: string;
    exampleZh: string;
  } | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('vocu_fr_gemini_key') || '';
      setApiKey(saved);
    } catch {
      // ignore
    }
  }, []);

  const handleSaveKey = () => {
    try {
      localStorage.setItem('vocu_fr_gemini_key', apiKey.trim());
      setKeySaved(true);
      setTimeout(() => setKeySaved(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!word.trim() || loading) return;
    setLoading(true);
    setError('');
    setResult(null);
    setAdded(false);

    try {
      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word: word.trim(), apiKey: apiKey.trim() }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || '查詢失敗');
      } else {
        setResult(data);
      }
    } catch {
      setError('網路或伺服器錯誤');
    } finally {
      setLoading(false);
    }
  };

  const handleAddToDeck = () => {
    if (!result || !word.trim() || added) return;
    const targetDeckId = decks[0]?.id || 'fr-daily';
    addWord(targetDeckId, {
      word: word.trim(),
      ipa: result.ipa || '',
      pos: result.pos || 'n.',
      meaning: result.meaning || '',
      example: result.example || '',
      exampleZh: result.exampleZh || '',
    });
    setAdded(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg space-y-5 rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-white" />
            <h2 className="text-base font-semibold text-white">Gemini 法文 AI 助理</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5">
          <label className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Key className="h-3.5 w-3.5" />
            <span>Gemini API Key（僅儲存於本機瀏覽器）</span>
          </label>
          <div className="flex gap-2">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="貼上你的 AIza... API Key"
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs text-white focus:border-zinc-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveKey}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:bg-zinc-200"
            >
              {keySaved ? '已儲存' : '儲存'}
            </button>
          </div>
        </div>

        <form onSubmit={handleQuery} className="flex gap-2">
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder="輸入法文單字（例：flâner）"
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!word.trim() || loading}
            className="rounded-lg bg-white px-4 py-2 text-xs font-medium text-black hover:bg-zinc-200 disabled:opacity-40"
          >
            {loading ? '查詢中...' : 'AI 解析'}
          </button>
        </form>

        {error && <p className="text-xs text-red-400">{error}</p>}

        {result && (
          <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-semibold text-white">{word.trim()}</span>
                <span className="font-mono text-xs text-zinc-400">{result.ipa}</span>
                <span className="rounded border border-zinc-700 px-1.5 py-0.5 text-[11px] text-zinc-300">
                  {result.pos}
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddToDeck}
                disabled={added}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-black hover:bg-zinc-200 disabled:opacity-60"
              >
                {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{added ? '已加入單字庫' : '加入單字庫'}</span>
              </button>
            </div>
            <p className="text-sm text-zinc-200">{result.meaning}</p>
            {result.example && (
              <div className="border-l-2 border-zinc-700 pl-2.5 text-xs text-zinc-300">
                <p>{result.example}</p>
                {result.exampleZh && <p className="mt-0.5 text-zinc-500">{result.exampleZh}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
