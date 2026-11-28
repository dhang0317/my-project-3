'use client';

import React, { useState } from 'react';
import { CloudUpload, CloudDownload } from 'lucide-react';
import { useVocu } from '@/context/VocuContext';

export default function ProfileTab() {
  const { profile, syncId, updateProfile, syncToCloud, loadFromCloud } = useVocu();
  const [name, setName] = useState(profile.name);
  const [dailyGoal, setDailyGoal] = useState(profile.dailyGoal);
  const [autoSpeak, setAutoSpeak] = useState(profile.autoSpeak ?? false);
  const [cloudId, setCloudId] = useState(syncId);
  const [saved, setSaved] = useState(false);
  const [cloudStatus, setCloudStatus] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      name: name.trim() || '法文學習者',
      dailyGoal: Number(dailyGoal) || 20,
      autoSpeak,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleUpload = async () => {
    setCloudStatus('同步中...');
    const ok = await syncToCloud(cloudId);
    setCloudStatus(ok ? '已成功備份到 Firebase 雲端！' : '同步失敗，請檢查 Firestore 權限設定。');
  };

  const handleDownload = async () => {
    setCloudStatus('載入中...');
    const ok = await loadFromCloud(cloudId);
    setCloudStatus(ok ? '已從 Firebase 雲端還原資料！' : '找不到該同步 ID 的雲端資料。');
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-lg font-semibold text-white">個人設定與雲端同步</h1>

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
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2.5">
          <span className="text-xs text-zinc-300">測驗作答後自動法語發音</span>
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(e) => setAutoSpeak(e.target.checked)}
            className="h-4 w-4 accent-white"
          />
        </label>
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

      <div className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
        <div>
          <h2 className="text-sm font-semibold text-white">Firebase Firestore 雲端同步</h2>
          <p className="mt-1 text-xs text-zinc-400">
            輸入你的專屬同步 ID，即可跨裝置備份或還原法文單字庫與作答紀錄。
          </p>
        </div>
        <div>
          <label className="mb-1.5 block text-xs text-zinc-400">同步 ID</label>
          <input
            value={cloudId}
            onChange={(e) => setCloudId(e.target.value)}
            placeholder="例如：my-french-vocab"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-sm text-white"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleUpload}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-medium text-black hover:bg-zinc-200"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>備份到雲端</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-600"
          >
            <CloudDownload className="h-3.5 w-3.5" />
            <span>從雲端還原</span>
          </button>
        </div>
        {cloudStatus && <p className="text-xs text-zinc-300">{cloudStatus}</p>}
      </div>
    </div>
  );
}
