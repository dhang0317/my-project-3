'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Shuffle, Volume2 } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

export default function FlashcardTab() {
  const { decks, allWords, speakFrench } = useVocu();

  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [order, setOrder] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [showBack, setShowBack] = useState(false);

  const pool = useMemo(() => {
    if (selectedDeckId === 'all') return allWords;
    const deck = decks.find((d) => d.id === selectedDeckId);
    return deck ? deck.words.map((w) => ({ ...w, deckId: deck.id, deckName: deck.name })) : [];
  }, [allWords, decks, selectedDeckId]);

  useEffect(() => {
    setOrder(pool.map((w) => w.id));
    setIndex(0);
    setShowBack(false);
  }, [pool]);

  const orderedWords = useMemo(() => {
    const map = new Map(pool.map((w) => [w.id, w]));
    return order.map((id) => map.get(id)).filter((w): w is (typeof pool)[number] => Boolean(w));
  }, [pool, order]);

  const current = orderedWords[index] ?? null;

  const goPrev = () => {
    if (orderedWords.length === 0) return;
    setIndex((i) => (i - 1 + orderedWords.length) % orderedWords.length);
    setShowBack(false);
  };

  const goNext = () => {
    if (orderedWords.length === 0) return;
    setIndex((i) => (i + 1) % orderedWords.length);
    setShowBack(false);
  };

  const handleShuffle = () => {
    setOrder((prev) => [...prev].sort(() => Math.random() - 0.5));
    setIndex(0);
    setShowBack(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setShowBack((v) => !v);
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">閃卡</h1>
          <p className="mt-1 text-xs text-zinc-500">點擊卡片或按空白鍵翻面，方向鍵切換</p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedDeckId}
            onChange={(e) => setSelectedDeckId(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
          >
            <option value="all">全部單字 ({allWords.length})</option>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.words.length})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleShuffle}
            disabled={orderedWords.length < 2}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-900 disabled:opacity-40"
          >
            <Shuffle className="h-3.5 w-3.5" />
            隨機
          </button>
        </div>
      </div>

      {!current ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 py-16 text-center text-sm text-zinc-500">
          目前沒有單字可練習
        </div>
      ) : (
        <>
          <div
            onClick={() => setShowBack((v) => !v)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setShowBack((v) => !v);
            }}
            className="flex min-h-[260px] cursor-pointer flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-6 select-none transition hover:border-zinc-700"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span>{current.deckName}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakFrench(current.word);
                }}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-900 hover:text-white"
                title="朗讀單字"
              >
                <Volume2 className="h-3.5 w-3.5" />
                發音
              </button>
            </div>

            <div className="my-6 text-center">
              <p className="text-3xl font-medium tracking-tight text-white">{current.word}</p>
              <div className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-500">
                {current.pos && <span>{current.pos}</span>}
                {current.ipa && <span>{current.ipa}</span>}
              </div>

              {showBack ? (
                <div className="mt-6 border-t border-zinc-800/80 pt-5">
                  <p className="text-lg text-zinc-100">{current.meaning}</p>
                  {current.example && (
                    <div className="mt-3 space-y-1 text-xs text-zinc-400">
                      <p>{current.example}</p>
                      {current.exampleZh && <p className="text-zinc-500">{current.exampleZh}</p>}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-8 text-xs text-zinc-600">點擊顯示中文與例句</p>
              )}
            </div>

            <div className="text-center text-[11px] text-zinc-600">
              {index + 1} / {orderedWords.length}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={goPrev}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs text-zinc-300 transition hover:bg-zinc-900"
            >
              <ChevronLeft className="h-4 w-4" />
              上一張
            </button>

            <button
              type="button"
              onClick={() => setShowBack((v) => !v)}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs text-zinc-200 transition hover:bg-zinc-800"
            >
              {showBack ? '隱藏答案' : '顯示答案'}
            </button>

            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-2 text-xs text-zinc-300 transition hover:bg-zinc-900"
            >
              下一張
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
