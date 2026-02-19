'use client'

import { useEffect, useRef } from 'react'

interface ScoreArcProps {
  score: number
}

function getScoreMeta(score: number): {
  label: string
  color: string
  trackColor: string
  description: string
} {
  if (score >= 9) return { label: 'Exceptional', color: '#059669', trackColor: '#ECFDF5', description: 'Viral potential — publish now' }
  if (score >= 8) return { label: 'Excellent', color: '#10B981', trackColor: '#F0FDF9', description: 'Strong — ready to post' }
  if (score >= 7) return { label: 'Strong', color: '#D97706', trackColor: '#FFFBEB', description: 'Solid — minor tweaks recommended' }
  if (score >= 6) return { label: 'Solid', color: '#F59E0B', trackColor: '#FEFCE8', description: 'Publishable with improvements' }
  if (score >= 5) return { label: 'Average', color: '#EF4444', trackColor: '#FEF2F2', description: 'Needs meaningful revision' }
  return { label: 'Needs Work', color: '#DC2626', trackColor: '#FFF5F5', description: 'Major rewrite recommended' }
}

export default function ScoreArc({ score }: ScoreArcProps) {
  const arcRef = useRef<SVGCircleElement>(null)
  const { label, color, trackColor, description } = getScoreMeta(score)

  // SVG arc constants
  const size = 140
  const cx = size / 2
  const cy = size / 2
  const r = 52
  const circumference = 2 * Math.PI * r
  const pct = score / 10
  const dashOffset = circumference * (1 - pct)

  useEffect(() => {
    // Animate stroke from empty to score value
    if (!arcRef.current) return
    const el = arcRef.current
    el.style.strokeDashoffset = String(circumference)
    el.style.transition = 'none'
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.style.transition = 'stroke-dashoffset 1.2s cubic-bezier(0.34, 1.56, 0.64, 1)'
        el.style.strokeDashoffset = String(dashOffset)
      })
    })
  }, [score, circumference, dashOffset])

  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-xs font-mono text-ink-faint uppercase tracking-widest">Quality Score</p>

      {/* Arc */}
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          {/* Background track */}
          <circle
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke="#EDE5D8"
            strokeWidth={10}
          />
          {/* Score arc */}
          <circle
            ref={arcRef}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={color}
            strokeWidth={10}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference}
            style={{ filter: `drop-shadow(0 0 6px ${color}50)` }}
          />
        </svg>

        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="font-display font-bold leading-none"
            style={{ fontSize: 36, color }}
          >
            {score}
          </span>
          <span className="text-ink-faint text-xs font-mono mt-1">/10</span>
        </div>
      </div>

      {/* Score label badge */}
      <div
        className="px-4 py-1.5 rounded-full text-sm font-semibold font-mono"
        style={{ backgroundColor: trackColor, color }}
      >
        {label}
      </div>

      <p className="text-xs text-ink-mid text-center font-mono">{description}</p>

      {/* Segment bar */}
      <div className="flex gap-1">
        {Array.from({ length: 10 }, (_, i) => (
          <div
            key={i}
            className="h-1.5 w-4 rounded-full transition-colors duration-500"
            style={{
              backgroundColor: i < score ? color : '#DFD2BC',
              transitionDelay: `${i * 60}ms`,
            }}
          />
        ))}
      </div>
    </div>
  )
}
