import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { VocuProvider } from '@/context/VocuContext';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const viewport: Viewport = {
  themeColor: '#09090B',
};

export const metadata: Metadata = {
  title: 'Vocu Français — 個人法文單字與動態出題學習網站',
  description:
    '現代極簡深色模式法文單字學習 Web App：單字集管理、作答記錄驅動的動態防重複出題、首尾字母提示填空、單句克漏字與看中選法／看法選中。',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Vocu Français',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-Hant"
      className={`dark h-full antialiased ${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="min-h-full bg-black font-sans text-zinc-100">
        <VocuProvider>{children}</VocuProvider>
      </body>
    </html>
  );
}
