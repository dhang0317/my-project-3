'use client';

import React, { useMemo, useState } from 'react';
import {
  Volume2,
  Plus,
  Search,
  FolderPlus,
  Upload,
  Sparkles,
  Pin,
  GripVertical,
  ChevronDown,
  ChevronUp,
  Scissors,
  Download,
  Eraser,
} from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import { parseVocabText } from '@/lib/vocabFileParser';

export default function VocabTab() {
  const {
    decks,
    allWords,
    speakFrench,
    addDeck,
    togglePinDeck,
    reorderDecks,
    splitDeck,
    deduplicateWords,
    exportJson,
    addWord,
    importWords,
  } = useVocu();
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddWord, setShowAddWord] = useState(false);
  const [showAddDeck, setShowAddDeck] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitSize, setSplitSize] = useState(25);
  const [decksExpanded, setDecksExpanded] = useState(false);
  const [dragDeckId, setDragDeckId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState('');
  const [importDeckId, setImportDeckId] = useState<string>(decks[0]?.id || 'fr-daily');
  const [importText, setImportText] = useState('');
  const [importNotice, setImportNotice] = useState('');

  const [newWord, setNewWord] = useState({
    deckId: decks[0]?.id || 'fr-daily',
    word: '',
    ipa: '',
    pos: 'n.m.',
    meaning: '',
    example: '',
    exampleZh: '',
  });
  const [newDeckName, setNewDeckName] = useState('');
  const [newDeckDesc, setNewDeckDesc] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast((cur) => (cur === msg ? '' : cur)), 3000);
  };

  const sortedDecks = useMemo(() => {
    const pinned = decks.filter((d) => d.pinned);
    const regular = decks.filter((d) => !d.pinned);
    return [...pinned, ...regular];
  }, [decks]);

  const COLLAPSE_LIMIT = 5;
  const visibleDecks = useMemo(() => {
    if (decksExpanded || sortedDecks.length <= COLLAPSE_LIMIT) return sortedDecks;
    const pinned = sortedDecks.filter((d) => d.pinned);
    const regular = sortedDecks.filter((d) => !d.pinned);
    const keepRegular = Math.max(2, COLLAPSE_LIMIT - pinned.length);
    const base = [...pinned, ...regular.slice(0, keepRegular)];
    if (selectedDeckId !== 'all' && !base.some((d) => d.id === selectedDeckId)) {
      const sel = sortedDecks.find((d) => d.id === selectedDeckId);
      if (sel) base.push(sel);
    }
    return base;
  }, [sortedDecks, decksExpanded, selectedDeckId]);

  const hiddenCount = Math.max(0, sortedDecks.length - visibleDecks.length);
  const activeDeck = useMemo(
    () => (selectedDeckId === 'all' ? null : decks.find((d) => d.id === selectedDeckId) ?? null),
    [decks, selectedDeckId]
  );

  const handleAiFill = async () => {
    if (!newWord.word.trim() || aiLoading) return;
    setAiLoading(true);
    try {
      const savedKey = localStorage.getItem('vocu_fr_gemini_key') || '';
      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: newWord.word.trim(),
          meaning: newWord.meaning.trim(),
          apiKey: savedKey,
        }),
      });
      const data = await res.json();
      if (res.ok && !data.error) {
        setNewWord((prev) => ({
          ...prev,
          ipa: data.ipa || prev.ipa,
          pos: data.pos || prev.pos,
          meaning: data.meaning || prev.meaning,
          example: data.example || prev.example,
          exampleZh: data.exampleZh || prev.exampleZh,
        }));
      }
    } finally {
      setAiLoading(false);
    }
  };

  const filteredWords = useMemo(() => {
    const base =
      selectedDeckId === 'all' ? allWords : allWords.filter((w) => w.deckId === selectedDeckId);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (w) =>
        w.word.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q) ||
        (w.example && w.example.toLowerCase().includes(q))
    );
  }, [allWords, selectedDeckId, searchQuery]);

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWord.word.trim() || !newWord.meaning.trim()) return;
    addWord(newWord.deckId, {
      word: newWord.word.trim(),
      ipa: newWord.ipa.trim(),
      pos: newWord.pos.trim() || 'n.',
      meaning: newWord.meaning.trim(),
      example: newWord.example.trim(),
      exampleZh: newWord.exampleZh.trim(),
    });
    setNewWord((p) => ({ ...p, word: '', ipa: '', meaning: '', example: '', exampleZh: '' }));
    setShowAddWord(false);
  };

  const handleAddDeck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeckName.trim()) return;
    addDeck(newDeckName, newDeckDesc);
    setNewDeckName('');
    setNewDeckDesc('');
    setShowAddDeck(false);
  };

  const handleImport = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseVocabText(importText);
    if (parsed.length === 0) {
      setImportNotice('無法解析任何單字，請確認格式為 JSON 或「法文, 中文, 詞性」。');
      return;
    }
    const targetDeck = importDeckId || decks[0]?.id || 'fr-daily';
    importWords(targetDeck, parsed);
    setImportText('');
    setImportNotice('');
    setShowImport(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
        setImportNotice('');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDeduplicate = () => {
    const removed = deduplicateWords(selectedDeckId);
    if (removed > 0) {
      showToast(`已去除 ${removed} 筆重複單字`);
    } else {
      showToast('目前沒有重複單字');
    }
  };

  const handleSplitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeck) return;
    const parts = splitDeck(activeDeck.id, splitSize);
    setShowSplitModal(false);
    if (parts > 0) {
      setSelectedDeckId('all');
      showToast(`已將「${activeDeck.name}」拆分為 ${parts} 個子集`);
    } else {
      showToast('單字數小於等於每組上限，無需拆分');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-lg font-semibold text-white">法文單字庫</h1>
          {actionToast && (
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-200">
              {actionToast}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowAddDeck(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
            title="新增單字集"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">新增單字集</span>
          </button>
          <button
            type="button"
            onClick={() => exportJson(selectedDeckId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
            title="匯出目前範圍為 JSON"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">匯出 JSON</span>
          </button>
          <button
            type="button"
            onClick={handleDeduplicate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white"
            title="去除重複單字"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">去除重複</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportDeckId(selectedDeckId !== 'all' ? selectedDeckId : decks[0]?.id || 'fr-daily');
              setImportNotice('');
              setShowImport(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-600"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>批次匯入</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddWord(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增單字</span>
          </button>
        </div>
      </div>

      {/* Deck pills with pin, drag-and-drop reorder, collapse, and split */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDeckId('all')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              selectedDeckId === 'all'
                ? 'border-white bg-white text-black'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
            }`}
          >
            全部 ({allWords.length})
          </button>
          {visibleDecks.map((d) => {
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
                className={`group inline-flex items-center gap-1 rounded-full border py-1 pl-2 pr-2.5 text-xs font-medium transition ${
                  isSelected
                    ? 'border-white bg-white text-black'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-white'
                } ${dragDeckId === d.id ? 'opacity-50' : ''}`}
                title="可拖曳調整單字集順序"
              >
                <GripVertical
                  className={`h-3 w-3 shrink-0 cursor-grab ${
                    isSelected ? 'text-zinc-500' : 'text-zinc-600'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setSelectedDeckId(d.id)}
                  className="cursor-pointer"
                >
                  {d.name} ({d.words.length})
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePinDeck(d.id);
                  }}
                  title={d.pinned ? '取消置頂' : '置頂單字集'}
                  className={`ml-0.5 rounded-full p-0.5 transition ${
                    d.pinned
                      ? isSelected
                        ? 'text-blue-600'
                        : 'text-blue-400'
                      : isSelected
                        ? 'text-zinc-400 opacity-60 hover:opacity-100'
                        : 'text-zinc-600 opacity-0 group-hover:opacity-100 hover:text-zinc-300'
                  }`}
                >
                  <Pin className="h-3 w-3" />
                </button>
              </div>
            );
          })}

          {(hiddenCount > 0 || (decksExpanded && sortedDecks.length > COLLAPSE_LIMIT)) && (
            <button
              type="button"
              onClick={() => setDecksExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
            >
              {decksExpanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>收合單字集</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>展開更多 (+{hiddenCount})</span>
                </>
              )}
            </button>
          )}

          {activeDeck && activeDeck.words.length > 5 && (
            <button
              type="button"
              onClick={() => setShowSplitModal(true)}
              className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
              title="將目前單字集拆分為多個小單字集"
            >
              <Scissors className="h-3 w-3" />
              <span>子集拆分</span>
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          placeholder="搜尋法文單字、中文解釋或例句..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredWords.map((item) => (
          <article
            key={item.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4 transition hover:border-zinc-700"
          >
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h2 className="min-w-0 break-words text-base font-semibold leading-snug text-white">
                  {item.word}
                </h2>
                <button
                  type="button"
                  onClick={() => speakFrench(item.word)}
                  className="shrink-0 rounded p-1 text-zinc-400 hover:bg-zinc-900 hover:text-white"
                  title="法語發音"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1.5 flex min-h-[22px] items-center gap-2">
                <span className="shrink-0 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
                  {item.pos}
                </span>
                {item.ipa && (
                  <span className="truncate font-mono text-xs text-zinc-500" title={item.ipa}>
                    {item.ipa}
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-sm text-zinc-200">{item.meaning}</p>
              {item.example && (
                <div
                  onClick={() => speakFrench(item.example!)}
                  className="mt-2.5 cursor-pointer border-l-2 border-zinc-800 pl-2.5 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  <p>{item.example}</p>
                  {item.exampleZh && <p className="mt-0.5 text-zinc-500">{item.exampleZh}</p>}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-zinc-900 pt-2 text-[11px] text-zinc-500">
              <span className="truncate">{item.deckName}</span>
              <span className="shrink-0">
                對 {item.correct} / 錯 {item.wrong}
              </span>
            </div>
          </article>
        ))}
      </div>

      {showSplitModal && activeDeck && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowSplitModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSplitSubmit}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-700 bg-zinc-950 p-6"
          >
            <div>
              <h2 className="text-base font-semibold text-white">拆分單字集</h2>
              <p className="mt-1 text-xs text-zinc-400">
                將「{activeDeck.name}」（共 {activeDeck.words.length} 個單字）依固定數量拆分為多個子集。
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-400">每個子集單字上限</label>
              <input
                type="number"
                min={5}
                max={Math.max(5, activeDeck.words.length - 1)}
                value={splitSize}
                onChange={(e) => setSplitSize(Number(e.target.value) || 20)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-zinc-600 focus:outline-none"
              />
              <p className="text-[11px] text-zinc-500">
                預計拆分為 {Math.ceil(activeDeck.words.length / Math.max(5, splitSize))} 個子集
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSplitModal(false)}
                className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-900"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-white px-3.5 py-1.5 text-xs font-medium text-black hover:bg-zinc-200"
              >
                確認拆分
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddWord && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowAddWord(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddWord}
            className="w-full max-w-md space-y-3 rounded-2xl border border-zinc-700 bg-zinc-950 p-6"
          >
            <h2 className="text-base font-semibold text-white">新增法文單字</h2>
            <select
              value={newWord.deckId}
              onChange={(e) => setNewWord({ ...newWord, deckId: e.target.value })}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                required
                placeholder="法文單字 *（例：rendez-vous）"
                value={newWord.word}
                onChange={(e) => setNewWord({ ...newWord, word: e.target.value })}
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
              />
              <button
                type="button"
                disabled={!newWord.word.trim() || aiLoading}
                onClick={handleAiFill}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200 hover:border-zinc-500 disabled:opacity-40"
                title="使用 Gemini AI 自動補全音標、詞性、解釋與例句"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{aiLoading ? '生成中...' : 'AI 補全'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="IPA 音標"
                value={newWord.ipa}
                onChange={(e) => setNewWord({ ...newWord, ipa: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
              />
              <input
                placeholder="詞性（n.m. / v.）"
                value={newWord.pos}
                onChange={(e) => setNewWord({ ...newWord, pos: e.target.value })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <input
              required
              placeholder="中文解釋 *"
              value={newWord.meaning}
              onChange={(e) => setNewWord({ ...newWord, meaning: e.target.value })}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
            <input
              placeholder="法文例句"
              value={newWord.example}
              onChange={(e) => setNewWord({ ...newWord, example: e.target.value })}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
            <input
              placeholder="例句中文翻譯"
              value={newWord.exampleZh}
              onChange={(e) => setNewWord({ ...newWord, exampleZh: e.target.value })}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddWord(false)}
                className="rounded-lg border border-zinc-800 px-4 py-1.5 text-xs text-zinc-300"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-white px-4 py-1.5 text-xs font-medium text-black"
              >
                儲存
              </button>
            </div>
          </form>
        </div>
      )}

      {showAddDeck && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowAddDeck(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddDeck}
            className="w-full max-w-md space-y-3 rounded-2xl border border-zinc-700 bg-zinc-950 p-6"
          >
            <h2 className="text-base font-semibold text-white">新增單字集</h2>
            <input
              required
              placeholder="單字集名稱 *"
              value={newDeckName}
              onChange={(e) => setNewDeckName(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
            <input
              placeholder="簡介"
              value={newDeckDesc}
              onChange={(e) => setNewDeckDesc(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddDeck(false)}
                className="rounded-lg border border-zinc-800 px-4 py-1.5 text-xs text-zinc-300"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-white px-4 py-1.5 text-xs font-medium text-black"
              >
                建立
              </button>
            </div>
          </form>
        </div>
      )}

      {showImport && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowImport(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleImport}
            className="w-full max-w-lg space-y-3 rounded-2xl border border-zinc-700 bg-zinc-950 p-6"
          >
            <h2 className="text-base font-semibold text-white">匯入單字／題目到指定題庫</h2>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">選擇目標題庫</label>
              <select
                value={importDeckId}
                onChange={(e) => setImportDeckId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
              >
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}（目前 {d.words.length} 字）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                上傳檔案（.json / .csv / .txt）或直接貼上內容
              </label>
              <input
                type="file"
                accept=".json,.csv,.txt"
                onChange={handleFileUpload}
                className="mb-2 block w-full text-xs text-zinc-400 file:mr-3 file:rounded-lg file:border file:border-zinc-700 file:bg-zinc-900 file:px-3 file:py-1.5 file:text-xs file:text-zinc-200 hover:file:border-zinc-500"
              />
              <textarea
                rows={6}
                required
                placeholder={
                  '支援 JSON 陣列或每行「法文單字, 中文解釋, 詞性, 音標, 例句, 例句中譯」\n例如：\nbonjour, 你好, interj.\ncroissant, 可頌麵包, n.m.'
                }
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-white"
              />
            </div>
            {importNotice && <p className="text-xs text-red-400">{importNotice}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded-lg border border-zinc-800 px-4 py-1.5 text-xs text-zinc-300"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-white px-4 py-1.5 text-xs font-medium text-black"
              >
                匯入到該題庫
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
