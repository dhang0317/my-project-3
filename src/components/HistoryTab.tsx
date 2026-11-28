'use client';

import React from 'react';
import { Check, X, Trash2 } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

export default function HistoryTab() {
  const { history, clearHistory } = useVocu();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-white">作答紀錄</h1>
        {history.length > 0 && (
          <button
            onClick={clearHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:border-red-900 hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>清除紀錄</span>
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 py-14 text-center text-sm text-zinc-500">
          尚無作答紀錄，快去首頁開始一場法文測驗吧！
        </div>
      ) : (
        <div className="divide-y divide-zinc-900 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
          {history.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="flex items-center gap-3">
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full ${
                    item.isCorrect
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-red-500/15 text-red-400'
                  }`}
                >
                  {item.isCorrect ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                </span>
                <div>
                  <div className="text-sm font-medium text-white">{item.word}</div>
                  <div className="text-xs text-zinc-400">{item.meaning}</div>
                </div>
              </div>
              <div className="text-right text-xs text-zinc-500">
                <div>{item.mode}</div>
                <div>{new Date(item.timestamp).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
