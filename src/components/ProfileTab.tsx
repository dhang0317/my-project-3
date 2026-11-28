'use client';

import React, { useState } from 'react';
import { useVocu } from '@/context/VocuContext';

export default function ProfileTab() {
  const { profile, updateProfile } = useVocu();
  const [name, setName] = useState(profile.name);
  const [dailyGoal, setDailyGoal] = useState(profile.dailyGoal);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name: name.trim() || '法文學習者', dailyGoal: Number(dailyGoal) || 20 });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1 className="text-lg font-semibold text-white">個人設定</h1>
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-6"
      >
        <div>
          <label className="mb-1.5 block text-xs text-zinc-400">顯示名稱</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-zinc-400">每日目標題數</label>
          <input
            type="number"
            min={5}
            max={200}
            value={dailyGoal}
            onChange={(e) => setDailyGoal(Number(e.target.value))}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white"
          />
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-emerald-400">{saved ? '已儲存設定' : ''}</span>
          <button
            type="submit"
            className="rounded-lg bg-white px-4 py-2 text-xs font-medium text-black hover:bg-zinc-200"
          >
            儲存變更
          </button>
        </div>
      </form>
    </div>
  );
}
