'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X, Volume2, Check, ArrowRight, RotateCcw } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import { QuizMode, QuizQuestion } from '@/types/vocu';
import { generateDynamicQuestion } from '@/lib/quizEngine';
import { getHintPattern, makeClozeWithMeta, stripFrenchArticle } from '@/lib/masking';
import { FRENCH_ACCENTS } from '@/lib/seedData';

interface QuizModalProps {
  initialMode: QuizMode;
  deckId?: string;
  onClose: () => void;
}

interface SessionMistake {
  id: string;
  word: string;
  meaning: string;
  yourAnswer: string;
  correctAnswer: string;
}

export default function QuizModal({ initialMode, deckId = 'all', onClose }: QuizModalProps) {
  const { allWords, profile, updateProfile, speakFrench, recordQuizResult } = useVocu();
  const [mode, setMode] = useState<QuizMode>(initialMode);
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; correctAnswer: string } | null>(
    null
  );
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<SessionMistake[]>([]);
  const [showMistakes, setShowMistakes] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const pool = deckId === 'all' ? allWords : allWords.filter((w) => w.deckId === deckId);

  const nextQuestion = (nextMode?: QuizMode) => {
    const activeMode = nextMode || mode;
    const q = generateDynamicQuestion(pool, activeMode, recentIds, allWords);
    setQuestion(q);
    setSelectedId(null);
    setTypedAnswer('');
    setFeedback(null);
    if (q) {
      setRecentIds((prev) => [...prev.slice(-12), q.target.id]);
    }
  };

  useEffect(() => {
    nextQuestion(initialMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectOption = (optId: string) => {
    if (!question || feedback) return;
    setSelectedId(optId);
    const isCorrect = optId === question.target.id;
    const picked = question.options.find((o) => o.id === optId);
    const correctAnswer =
      question.mode === 'fr-to-zh' ? question.target.meaning : question.target.word;
    const yourAnswer = picked
      ? question.mode === 'fr-to-zh'
        ? picked.meaning
        : picked.word
      : '';

    recordQuizResult(question.target, question.mode, isCorrect);
    if (isCorrect) {
      setSessionCorrect((c) => c + 1);
    } else {
      setMistakes((prev) => [
        {
          id: `${question.target.id}-${Date.now()}`,
          word: question.target.word,
          meaning: question.target.meaning,
          yourAnswer,
          correctAnswer,
        },
        ...prev,
      ]);
    }
    setFeedback({ isCorrect, correctAnswer });
    if (profile.autoSpeak) {
      speakFrench(question.target.word);
    }
  };

  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question || feedback || !typedAnswer.trim()) return;
    const isCorrect =
      typedAnswer.trim().toLowerCase() === question.target.word.trim().toLowerCase();
    recordQuizResult(question.target, question.mode, isCorrect);
    if (isCorrect) {
      setSessionCorrect((c) => c + 1);
    } else {
      setMistakes((prev) => [
        {
          id: `${question.target.id}-${Date.now()}`,
          word: question.target.word,
          meaning: question.target.meaning,
          yourAnswer: typedAnswer.trim(),
          correctAnswer: question.target.word,
        },
        ...prev,
      ]);
    }
    setFeedback({
      isCorrect,
      correctAnswer: question.target.word,
    });
    if (profile.autoSpeak) {
      speakFrench(question.target.word);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showMistakes) {
        if (e.key === 'Escape') setShowMistakes(false);
        return;
      }
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        if (e.key === 'Enter' && feedback) {
          e.preventDefault();
          nextQuestion();
        }
        return;
      }
      if (e.key === 'Enter' && feedback) {
        e.preventDefault();
        nextQuestion();
        return;
      }
      if (!feedback && question && question.mode !== 'hint-fill') {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx !== -1 && question.options[idx]) {
          e.preventDefault();
          handleSelectOption(question.options[idx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mode}
              onChange={(e) => {
                const m = e.target.value as QuizMode;
                setMode(m);
                nextQuestion(m);
              }}
              className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 py-1 pl-2.5 pr-8 text-xs text-zinc-200 transition hover:border-zinc-700 focus:border-zinc-600 focus:outline-none"
            >
              <option value="zh-to-fr">看中選法</option>
              <option value="fr-to-zh">看法選中</option>
              <option value="hint-fill">首尾字母填空</option>
              <option value="cloze">單句克漏字</option>
              <option value="gender-agreement">陰陽性強化</option>
            </select>

            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] tabular-nums text-emerald-300">
              <Check className="h-3 w-3" />
              {sessionCorrect}
            </span>

            <button
              type="button"
              disabled={mistakes.length === 0}
              onClick={() => setShowMistakes((v) => !v)}
              title={mistakes.length > 0 ? '檢視本次錯題' : '本次尚無錯題'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[11px] tabular-nums transition ${
                mistakes.length > 0
                  ? 'cursor-pointer border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-500'
              }`}
            >
              <X className="h-3 w-3" />
              {mistakes.length}
            </button>

            <button
              type="button"
              onClick={() => updateProfile({ ...profile, autoSpeak: !profile.autoSpeak })}
              className={`rounded-lg border px-2 py-1 text-[11px] transition ${
                profile.autoSpeak
                  ? 'border-zinc-600 bg-zinc-800 text-white'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-500'
              }`}
            >
              {profile.autoSpeak ? '自動發音：開' : '自動發音：關'}
            </button>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
            aria-label="關閉測驗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showMistakes ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">本次錯題（{mistakes.length}）</h3>
              <button
                type="button"
                onClick={() => setShowMistakes(false)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-200 hover:border-zinc-600"
              >
                返回測驗
              </button>
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {mistakes.map((m) => (
                <div
                  key={m.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-white">
                      {m.word} <span className="font-normal text-zinc-400">— {m.meaning}</span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span className="text-red-400">你的答案：{m.yourAnswer || '—'}</span>
                      <span className="text-emerald-400">正確答案：{m.correctAnswer}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakFrench(m.word)}
                    className="shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                    title="朗讀單字"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : question ? (
          <div>
            <div className="mb-4 flex items-center justify-between text-xs text-zinc-500">
              <span>{question.target.deckName}</span>
              <span className="font-mono tabular-nums">
                對 {question.target.correct + (feedback?.isCorrect ? 1 : 0)} · 錯{' '}
                {question.target.wrong + (feedback && !feedback.isCorrect ? 1 : 0)}
              </span>
            </div>

            {question.mode === 'zh-to-fr' && (
              <>
                <h2 className="text-2xl font-semibold text-white">{question.target.meaning}</h2>
                <p className="mt-1 mb-5 text-xs text-zinc-400">詞性：{question.target.pos}</p>
                <div className="grid gap-2.5">
                  {question.options.map((opt) => {
                    let style = 'border-zinc-800 bg-zinc-900 text-zinc-100 hover:border-zinc-600';
                    if (feedback) {
                      if (opt.id === question.target.id) {
                        style = 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300';
                      } else if (opt.id === selectedId) {
                        style = 'border-red-500/50 bg-red-500/15 text-red-300';
                      }
                    }
                    return (
                      <button
                        key={opt.id}
                        disabled={!!feedback}
                        onClick={() => handleSelectOption(opt.id)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${style}`}
                      >
                        <span>{opt.word}</span>
                        <span className="flex items-center gap-2 text-xs">
                          {feedback && (
                            <span className="opacity-80">{opt.meaning}</span>
                          )}
                          {opt.ipa && (
                            <span className="font-mono opacity-60">{opt.ipa}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {question.mode === 'fr-to-zh' && (
              <>
                <div className="flex items-center gap-3">
                  <h2 className="text-2xl font-semibold text-white">{question.target.word}</h2>
                  <button
                    onClick={() => speakFrench(question.target.word)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:text-white"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 mb-5 font-mono text-xs text-zinc-400">
                  {question.target.ipa} · {question.target.pos}
                </p>
                <div className="grid gap-2.5">
                  {question.options.map((opt) => {
                    let style = 'border-zinc-800 bg-zinc-900 text-zinc-100 hover:border-zinc-600';
                    if (feedback) {
                      if (opt.id === question.target.id) {
                        style = 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300';
                      } else if (opt.id === selectedId) {
                        style = 'border-red-500/50 bg-red-500/15 text-red-300';
                      }
                    }
                    return (
                      <button
                        key={opt.id}
                        disabled={!!feedback}
                        onClick={() => handleSelectOption(opt.id)}
                        className={`rounded-xl border px-4 py-3 text-left text-sm transition ${style}`}
                      >
                        {opt.meaning}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {question.mode === 'hint-fill' && (
              <form onSubmit={handleTypedSubmit}>
                <h2 className="text-2xl font-semibold text-white">{question.target.meaning}</h2>
                <p className="mt-1 text-xs text-zinc-400">詞性：{question.target.pos}</p>
                <div className="my-4 font-mono text-2xl tracking-widest text-white">
                  {getHintPattern(question.target.word)}
                </div>
                <input
                  ref={inputRef}
                  type="text"
                  autoFocus
                  disabled={!!feedback}
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  placeholder="輸入完整法文單字..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-white focus:border-zinc-600 focus:outline-none"
                />
                {!feedback && (
                  <>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {FRENCH_ACCENTS.map((ch) => (
                        <button
                          type="button"
                          key={ch}
                          onClick={() => {
                            setTypedAnswer((p) => p + ch);
                            inputRef.current?.focus();
                          }}
                          className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-300 hover:border-zinc-600 hover:text-white"
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                    <button
                      type="submit"
                      className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-medium text-black hover:bg-zinc-200"
                    >
                      確認送出
                    </button>
                  </>
                )}
              </form>
            )}

            {(question.mode === 'cloze' || question.mode === 'gender-agreement') &&
              (() => {
                const { clozeSentence, omitOptionArticle } = makeClozeWithMeta(
                  question.target.example,
                  question.target.word
                );
                const formatOpt = (w: string) => (omitOptionArticle ? stripFrenchArticle(w) : w);
                const hideGenderPos = question.mode === 'gender-agreement' && !feedback;
                const parts = clozeSentence.split('_____');
                return (
                  <>
                    <h2 className="text-xl font-semibold leading-relaxed text-white">
                      {parts.map((part, idx) => (
                        <React.Fragment key={idx}>
                          {part}
                          {idx < parts.length - 1 &&
                            (feedback ? (
                              <span
                                className={`mx-1 inline-block rounded px-1.5 py-0.5 font-semibold ${
                                  feedback.isCorrect
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-red-500/20 text-red-300'
                                }`}
                              >
                                {formatOpt(question.target.word)}
                              </span>
                            ) : (
                              <span
                                className="mx-1.5 inline-block min-w-[4.5rem] translate-y-[2px] border-b-2 border-zinc-500"
                                aria-label="填空處"
                              />
                            ))}
                        </React.Fragment>
                      ))}
                    </h2>
                    <p className="mt-1.5 mb-5 text-xs text-zinc-400">
                      {question.target.exampleZh || question.target.meaning}
                    </p>
                    <div className="grid gap-2.5">
                      {question.options.map((opt) => {
                        let style = 'border-zinc-800 bg-zinc-900 text-zinc-100 hover:border-zinc-600';
                        if (feedback) {
                          if (opt.id === question.target.id) {
                            style = 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300';
                          } else if (opt.id === selectedId) {
                            style = 'border-red-500/50 bg-red-500/15 text-red-300';
                          } else {
                            style = 'border-zinc-800/70 bg-zinc-900/50 text-zinc-400';
                          }
                        }
                        return (
                          <button
                            key={opt.id}
                            disabled={!!feedback}
                            onClick={() => handleSelectOption(opt.id)}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${style}`}
                          >
                            <span className="shrink-0">{formatOpt(opt.word)}</span>
                            <span className="flex min-w-0 items-center gap-2 text-xs">
                              {feedback && (
                                <span className="truncate opacity-80">{opt.meaning}</span>
                              )}
                              {!hideGenderPos && (
                                <span className="shrink-0 text-zinc-500">{opt.pos}</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                );
              })()}

            {feedback && (
              <div
                className={`mt-5 flex items-center justify-between gap-3 rounded-xl border p-4 ${
                  feedback.isCorrect
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/40 bg-red-500/10 text-red-300'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {feedback.isCorrect ? (
                    <Check className="h-4 w-4 shrink-0" />
                  ) : (
                    <X className="h-4 w-4 shrink-0" />
                  )}
                  <div className="min-w-0 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span>
                        {feedback.isCorrect ? '答對了！' : `正確答案：${feedback.correctAnswer}`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakFrench(question.target.example || question.target.word)
                        }
                        className="rounded p-0.5 opacity-75 transition hover:bg-white/10 hover:opacity-100"
                        title="朗讀完整例句"
                        aria-label="朗讀完整例句"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {question.target.example && (
                      <div className="mt-0.5 opacity-80">{question.target.example}</div>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => nextQuestion()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:bg-zinc-200"
                >
                  <span>下一題</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {!feedback && (
              <div className="mt-4 flex justify-center">
                <button
                  onClick={() => nextQuestion()}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>跳過此題</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-zinc-400">目前沒有足夠的單字可出題。</p>
        )}
      </div>
    </div>
  );
}
