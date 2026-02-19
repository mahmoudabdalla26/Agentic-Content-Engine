import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Gemini Content Lab — Multi-Agent AI Pipeline',
  description:
    'Generate, optimize, and evaluate LinkedIn content using three sequential Gemini AI agents: Writer, Strategist, and Critic.',
  keywords: ['Gemini AI', 'content lab', 'LinkedIn', 'multi-agent', 'AI writing', 'content strategy'],
  authors: [{ name: 'Gemini Content Lab' }],
  openGraph: {
    title: 'Gemini Content Lab',
    description: 'Three-agent AI pipeline for LinkedIn content creation',
    type: 'website',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F7F3EE',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
