'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Shuffle, Volume2 } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

type DisplayMode = 'fr' | 'zh' | 'all';

export default function FlashcardTab() {
  const { decks, allWords, speakFrench } = useVocu();

  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('fr');
  const [autoPlay, setAutoPlay] = useState(false);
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
    setAutoPlay(false);
  }, [pool]);

  const orderedWords = useMemo(() => {
    const map = new Map(pool.map((w) => [w.id, w]));
    return order.map((id) => map.get(id)).filter((w): w is (typeof pool)[number] => Boolean(w));
  }, [pool, order]);

  const current = orderedWords[index] ?? null;

  const goPrev = useCallback(() => {
    if (orderedWords.length === 0) return;
    setIndex((i) => (i - 1 + orderedWords.length) % orderedWords.length);
    setShowBack(false);
  }, [orderedWords.length]);

  const goNext = useCallback(() => {
    if (orderedWords.length === 0) return;
    setIndex((i) => (i + 1) % orderedWords.length);
    setShowBack(false);
  }, [orderedWords.length]);

  const handleShuffle = () => {
    setOrder((prev) => [...prev].sort(() => Math.random() - 0.5));
    setIndex(0);
    setShowBack(false);
  };

  // Auto-play timer: reveal answer first (in fr/zh mode), then advance
  useEffect(() => {
    if (!autoPlay || orderedWords.length === 0) return;
    const timer = window.setInterval(() => {
      if (displayMode !== 'all' && !showBack) {
        setShowBack(true);
      } else {
        setIndex((i) => (i + 1) % orderedWords.length);
        setShowBack(false);
      }
    }, 3200);
    return () => window.clearInterval(timer);
  }, [autoPlay, displayMode, showBack, orderedWords.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (displayMode !== 'all') setShowBack((v) => !v);
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [displayMode, goNext, goPrev]);

  const isAnswerVisible = displayMode === 'all' || showBack;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">閃卡</h1>
          <p className="mt-1 text-xs text-zinc-500">點擊卡片或按空白鍵翻面，方向鍵切換</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 法 / 中 / 全 display mode toggle */}
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            {(
              [
                { id: 'fr', label: '法' },
                { id: 'zh', label: '中' },
                { id: 'all', label: '全' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setDisplayMode(m.id);
                  setShowBack(false);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  displayMode === m.id
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            value={selectedDeckId}
            onChange={(e) => setSelectedDeckId(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-3 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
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
            onClick={() => setAutoPlay((v) => !v)}
            disabled={orderedWords.length === 0}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition disabled:opacity-40 ${
              autoPlay
                ? 'border-white bg-white font-medium text-black'
                : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:bg-zinc-900'
            }`}
            title="自動播放閃卡"
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{autoPlay ? '暫停' : '自動'}</span>
          </button>

          <button
            type="button"
            onClick={handleShuffle}
            disabled={orderedWords.length < 2}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-900 disabled:opacity-40"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>隨機</span>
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
            onClick={() => {
              if (displayMode !== 'all') setShowBack((v) => !v);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && displayMode !== 'all') setShowBack((v) => !v);
            }}
            className="flex min-h-[280px] cursor-pointer flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-950 p-6 select-none transition hover:border-zinc-700"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span className="truncate">{current.deckName}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakFrench(current.word);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-900 hover:text-white"
                title="朗讀單字"
              >
                <Volume2 className="h-3.5 w-3.5" />
                發音
              </button>
            </div>

            <div className="my-6 text-center">
              {displayMode === 'zh' ? (
                <>
                  <p className="text-2xl font-medium tracking-tight text-white">
                    {current.meaning}
                  </p>
                  {isAnswerVisible ? (
                    <div className="mt-6 border-t border-zinc-800/80 pt-5">
                      <p className="break-words text-2xl font-semibold text-white">
                        {current.word}
                      </p>
                      <div className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-500">
                        {current.pos && (
                          <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
                            {current.pos}
                          </span>
                        )}
                        {current.ipa && <span className="font-mono">{current.ipa}</span>}
                      </div>
                      {current.example && (
                        <div className="mt-3 space-y-1 text-xs text-zinc-400">
                          <p>{current.example}</p>
                          {current.exampleZh && <p className="text-zinc-500">{current.exampleZh}</p>}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="mt-8 text-xs text-zinc-600">點擊顯示法文與例句</p>
                  )}
                </>
              ) : (
                <>
                  <p className="break-words text-3xl font-medium tracking-tight text-white">
                    {current.word}
                  </p>
                  <div className="mt-2 flex items-center justify-center gap-2 text-xs text-zinc-500">
                    {current.pos && (
                      <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
                        {current.pos}
                      </span>
                    )}
                    {current.ipa && <span className="font-mono">{current.ipa}</span>}
                  </div>

                  {isAnswerVisible ? (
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
                </>
              )}
            </div>

            <div className="text-center font-mono text-[11px] text-zinc-600">
              {index + 1} / {orderedWords.length}
            </div>
          </div>

          {/* Draggable progress scrubber slider */}
          {orderedWords.length > 1 && (
            <div className="flex items-center gap-3 px-1">
              <span className="font-mono text-[11px] text-zinc-500">1</span>
              <input
                type="range"
                min={0}
                max={orderedWords.length - 1}
                value={index}
                onChange={(e) => {
                  setIndex(Number(e.target.value));
                  setShowBack(false);
                }}
                aria-label="閃卡進度滑桿"
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-zinc-800 accent-white"
              />
              <span className="font-mono text-[11px] text-zinc-500">{orderedWords.length}</span>
            </div>
          )}

          {/* Bottom controls with high-contrast primary answer button */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={goPrev}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-300 transition hover:bg-zinc-900"
            >
              <ChevronLeft className="h-4 w-4" />
              上一張
            </button>

            <button
              type="button"
              disabled={displayMode === 'all'}
              onClick={() => setShowBack((v) => !v)}
              className="flex-1 max-w-[220px] rounded-lg bg-white px-5 py-2.5 text-xs font-semibold text-black shadow-sm transition hover:bg-zinc-200 active:scale-[0.98] disabled:cursor-default disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              {displayMode === 'all' ? '全部顯示中' : showBack ? '隱藏答案' : '顯示答案'}
            </button>

            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-zinc-300 transition hover:bg-zinc-900"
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
