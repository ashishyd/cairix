import { useEffect, useRef, useState } from 'react'
import { MODULES, isAvailable, isModuleEnabled } from '@shared/modules'
import { macState, type MacStreak } from '@shared/mac-state'
import { cx } from '@/lib/util'
import { busyCount, useAgentsStore } from '@/stores/agents-store'
import { countServers, usePortsStore } from '@/stores/ports-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useUiStore } from '@/stores/ui-store'
import { StatusDot } from './ui'

const POLL_MS = 60_000

/** The worst thing the Slow Mac check found, or null before the first answer. Polls only while visible. */
function useMacState(enabled: boolean): 'fine' | 'slow' | 'bad' | null {
  const [state, setState] = useState<'fine' | 'slow' | 'bad' | null>(null)
  const streak = useRef<MacStreak>({ count: 0, at: 0 })
  useEffect(() => {
    if (!enabled) return
    const check = (): void => {
      if (!document.hidden) window.cairix.slowdown.diagnose().then((report) => {
        const next = macState(streak.current, report.findings, Date.now())
        streak.current = next.streak
        setState(next.state)
      }, () => undefined)
    }
    check()
    const timer = setInterval(check, POLL_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [enabled])
  return state
}

function Pill({ onClick, children, title }: { onClick: () => void; children: React.ReactNode; title: string }): React.JSX.Element {
  return (
    <button onClick={onClick} title={title} className={cx('no-drag inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-sm text-cx-muted transition-colors hover:bg-cx-hover hover:text-cx-text')}>
      {children}
    </button>
  )
}

/** Three glanceable facts in the top bar. Each opens the page that explains it. */
export function StatusPills(): React.JSX.Element {
  const go = useUiStore((s) => s.go)
  const enabledModules = useSettingsStore((s) => s.settings.enabledModules)
  const servers = countServers(usePortsStore((s) => s.snapshot))
  const working = busyCount(useAgentsStore((s) => s.snapshot))
  const slowOn = isModuleEnabled(MODULES.find((m) => m.id === 'slowdown')!, enabledModules)
  const mac = useMacState(slowOn)
  const macLabel = { fine: 'Mac is fine', slow: 'Mac is slowing', bad: 'Mac is struggling' }

  return (
    <div className="no-drag flex items-center gap-0.5">
      {slowOn && mac && (
        <Pill title="Open Slow Mac" onClick={() => go({ kind: 'machine', page: 'slowdown' })}>
          <StatusDot tone={mac === 'fine' ? 'success' : mac === 'slow' ? 'warning' : 'danger'} />
          {macLabel[mac]}
        </Pill>
      )}
      {isAvailable('ports') && (
        <Pill title="Open Ports" onClick={() => go({ kind: 'machine', page: 'ports' })}>
          <span className="font-medium tabular-nums text-cx-text">{servers}</span> {servers === 1 ? 'server' : 'servers'}
        </Pill>
      )}
      {working > 0 && isAvailable('agents') && (
        <Pill title="Open Agents" onClick={() => go({ kind: 'machine', page: 'agents' })}>
          <StatusDot tone="warning" pulse />
          {working} {working === 1 ? 'agent' : 'agents'} working
        </Pill>
      )}
    </div>
  )
}
