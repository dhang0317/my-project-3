'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Sparkles,
  Link2,
  Copy,
  Check,
  BookOpen,
  Pin,
  GripVertical,
  Archive,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import { QuizMode } from '@/types/vocu';

interface HomeTabProps {
  onStartQuiz: (mode: QuizMode, deckId: string) => void;
}

const MCP_URL = 'https://my-project-3-liart.vercel.app/api/mcp';

const MODES: { id: QuizMode; title: string; desc: string; minWords: number; needsExample?: boolean }[] = [
  { id: 'zh-to-fr', title: '看中選法', desc: '依中文詞義選出正確法文單字', minWords: 4 },
  { id: 'fr-to-zh', title: '看法選中', desc: '依法文單字與發音選出正確中文', minWords: 4 },
  { id: 'hint-fill', title: '首尾字母填空', desc: '依首尾字母提示拼寫法文（含重音鍵盤）', minWords: 1 },
  { id: 'cloze', title: '單句克漏字', desc: '在法文例句語境中選出缺漏單字', minWords: 4, needsExample: true },
  { id: 'gender-agreement', title: '陰陽性強化', desc: '隱藏詞性提示，訓練法文陰陽性與語境搭配', minWords: 4, needsExample: true },
];

export default function HomeTab({ onStartQuiz }: HomeTabProps) {
  const { decks, allWords, togglePinDeck, toggleArchiveDeck, reorderDecks } = useVocu();
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [dragDeckId, setDragDeckId] = useState<string | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);

  const activeDecks = useMemo(() => {
    const list = decks.filter((d) => !d.belowDivider);
    return [...list.filter((d) => d.pinned), ...list.filter((d) => !d.pinned)];
  }, [decks]);

  const archivedDecks = useMemo(() => decks.filter((d) => d.belowDivider), [decks]);

  const selectedPool = useMemo(() => {
    if (selectedDeckId === 'all') return allWords;
    return allWords.filter((w) => w.deckId === selectedDeckId);
  }, [allWords, selectedDeckId]);

  const exampleCount = useMemo(
    () => selectedPool.filter((w) => w.example && w.example.trim().length > 0).length,
    [selectedPool]
  );

  const handleCopyMcp = async () => {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 2000);
    } catch {
      // ignore
    }
  };

  const renderDeckCard = (d: (typeof decks)[number]) => {
    const isSelected = selectedDeckId === d.id;
    return (
      <div
        key={d.id}
        draggable
        onDragStart={() => setDragDeckId(d.id)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => {
          if (dragDeckId && dragDeckId !== d.id) {
            reorderDecks(dragDeckId, d.id);
          }
          setDragDeckId(null);
        }}
        onDragEnd={() => setDragDeckId(null)}
        onClick={() => setSelectedDeckId(d.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedDeckId(d.id);
          }
        }}
        className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition ${
          isSelected
            ? 'border-white bg-zinc-900/90'
            : 'border-zinc-800 bg-zinc-950 hover:border-zinc-600'
        } ${dragDeckId === d.id ? 'opacity-50' : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <GripVertical className="h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-600 group-hover:text-zinc-400" />
            <span className="truncate text-sm font-semibold text-white">{d.name}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {isSelected && (
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-black">
                選中
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePinDeck(d.id);
              }}
              title={d.pinned ? '取消置頂' : '釘選置頂'}
              className={`rounded p-1 transition ${
                d.pinned
                  ? 'text-white'
                  : 'text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-200'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleArchiveDeck(d.id);
              }}
              title={d.belowDivider ? '移回上方單字集' : '移至分界線之下收納'}
              className="rounded p-1 text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:text-zinc-200"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-500">
          <span className="truncate">{d.description || '自訂法文單字集'}</span>
          <span className="ml-2 shrink-0 font-mono text-zinc-400">{d.words.length} 字</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-zinc-400" />
            <h2 className="text-base font-semibold text-white">單字集 · {decks.length}</h2>
          </div>
          <span className="text-xs text-zinc-500">可拖曳排序、釘選或收納</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* All words card */}
          <button
            type="button"
            onClick={() => setSelectedDeckId('all')}
            className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
              selectedDeckId === 'all'
                ? 'border-white bg-zinc-900/90'
                : 'border-zinc-800 bg-zinc-950 hover:border-zinc-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-white">全部單字</span>
              {selectedDeckId === 'all' && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-black">
                  選中
                </span>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-500">
              <span>跨所有單字集綜合練習</span>
              <span className="font-mono text-zinc-400">{allWords.length} 字</span>
            </div>
          </button>

          {activeDecks.map(renderDeckCard)}
        </div>

        {archivedDecks.length > 0 && (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition hover:text-zinc-300"
            >
              {showArchived ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>隱藏收納單字集 ({archivedDecks.length})</span>
            </button>
            {showArchived && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {archivedDecks.map(renderDeckCard)}
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-zinc-400" />
            <h2 className="text-base font-semibold text-white">選擇測驗模式</h2>
          </div>
          <span className="font-mono text-xs text-zinc-500">目前題庫：{selectedPool.length} 字</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODES.map((m) => {
            const notEnoughWords = selectedPool.length < m.minWords;
            const notEnoughExamples = Boolean(m.needsExample && exampleCount === 0);
            const disabled = notEnoughWords || notEnoughExamples;
            const reason = notEnoughWords
              ? `需至少 ${m.minWords} 個單字`
              : notEnoughExamples
                ? '此單字集尚無例句'
                : '';

            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => onStartQuiz(m.id, selectedDeckId)}
                className="group rounded-xl border border-zinc-800 bg-zinc-950 p-5 text-left transition hover:border-zinc-600 hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-zinc-800 disabled:hover:bg-zinc-950"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{m.title}</span>
                  {disabled ? (
                    <span className="rounded border border-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-500">
                      {reason}
                    </span>
                  ) : (
                    <ArrowRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                  )}
                </div>
                <p className="mt-1.5 text-xs text-zinc-400">{m.desc}</p>
              </button>
            );
          })}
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
            <code className="truncate rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-zinc-200">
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
