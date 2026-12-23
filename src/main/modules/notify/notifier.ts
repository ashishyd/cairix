import type { NotificationSettings } from '@shared/settings-types'
import type { AgentTask, AuditState, NavigateTarget, RunInfo, Schedule } from '@shared/types'
import { auditNotice, crashLoopNotice, inQuietHours, runNotice, scheduleNotice, taskNotice, watchLoopNotice, type Notice } from './rules'

export interface NotifierDeps {
  settings(): NotificationSettings
  /** True while one of Cairix's windows has focus. */
  appFocused(): boolean
  /** Shows the notification. Returns false when the OS can't. `onClick` fires when the user clicks it. */
  show(n: { title: string; body: string }, onClick: () => void): boolean
  navigate(target: NavigateTarget): void
  projectExists(id: string): boolean
  projectName(id: string): string
  /** Saves to the inbox. False when it is a repeat that should stay quiet. */
  record?(notice: Notice): boolean
  now?(): number
  /** True while you have paused banners from the menu bar. */
  paused?(): boolean
}

/** More banners than this in a minute collapse into one. The inbox still has them all. */
const BURST = 3
const BURST_MS = 60_000

/** Decides whether a finished job should raise a macOS notification, and where a click goes. */
export class Notifier {
  private recent: number[] = []

  constructor(private readonly deps: NotifierDeps) {}

  run(info: RunInfo): void {
    this.send(runNotice(info, this.deps.projectExists))
  }
  crashLoop(info: RunInfo, attempts: number): void {
    this.send(crashLoopNotice(info, attempts, this.deps.projectExists))
  }
  watchLoop(info: RunInfo): void {
    this.send(watchLoopNotice(info, this.deps.projectExists))
  }
  schedule(s: Pick<Schedule, 'name' | 'target'>, message: string): void {
    this.send(scheduleNotice(s, message))
  }
  task(task: AgentTask): void {
    this.send(taskNotice(task))
  }
  audit(state: AuditState): void {
    this.send(auditNotice(state, this.deps.projectName(state.projectId)))
  }

  alert(notice: Notice): void {
    this.send(notice)
  }

  /** Always shows (so the user can check macOS permission), whatever the settings say. */
  test(): boolean {
    return this.deps.show({ title: 'Cairix notifications are on', body: 'You will see this when a script fails, or an agent task or audit finishes.' }, () => this.deps.navigate({ kind: 'machine', page: 'runs' }))
  }

  private send(notice: Notice | null): void {
    if (!notice || this.deps.record?.(notice) === false) return
    const s = this.deps.settings()
    if (!s.enabled || !s[notice.kind]) return
    if (s.onlyInBackground && this.deps.appFocused()) return
    const now = (this.deps.now ?? Date.now)()
    if (notice.projectId && s.mutedProjects.includes(notice.projectId)) return
    if (inQuietHours(s.quietFrom, s.quietTo, now) || this.deps.paused?.()) return
    this.recent = this.recent.filter((t) => now - t < BURST_MS)
    this.recent.push(now)
    if (this.recent.length > BURST + 1) return
    if (this.recent.length > BURST) {
      this.deps.show({ title: 'More alerts in Cairix', body: 'Open Cairix to see them all.' }, () => this.deps.navigate({ kind: 'machine', page: 'alerts' }))
      return
    }
    this.deps.show({ title: notice.title, body: notice.body }, () => this.deps.navigate(notice.target))
  }
}
