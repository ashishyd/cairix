import { Bell, BellOff, Bot, CheckCheck, Gauge, GitPullRequest, PackageX, Sunrise, KeyRound, Play, Plug, ScanSearch, Sparkles, Trash2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { AlertItem, AlertKind } from '@shared/types'
import { Button, Dialog, EmptyState, IconButton, InlineAlert, PageHeader, Skeleton, StatusDot } from '@/components/ui'
import { cx, timeAgo } from '@/lib/util'
import { unreadCount, useAlertsStore } from '@/stores/alerts-store'
import { useSettingsStore } from '@/stores/settings-store'
import { useUiStore } from '@/stores/ui-store'

const ICON: Record<AlertKind, LucideIcon> = { runs: Play, tasks: Sparkles, audits: ScanSearch, agents: Bot, servers: Plug, mac: Gauge, secrets: KeyRound, checks: GitPullRequest, deps: PackageX, summary: Sunrise }

function Row({ a }: { a: AlertItem }): React.JSX.Element {
  const go = useUiStore((s) => s.go)
  const markRead = useAlertsStore((s) => s.markRead)
  const { settings, patch } = useSettingsStore()
  const muted = !!a.projectId && settings.notifications.mutedProjects.includes(a.projectId)
  const Icon = ICON[a.kind]
  const open = (): void => {
    void markRead([a.id])
    go(a.target)
  }
  const toggleMute = (id: string): void => {
    const list = settings.notifications.mutedProjects
    void patch({ notifications: { mutedProjects: muted ? list.filter((x) => x !== id) : [...list, id] } })
  }
  return (
    <li className="flex items-center gap-3 border-b border-cx-border/60 px-4 last:border-0" style={{ paddingTop: 'var(--cx-row-y)', paddingBottom: 'var(--cx-row-y)' }}>
      <Icon size={15} className="shrink-0 text-cx-muted" aria-hidden />
      <button onClick={open} className="no-drag min-w-0 flex-1 text-left">
        <span className="flex items-center gap-2">
          {!a.read && <StatusDot tone="warning" />}
          <span className={cx('truncate', !a.read && 'font-semibold')}>{a.title}</span>
          {!a.read && <span className="sr-only">unread</span>}
        </span>
        <span className="block truncate text-sm text-cx-muted">{a.body}</span>
      </button>
      {a.projectId && <IconButton icon={muted ? BellOff : Bell} label={muted ? 'Unmute notifications for this project' : 'Mute notifications for this project'} onClick={() => toggleMute(a.projectId!)} />}
      <span className="w-20 shrink-0 text-right text-sm text-cx-faint">{timeAgo(a.at)}</span>
    </li>
  )
}

export function AlertsView(): React.JSX.Element {
  const { alerts, loaded, error, load, markRead, clear } = useAlertsStore()
  const unread = useAlertsStore(unreadCount)
  const [confirmClear, setConfirmClear] = useState(false)
  return (
    <div className="mx-auto max-w-[1040px] px-page-x py-page-y">
      <PageHeader
        title="Alerts"
        subtitle="Everything Cairix has told you, or would have while quiet. Cairix has to be open; it can sit in the menu bar."
        actions={
          <>
            {unread > 0 && <Button icon={CheckCheck} onClick={() => void markRead()}>Mark all read</Button>}
            {alerts.length > 0 && <Button icon={Trash2} onClick={() => setConfirmClear(true)}>Clear</Button>}
          </>
        }
      />
      {error ? (
        <InlineAlert tone="danger">
          Could not read your alerts: {error}{' '}
          <button className="no-drag underline" onClick={() => void load()}>Retry</button>
        </InlineAlert>
      ) : !loaded ? (
        <Skeleton rows={4} />
      ) : alerts.length === 0 ? (
        <EmptyState icon={Bell} title="Nothing to report">
          When an agent waits for you, a server stops, the disk fills up or a secret appears in your changes, it shows up here.
        </EmptyState>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-cx-border bg-cx-raised">
          {alerts.map((a) => (
            <Row key={a.id} a={a} />
          ))}
        </ul>
      )}
      {confirmClear && (
        <Dialog title="Clear all alerts?" onClose={() => setConfirmClear(false)} width={440} footer={<><Button onClick={() => setConfirmClear(false)}>Cancel</Button><Button variant="danger" onClick={() => { void clear(); setConfirmClear(false) }}>Clear</Button></>}>
          <p className="text-cx-muted">This removes the list. It does not change anything on your Mac.</p>
        </Dialog>
      )}
    </div>
  )
}
