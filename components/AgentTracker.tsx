'use client'

import type { AgentStatuses, AgentKey } from '@/types'

interface AgentTrackerProps {
  statuses: AgentStatuses
}

const AGENTS: {
  key: AgentKey
  name: string
  role: string
  icon: string
  activeColor: string
  activeBg: string
  activeBorder: string
}[] = [
  {
    key: 'writer',
    name: 'Writer',
    role: 'Drafting post',
    icon: '✍',
    activeColor: '#059669',
    activeBg: '#ECFDF5',
    activeBorder: '#6EE7B7',
  },
  {
    key: 'strategist',
    name: 'Strategist',
    role: 'Optimizing',
    icon: '◎',
    activeColor: '#D97706',
    activeBg: '#FFFBEB',
    activeBorder: '#FCD34D',
  },
  {
    key: 'critic',
    name: 'Critic',
    role: 'Evaluating',
    icon: '◈',
    activeColor: '#DC2626',
    activeBg: '#FEF2F2',
    activeBorder: '#FCA5A5',
  },
]

function StatusDot({ status, color }: { status: string; color: string }) {
  if (status === 'done') {
    return (
      <span className="flex items-center justify-center w-4 h-4 rounded-full" style={{ backgroundColor: color }}>
        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
          <path d="M2 5l2.5 2.5L8 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </span>
    )
  }
  if (status === 'running') {
    return (
      <span className="flex gap-0.5">
        {[0, 1, 2].map(i => (
          <span
            key={i}
            className="w-1 h-1 rounded-full animate-breathe"
            style={{ backgroundColor: color, animationDelay: `${i * 200}ms` }}
          />
        ))}
      </span>
    )
  }
  return <span className="w-1.5 h-1.5 rounded-full bg-canvas-300" />
}

export default function AgentTracker({ statuses }: AgentTrackerProps) {
  const anyActive = Object.values(statuses).some(s => s !== 'idle')
  if (!anyActive) return null

  return (
    <div className="animate-slide-up">
      <p className="text-xs font-mono text-ink-faint uppercase tracking-widest mb-3">
        Agent Pipeline
      </p>
      <div className="flex items-stretch gap-2">
        {AGENTS.map((agent, idx) => {
          const status = statuses[agent.key]
          const isRunning = status === 'running'
          const isDone = status === 'done'
          const isActive = isRunning || isDone

          return (
            <div key={agent.key} className="flex items-center gap-2 flex-1">
              {/* Agent Card */}
              <div
                className="flex-1 rounded-xl border px-3 py-2.5 transition-all duration-500"
                style={
                  isActive
                    ? {
                        backgroundColor: agent.activeBg,
                        borderColor: agent.activeBorder,
                        boxShadow: isDone
                          ? 'none'
                          : `0 0 0 3px ${agent.activeColor}18`,
                      }
                    : {
                        backgroundColor: '#FDFCFA',
                        borderColor: '#EDE5D8',
                      }
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-sm font-mono transition-colors duration-300"
                      style={{ color: isActive ? agent.activeColor : '#C9B99A' }}
                    >
                      {agent.icon}
                    </span>
                    <div>
                      <p
                        className="text-xs font-semibold font-mono leading-none transition-colors duration-300"
                        style={{ color: isActive ? agent.activeColor : '#A8A29E' }}
                      >
                        {agent.name}
                      </p>
                      <p className="text-[10px] text-ink-faint mt-0.5 font-mono">{agent.role}</p>
                    </div>
                  </div>
                  <StatusDot status={status} color={agent.activeColor} />
                </div>
              </div>

              {/* Connector arrow */}
              {idx < AGENTS.length - 1 && (
                <svg
                  className="w-4 h-4 flex-shrink-0 transition-colors duration-500"
                  fill="none"
                  viewBox="0 0 16 16"
                  style={{
                    color:
                      statuses[AGENTS[idx + 1].key] !== 'idle' || isDone
                        ? '#B09C7A'
                        : '#DFD2BC',
                  }}
                >
                  <path
                    d="M3 8h10M9 4l4 4-4 4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
