import type { Metadata } from 'next';
import './globals.css';
import { VocuProvider } from '@/context/VocuContext';

export const metadata: Metadata = {
  title: 'Vocu Français — 個人法文單字與動態出題學習網站',
  description:
    '現代極簡深色模式法文單字學習 Web App：單字集管理、作答記錄驅動的動態防重複出題、首尾字母提示填空、單句克漏字與看中選法／看法選中。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className="dark h-full antialiased">
      <body className="min-h-full bg-black text-zinc-100">
        <VocuProvider>{children}</VocuProvider>
      </body>
    </html>
  );
}
