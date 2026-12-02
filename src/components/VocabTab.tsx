'use client';

import React, { useMemo, useState } from 'react';
import { Volume2, Plus, Search, Trash2, FolderPlus, Upload, Sparkles } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';
import { parseVocabText } from '@/lib/vocabFileParser';

export default function VocabTab() {
  const { decks, allWords, speakFrench, addDeck, addWord, importWords, deleteWord } = useVocu();
  const [selectedDeckId, setSelectedDeckId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddWord, setShowAddWord] = useState(false);
  const [showAddDeck, setShowAddDeck] = useState(false);
  const [showImport, setShowImport] = useState(false);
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-white">法文單字庫</h1>
        <div className="flex flex-wrap gap-2">
          <button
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
            onClick={() => setShowAddWord(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-black hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>新增單字</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedDeckId('all')}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
            selectedDeckId === 'all'
              ? 'border-white bg-white text-black'
              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
          }`}
        >
          全部 ({allWords.length})
        </button>
        {decks.map((d) => (
          <button
            key={d.id}
            onClick={() => setSelectedDeckId(d.id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              selectedDeckId === d.id
                ? 'border-white bg-white text-black'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
            }`}
          >
            {d.name} ({d.words.length})
          </button>
        ))}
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
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-base font-semibold text-white">{item.word}</span>
                  {item.ipa && <span className="font-mono text-xs text-zinc-500">{item.ipa}</span>}
                  <span className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
                    {item.pos}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => speakFrench(item.word)}
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-900 hover:text-white"
                    title="法語發音"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-2 text-sm text-zinc-200">{item.meaning}</p>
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
              <span>{item.deckName}</span>
              <span>
                對 {item.correct} / 錯 {item.wrong}
              </span>
            </div>
          </article>
        ))}
      </div>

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
