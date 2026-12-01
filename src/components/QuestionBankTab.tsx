'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Plus, Upload, Play, Trash2, Check, AlertCircle, FileUp } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

interface QuestionBankTabProps {
  onStartCustomQuiz: (category: string) => void;
}

export default function QuestionBankTab({ onStartCustomQuiz }: QuestionBankTabProps) {
  const { customQuestions, addCustomQuestion, importCustomQuestions, deleteCustomQuestion } =
    useVocu();

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Manual add form state
  const [question, setQuestion] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');
  const [opt4, setOpt4] = useState('');
  const [answerIdx, setAnswerIdx] = useState<number>(0);
  const [category, setCategory] = useState('');
  const [explanation, setExplanation] = useState('');

  // JSON import state
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = useMemo(() => {
    const set = new Set<string>();
    customQuestions.forEach((q) => set.add(q.category || '未分類'));
    return ['all', ...Array.from(set)];
  }, [customQuestions]);

  const filteredQuestions = useMemo(() => {
    if (selectedCategory === 'all') return customQuestions;
    return customQuestions.filter((q) => (q.category || '未分類') === selectedCategory);
  }, [customQuestions, selectedCategory]);

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const options = [opt1.trim(), opt2.trim(), opt3.trim(), opt4.trim()].filter(Boolean);
    if (!question.trim() || options.length < 2) return;
    const answer = options[answerIdx] ?? options[0];

    addCustomQuestion({
      question: question.trim(),
      options,
      answer,
      category: category.trim() || '未分類',
      explanation: explanation.trim() || undefined,
    });

    setQuestion('');
    setOpt1('');
    setOpt2('');
    setOpt3('');
    setOpt4('');
    setAnswerIdx(0);
    setCategory('');
    setExplanation('');
    setShowAddForm(false);
  };

  const parseAndImportJson = (raw: string) => {
    setImportStatus(null);
    try {
      const parsed = JSON.parse(raw.trim());
      const arr = Array.isArray(parsed) ? parsed : parsed.questions ?? [];
      if (!Array.isArray(arr) || arr.length === 0) {
        setImportStatus({ type: 'err', msg: '請提供包含題目的 JSON 陣列。' });
        return;
      }

      const valid = arr
        .filter(
          (item: Record<string, unknown>) =>
            typeof item.question === 'string' &&
            Array.isArray(item.options) &&
            item.options.length >= 2 &&
            typeof item.answer === 'string'
        )
        .map((item: Record<string, unknown>) => ({
          question: String(item.question).trim(),
          options: (item.options as unknown[]).map((o) => String(o).trim()).filter(Boolean),
          answer: String(item.answer).trim(),
          category: item.category ? String(item.category).trim() : '未分類',
          explanation: item.explanation ? String(item.explanation).trim() : undefined,
        }));

      if (valid.length === 0) {
        setImportStatus({
          type: 'err',
          msg: '格式不符，每題需包含 question、options (陣列)、answer。',
        });
        return;
      }

      importCustomQuestions(valid);
      setImportText('');
      setImportStatus({ type: 'ok', msg: `成功匯入 ${valid.length} 題！` });
    } catch {
      setImportStatus({ type: 'err', msg: 'JSON 解析失敗，請檢查雙引號與逗號格式。' });
    }
  };

  const handleImportJson = () => parseAndImportJson(importText);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setImportText(text);
      parseAndImportJson(text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">獨立題庫</h1>
          <p className="mt-1 text-xs text-zinc-400">
            題目與單字本完全分離，可單獨補充文法、情境或翻譯選擇題（共 {customQuestions.length} 題）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setShowAddForm((v) => !v);
              setShowImport(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" />
            新增題目
          </button>
          <button
            onClick={() => {
              setShowImport((v) => !v);
              setShowAddForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
          >
            <Upload className="h-3.5 w-3.5" />
            JSON 匯入
          </button>
          <button
            onClick={() => onStartCustomQuiz(selectedCategory)}
            disabled={filteredQuestions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            開始測驗 ({filteredQuestions.length})
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleManualAdd}
          className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5"
        >
          <h2 className="text-sm font-semibold text-white">手動新增題目</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-zinc-400">題目內容 *</label>
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="例如：Je ___ au café tous les matins."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                required
              />
            </div>

            {[
              { label: '選項 A *', val: opt1, set: setOpt1, idx: 0 },
              { label: '選項 B *', val: opt2, set: setOpt2, idx: 1 },
              { label: '選項 C', val: opt3, set: setOpt3, idx: 2 },
              { label: '選項 D', val: opt4, set: setOpt4, idx: 3 },
            ].map((o) => (
              <div key={o.idx}>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs text-zinc-400">{o.label}</label>
                  <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-zinc-400">
                    <input
                      type="radio"
                      name="correctOption"
                      checked={answerIdx === o.idx}
                      onChange={() => setAnswerIdx(o.idx)}
                      className="accent-white"
                    />
                    正確答案
                  </label>
                </div>
                <input
                  value={o.val}
                  onChange={(e) => o.set(e.target.value)}
                  placeholder={`輸入${o.label.replace(' *', '')}`}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
                  required={o.idx < 2}
                />
              </div>
            ))}

            <div>
              <label className="mb-1 block text-xs text-zinc-400">分類（選填）</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="例如：A2 文法 / 動詞變化"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">解析（選填）</label>
              <input
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="例如：aller 第一人稱單數現在式為 vais"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl px-4 py-2 text-xs text-zinc-400 hover:text-white"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200"
            >
              儲存題目
            </button>
          </div>
        </form>
      )}

      {showImport && (
        <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">JSON 批次匯入題目</h2>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
              >
                <FileUp className="h-3.5 w-3.5" />
                選擇檔案 (.json)
              </button>
            </div>
          </div>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={6}
            placeholder={`[\n  {\n    "question": "Je ___ au café tous les matins.",\n    "options": ["vais", "vas", "va", "allons"],\n    "answer": "vais",\n    "category": "動詞變化",\n    "explanation": "aller 第一人稱單數現在式為 je vais"\n  }\n]`}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-200 placeholder-zinc-600 focus:border-zinc-600 focus:outline-none"
          />
          {importStatus && (
            <div
              className={`flex items-center gap-1.5 text-xs ${
                importStatus.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {importStatus.type === 'ok' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              {importStatus.msg}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-xl px-4 py-2 text-xs text-zinc-400 hover:text-white"
            >
              關閉
            </button>
            <button
              type="button"
              onClick={handleImportJson}
              className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200"
            >
              匯入題目
            </button>
          </div>
        </div>
      )}

      {categories.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-zinc-400">分類篩選：</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'all' ? `全部 (${customQuestions.length})` : cat}
                </option>
              ))}
            </select>
          </div>

          {filteredQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const label = selectedCategory === 'all' ? '全部' : `「${selectedCategory}」`;
                if (window.confirm(`確定要刪除${label}共 ${filteredQuestions.length} 題嗎？`)) {
                  filteredQuestions.forEach((q) => deleteCustomQuestion(q.id));
                  setSelectedCategory('all');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              刪除{selectedCategory === 'all' ? '全部' : '此分類'} ({filteredQuestions.length})
            </button>
          )}
        </div>
      )}

      {filteredQuestions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 py-14 text-center">
          <p className="text-sm text-zinc-400">目前還沒有獨立題目</p>
          <p className="mt-1 text-xs text-zinc-600">
            點擊右上角「新增題目」或「JSON 匯入」即可單獨補充題目
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredQuestions.map((q) => (
            <div
              key={q.id}
              className="flex items-start justify-between gap-4 rounded-xl border border-zinc-800/80 bg-zinc-950 p-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-400">
                    {q.category || '未分類'}
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    對 {q.correct} / 錯 {q.wrong}
                  </span>
                </div>
                <p className="text-sm font-medium text-white">{q.question}</p>
                <p className="text-xs text-emerald-400">答案：{q.answer}</p>
                {q.explanation && <p className="text-xs text-zinc-500">{q.explanation}</p>}
              </div>
              <button
                onClick={() => deleteCustomQuestion(q.id)}
                className="rounded-lg p-1.5 text-zinc-600 transition hover:bg-zinc-900 hover:text-rose-400"
                title="刪除題目"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
