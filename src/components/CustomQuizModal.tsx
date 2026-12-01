'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { X, ArrowRight, CheckCircle2, XCircle, Volume2 } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import { CustomQuestion } from '@/types/vocu';

interface CustomQuizModalProps {
  category?: string;
  onClose: () => void;
}

export default function CustomQuizModal({ category, onClose }: CustomQuizModalProps) {
  const { customQuestions, recordCustomQuestionResult, speakFrench } = useVocu();

  const pool = useMemo(() => {
    if (!category || category === 'all') return customQuestions;
    return customQuestions.filter((q) => (q.category || '未分類') === category);
  }, [customQuestions, category]);

  const [current, setCurrent] = useState<CustomQuestion | null>(null);
  const [shuffledOptions, setShuffledOptions] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [stats, setStats] = useState({ total: 0, correct: 0 });

  const pickNext = useCallback(
    (recent: string[]) => {
      if (pool.length === 0) {
        setCurrent(null);
        return;
      }
      const cooldown = Math.min(Math.floor(pool.length / 2), 6);
      const blocked = new Set(recent.slice(-cooldown));
      let candidates = pool.filter((q) => !blocked.has(q.id));
      if (candidates.length === 0) candidates = pool;

      const weighted = candidates.map((q) => {
        const score = (q.wrong + 1) * 2 - q.correct * 0.5;
        return { q, weight: Math.max(0.4, score) };
      });
      const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
      let r = Math.random() * totalWeight;
      let chosen = weighted[0].q;
      for (const item of weighted) {
        r -= item.weight;
        if (r <= 0) {
          chosen = item.q;
          break;
        }
      }

      setCurrent(chosen);
      setShuffledOptions([...chosen.options].sort(() => Math.random() - 0.5));
      setSelected(null);
    },
    [pool]
  );

  useEffect(() => {
    setCurrent(null);
  }, [category]);

  useEffect(() => {
    if (current === null && pool.length > 0) {
      pickNext([]);
    }
  }, [current, pool.length, pickNext]);

  const handleSelect = (opt: string) => {
    if (selected !== null || !current) return;
    setSelected(opt);
    const isCorrect = opt === current.answer;
    recordCustomQuestionResult(current.id, isCorrect);
    setStats((s) => ({
      total: s.total + 1,
      correct: s.correct + (isCorrect ? 1 : 0),
    }));
  };

  const handleNext = () => {
    if (!current) return;
    const nextRecent = [...recentIds.slice(-14), current.id];
    setRecentIds(nextRecent);
    pickNext(nextRecent);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200">
              獨立題庫測驗
            </span>
            {category && category !== 'all' && (
              <span className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-400">
                {category}
              </span>
            )}
            <span className="text-xs text-zinc-500">
              已答 {stats.total} 題 · 正確 {stats.correct}
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-900 hover:text-white"
            aria-label="關閉測驗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!current ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            目前這個分類沒有題目，請先新增或匯入題目。
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs text-zinc-500">
                  {current.category || '未分類'}
                </span>
                <button
                  onClick={() => speakFrench(current.question)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
                  title="朗讀題目"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  朗讀
                </button>
              </div>
              <p className="text-base font-medium leading-relaxed text-white">
                {current.question}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {shuffledOptions.map((opt, idx) => {
                const isSelected = selected === opt;
                const isAnswer = opt === current.answer;
                let style =
                  'border-zinc-800 bg-zinc-900/60 text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900';

                if (selected !== null) {
                  if (isAnswer) {
                    style = 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200';
                  } else if (isSelected && !isAnswer) {
                    style = 'border-rose-500/60 bg-rose-500/15 text-rose-200';
                  } else {
                    style = 'border-zinc-900 bg-zinc-950 text-zinc-500';
                  }
                }

                return (
                  <button
                    key={`${opt}-${idx}`}
                    onClick={() => handleSelect(opt)}
                    disabled={selected !== null}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${style}`}
                  >
                    <span>{opt}</span>
                    {selected !== null && isAnswer && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    )}
                    {selected !== null && isSelected && !isAnswer && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {selected !== null && (
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                {current.explanation && (
                  <p className="text-xs leading-relaxed text-zinc-300">
                    <span className="font-semibold text-zinc-100">解析：</span>
                    {current.explanation}
                  </p>
                )}
                <div className="flex justify-end">
                  <button
                    onClick={handleNext}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200"
                  >
                    下一題
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
