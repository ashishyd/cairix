import type { NavigateTarget } from '@shared/types'

export interface TrayState {
  /** Unread alerts, newest first. */
  alerts: Array<{ title: string; target: NavigateTarget }>
  servers: Array<{ port: number; name: string }>
  scripts: string[]
  paused: boolean
}

export interface TrayActions {
  show(): void
  go(target: NavigateTarget): void
  /** 0 resumes. */
  pause(ms: number): void
  quit(): void
}

export interface TrayItem {
  label?: string
  type?: 'separator' | 'submenu'
  enabled?: boolean
  accelerator?: string
  click?: () => void
  submenu?: TrayItem[]
}

const SHOWN = 5
const HOUR = 3_600_000
const clip = (s: string): string => (s.length > 60 ? `${s.slice(0, 59)}…` : s)
const line: TrayItem = { type: 'separator' }
const heading = (label: string): TrayItem => ({ label, enabled: false })

/** The menu bar menu as plain data, so it can be tested without Electron. */
export function trayItems(s: TrayState, a: TrayActions): TrayItem[] {
  const more = (n: number): TrayItem[] => (n > SHOWN ? [heading(`and ${n - SHOWN} more`)] : [])
  const needs: TrayItem[] = s.alerts.length
    ? [heading('Needs you'), ...s.alerts.slice(0, SHOWN).map((x) => ({ label: clip(x.title), click: () => a.go(x.target) })), ...(s.alerts.length > SHOWN ? [{ label: 'All alerts…', click: () => a.go({ kind: 'machine', page: 'alerts' }) }] : [])]
    : [heading('Nothing needs you')]
  const running: TrayItem[] = [
    ...(s.servers.length ? [heading('Dev servers'), ...s.servers.slice(0, SHOWN).map((x) => ({ label: `:${x.port}  ${clip(x.name)}`, click: () => a.go({ kind: 'machine', page: 'ports' }) })), ...more(s.servers.length)] : []),
    ...(s.scripts.length ? [heading('Scripts running'), ...s.scripts.slice(0, SHOWN).map((x) => ({ label: clip(x), click: () => a.go({ kind: 'machine', page: 'runs' }) })), ...more(s.scripts.length)] : [])
  ]
  const pause: TrayItem = s.paused
    ? { label: 'Resume banners', click: () => a.pause(0) }
    : { label: 'Pause banners', type: 'submenu', submenu: [{ label: 'For 1 hour', click: () => a.pause(HOUR) }, { label: 'For 8 hours', click: () => a.pause(8 * HOUR) }] }
  return [
    { label: 'Open Cairix', click: () => a.show() },
    line,
    ...needs,
    line,
    ...(running.length ? running : [heading('No dev servers or scripts running')]),
    line,
    pause,
    { label: 'Quit Cairix', accelerator: 'Command+Q', click: () => a.quit() }
  ]
}
