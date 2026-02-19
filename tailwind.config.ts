import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-body)', 'sans-serif'],
        display: ['var(--font-display)', 'serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      colors: {
        canvas: {
          DEFAULT: '#F7F3EE',
          50: '#FDFCFA',
          100: '#F7F3EE',
          200: '#EDE5D8',
          300: '#DFD2BC',
          400: '#C9B99A',
          500: '#B09C7A',
          600: '#8E7A5C',
          700: '#6B5C42',
          800: '#4A3F2E',
          900: '#2C251A',
        },
        ink: {
          DEFAULT: '#1C1917',
          light: '#44403C',
          mid: '#78716C',
          faint: '#A8A29E',
          ghost: '#D6D3D1',
        },
        gemini: {
          DEFAULT: '#1A73E8',
          light: '#4A90E2',
          pale: '#E8F0FE',
          glow: '#1A73E820',
        },
        agent: {
          writer: '#059669',
          writerBg: '#ECFDF5',
          writerBorder: '#6EE7B7',
          strategist: '#D97706',
          strategistBg: '#FFFBEB',
          strategistBorder: '#FCD34D',
          critic: '#DC2626',
          criticBg: '#FEF2F2',
          criticBorder: '#FCA5A5',
        },
        score: {
          low: '#EF4444',
          mid: '#F59E0B',
          high: '#10B981',
        },
      },
      keyframes: {
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'fill-bar': {
          '0%': { width: '0%' },
          '100%': { width: 'var(--bar-width)' },
        },
        breathe: {
          '0%, 100%': { opacity: '0.6', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.05)' },
        },
        'dash-progress': {
          '0%': { strokeDashoffset: 'var(--dash-total)' },
          '100%': { strokeDashoffset: 'var(--dash-offset)' },
        },
        ticker: {
          '0%': { transform: 'translateY(0)' },
          '33%': { transform: 'translateY(-33.33%)' },
          '66%': { transform: 'translateY(-66.66%)' },
          '100%': { transform: 'translateY(-100%)' },
        },
      },
      animation: {
        'slide-up': 'slide-up 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'slide-in-right': 'slide-in-right 0.35s ease-out forwards',
        breathe: 'breathe 2s ease-in-out infinite',
        'dash-progress': 'dash-progress 1s ease-out forwards',
        ticker: 'ticker 3s ease-in-out infinite',
      },
      boxShadow: {
        card: '0 1px 3px rgba(28,25,23,0.06), 0 4px 16px rgba(28,25,23,0.04)',
        'card-hover': '0 4px 12px rgba(28,25,23,0.1), 0 12px 40px rgba(28,25,23,0.08)',
        'input-focus': '0 0 0 3px rgba(26,115,232,0.15)',
        gemini: '0 8px 32px rgba(26,115,232,0.15)',
      },
    },
  },
  plugins: [],
}

export default config
