'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X, Sparkles, Key, Send, Trash2 } from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface GeminiModalProps {
  onClose: () => void;
}

const QUICK_PROMPTS = [
  '法文名詞的陰陽性怎麼分辨？',
  '給我 5 個巴黎咖啡廳點餐常用句',
  '幫我出 3 題 A1 法文文法選擇題',
];

export default function GeminiModal({ onClose }: GeminiModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Bonjour ! 我是你的 Gemini 法文家教。你可以問我任何法文文法、動詞變化、發音規則，或請我幫你出題練習。',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('vocu_fr_gemini_key') || '';
      setApiKey(saved);
      if (!saved) setShowKeyInput(true);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSaveKey = () => {
    try {
      localStorage.setItem('vocu_fr_gemini_key', apiKey.trim());
      setKeySaved(true);
      setTimeout(() => {
        setKeySaved(false);
        setShowKeyInput(false);
      }, 1000);
    } catch {
      // ignore
    }
  };

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: content }];
    setMessages(nextMessages);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.slice(-12),
          apiKey: apiKey.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: `⚠️ ${data.error || '連線失敗'}` },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: '⚠️ 網路或伺服器錯誤，請稍後再試。' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-white" />
            <h2 className="text-sm font-semibold text-white">Gemini 法文對話視窗</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowKeyInput((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 hover:border-zinc-600 hover:text-white"
              title="設定 Gemini API Key"
            >
              <Key className="h-3.5 w-3.5" />
              <span>API Key</span>
            </button>
            <button
              onClick={() =>
                setMessages([
                  {
                    role: 'assistant',
                    text: '對話已重設！請問有什麼法文問題想問我嗎？',
                  },
                ])
              }
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
              title="清除對話"
            >
              <Trash2 className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
              aria-label="關閉"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Collapsible API Key Bar */}
        {showKeyInput && (
          <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900/60 px-5 py-2.5">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="貼上你的 Gemini API Key（AIza...）"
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
        )}

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-white text-black'
                    : 'border border-zinc-800 bg-zinc-900 text-zinc-100'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs text-zinc-400">
                Gemini 思考中...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Prompts */}
        {messages.length <= 2 && (
          <div className="flex flex-wrap gap-1.5 border-t border-zinc-900 px-5 py-2.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 border-t border-zinc-800 bg-zinc-950 px-4 py-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="輸入任何法文問題或練習需求..."
            className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:border-zinc-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-black transition hover:bg-zinc-200 disabled:opacity-40"
            aria-label="送出"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
