import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Archivo, Geist_Mono } from 'next/font/google'
import './globals.css'

const archivo = Archivo({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-archivo',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-geist-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'StudyForge — Collaborative Study Group Platform',
  description:
    'Private college study rooms with YouTube playlist checklists, live chat, shared goals, person-to-person LeetCode & Codeforces comparison, synced Pomodoro, whiteboard, AI Study Buddy, and streaks.',
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Reading x-nonce forces dynamic SSR so Next.js attaches the CSP nonce to hydration scripts
  await headers()

  return (
    <html
      lang="en"
      className={`${archivo.variable} ${geistMono.variable}`}
    >
      <body className="min-h-dvh bg-[#0F1115] font-sans text-[#F4F6FB] antialiased">
        {children}
      </body>
    </html>
  )
}
