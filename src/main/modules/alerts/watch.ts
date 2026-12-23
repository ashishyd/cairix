import type { NotificationSettings } from '@shared/settings-types'
import type { AgentsSnapshot, ChangesOverviewItem, PortEntry, PortSnapshot, SlowReport } from '@shared/types'
import type { Notice } from '../notify/rules'

const TICK_MS = 10_000
/** The Mac and secret checks start processes, so they run less often. */
const HEAVY_MS = 2 * 60_000
/** A turn shorter than this you were probably watching. */
const LONG_TURN_MS = 60_000
const SERVER_MIN_UP_MS = 2 * 60_000
/** Missing this long counts as stopped, so a restart on file change stays quiet. */
const SERVER_GONE_MS = 20_000
const SLOW_FOR_MS = 5 * 60_000
const PR_MS = 5 * 60_000
/** Start-up is busy enough without an install audit. */
const VULN_FIRST_MS = 5 * 60_000
/** Opened this much later than the chosen time, a "morning" summary is no use. */
const SUMMARY_LATE_MINUTES = 6 * 60

const MIN = 60_000
const HOUR = 60 * MIN

export interface WatchDeps {
  isEnabled(): boolean
  appFocused(): boolean
  agents(): Promise<Pick<AgentsSnapshot, 'sessions' | 'collisions'>>
  ports(): PortSnapshot | undefined
  /** Null while the Slow Mac module is off. */
  slow(): Promise<SlowReport | null>
  changes(): Promise<ChangesOverviewItem[]>
  settings(): Pick<NotificationSettings, 'checks' | 'deps' | 'summary' | 'summaryAt'>
  /** Open pull requests with failing checks. Network. */
  prChecks(): Promise<Array<{ projectId: string; name: string; number: number; url: string; failed: number }>>
  /** Projects with high or critical vulnerabilities. Network. */
  vulns(): Promise<Array<{ projectId: string; name: string; packages: string[] }>>
  /** Null when there is nothing to say. */
  summary(): Promise<string | null>
  emit(n: Notice): void
  now?(): number
}

interface Turn {
  busySince: number
  idleSince?: number
}
interface Seen {
  entry: PortEntry
  firstSeen: number
  missingSince?: number
}

/**
 * Looks at what Cairix already reads, compares it with the last look, and emits
 * an alert only when something changed. Never calls Claude. It lives in main so
 * it keeps working while the window is closed.
 */
export class Watcher {
  private timer?: ReturnType<typeof setInterval>
  private busy = false
  private turns = new Map<string, Turn>()
  private servers = new Map<number, Seen>()
  private slowSince = new Map<string, number>()
  private secretProjects = new Set<string>()
  private heavyAt = 0
  private networkBusy = false
  private prAt = 0
  private failing = new Set<string>()
  private startedAt?: number
  private vulnAt?: number
  private summaryDay = ''

  constructor(private readonly deps: WatchDeps) {}

  start(): void {
    this.timer = setInterval(() => void this.tick(), TICK_MS)
    this.timer.unref()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
  }

  async tick(): Promise<void> {
    if (this.busy) return
    if (!this.deps.isEnabled()) return this.reset()
    this.busy = true
    const now = (this.deps.now ?? Date.now)()
    try {
      // Each check stands alone: one that fails must not silence the rest.
      await this.checkAgents(now).catch(() => undefined)
      this.checkServers(now)
      if (now - this.heavyAt >= HEAVY_MS) {
        const gap = now - this.heavyAt
        this.heavyAt = now
        if (gap > SLOW_FOR_MS) this.slowSince.clear() // asleep or just started: no history to go on
        await this.checkMac(now).catch(() => undefined)
        await this.checkSecrets().catch(() => undefined)
      }
    } finally {
      this.busy = false
    }
    // Outside the busy flag: a slow network must not hold up the local checks.
    await this.checkOptIn(now)
  }

  /** The checks you switch on yourself. None of them runs, or touches the network, while off. */
  private async checkOptIn(now: number): Promise<void> {
    this.startedAt ??= now
    if (this.networkBusy) return
    this.networkBusy = true
    const want = this.deps.settings()
    try {
      if (want.summary) await this.checkSummary(now, want.summaryAt).catch(() => undefined)
      if (want.checks && now - this.prAt >= PR_MS) {
        this.prAt = now
        await this.checkPrs().catch(() => undefined)
      }
      if (want.deps && now - this.startedAt >= VULN_FIRST_MS && (this.vulnAt === undefined || now - this.vulnAt >= 24 * HOUR)) {
        this.vulnAt = now
        await this.checkVulns().catch(() => undefined)
      }
    } finally {
      this.networkBusy = false
    }
  }

  private async checkSummary(now: number, at: string): Promise<void> {
    const d = new Date(now)
    const [h, m] = at.split(':').map(Number)
    const late = d.getHours() * 60 + d.getMinutes() - (h * 60 + m)
    const day = d.toDateString()
    if (late < 0 || late > SUMMARY_LATE_MINUTES || this.summaryDay === day) return
    this.summaryDay = day
    const body = await this.deps.summary()
    if (body) this.deps.emit({ kind: 'summary', key: `summary:${day}`, cooldownMs: 20 * HOUR, title: 'Your morning summary', body, target: { kind: 'machine', page: 'alerts' } })
  }

  private async checkPrs(): Promise<void> {
    const prs = await this.deps.prChecks()
    for (const p of prs.filter((x) => !this.failing.has(x.url))) {
      this.deps.emit({ kind: 'checks', key: `checks:${p.url}`, cooldownMs: 5 * MIN, title: `${p.name}: checks failing on PR #${p.number}`, body: `${p.failed} check${p.failed === 1 ? '' : 's'} failed.`, projectId: p.projectId, target: { kind: 'project', projectId: p.projectId, tab: 'git' } })
    }
    this.failing = new Set(prs.map((p) => p.url))
  }

  private async checkVulns(): Promise<void> {
    for (const p of await this.deps.vulns()) {
      const names = [...p.packages].sort()
      this.deps.emit({ kind: 'deps', key: `vuln:${p.projectId}:${names.join(',')}`, cooldownMs: 30 * 24 * HOUR, title: `${p.name}: vulnerable packages`, body: `High or critical: ${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''}`, projectId: p.projectId, target: { kind: 'project', projectId: p.projectId, tab: 'health' } })
    }
  }

  private reset(): void {
    this.turns.clear()
    this.servers.clear()
    this.slowSince.clear()
    this.secretProjects.clear()
    this.heavyAt = 0
    this.failing.clear()
    this.startedAt = undefined
  }

  private async checkAgents(now: number): Promise<void> {
    const { sessions, collisions } = await this.deps.agents()
    const live = new Set(sessions.map((s) => s.id))
    for (const id of this.turns.keys()) if (!live.has(id)) this.turns.delete(id)

    for (const s of sessions) {
      const turn = this.turns.get(s.id)
      if (s.status === 'busy') this.turns.set(s.id, { busySince: turn?.busySince ?? now })
      else if (s.status === 'idle' && turn) {
        // Two idle looks in a row, so a gap between steps is not reported.
        if (turn.idleSince === undefined) turn.idleSince = now
        else {
          this.turns.delete(s.id)
          if (turn.idleSince - turn.busySince >= LONG_TURN_MS) {
            this.deps.emit({ kind: 'agents', key: `agent:${s.id}`, cooldownMs: 2 * MIN, title: 'Claude Code is waiting for you', body: `${s.projectName ? `${s.projectName} · ` : ''}${s.title}`, projectId: s.projectId, target: { kind: 'machine', page: 'agents' } })
          }
        }
      }
    }

    for (const c of collisions.filter((x) => x.severity === 'warning')) {
      this.deps.emit({ kind: 'agents', key: `collision:${c.repo}:${[...c.sessionIds].sort().join(',')}`, cooldownMs: 6 * HOUR, title: `Two agents are editing ${c.projectName ?? 'the same repository'}`, body: `${c.files.length} shared file${c.files.length === 1 ? '' : 's'}: ${c.files.slice(0, 3).join(', ')}`, target: { kind: 'machine', page: 'agents' } })
    }
  }

  // shortcut: a crash and your own Ctrl+C look the same from outside; narrowed to long-running servers in your projects.
  private checkServers(now: number): void {
    const snap = this.deps.ports()
    if (!snap || snap.error) return
    const here = new Map<number, PortEntry>()
    for (const e of snap.entries) {
      // Scripts Cairix started already report how they ended.
      if ((e.category === 'dev' || e.category === 'database') && !e.protected && !e.runId && e.projectId) here.set(e.port, e)
    }
    for (const [port, entry] of here) this.servers.set(port, { entry, firstSeen: this.servers.get(port)?.firstSeen ?? now })
    for (const [port, seen] of this.servers) {
      if (here.has(port)) continue
      if (seen.missingSince === undefined) {
        if (now - seen.firstSeen < SERVER_MIN_UP_MS) this.servers.delete(port)
        else seen.missingSince = now
        continue
      }
      if (now - seen.missingSince < SERVER_GONE_MS) continue
      this.servers.delete(port)
      if (this.deps.appFocused()) continue // most likely you stopped it from Cairix
      const e = seen.entry
      this.deps.emit({ kind: 'servers', key: `server:${port}`, cooldownMs: 10 * MIN, title: `${e.projectName ?? e.name}: server on port ${port} stopped`, body: `${e.name} is no longer listening.`, projectId: e.projectId, target: { kind: 'project', projectId: e.projectId!, tab: 'scripts' } })
    }
  }

  private async checkMac(now: number): Promise<void> {
    const report = await this.deps.slow()
    if (!report) return
    const high = new Set<string>()
    for (const f of report.findings) {
      const target = { kind: 'machine' as const, page: 'slowdown' }
      if (f.id === 'disk') this.deps.emit({ kind: 'mac', key: 'mac:disk', cooldownMs: 24 * HOUR, title: f.title, body: f.detail, target })
      else if (f.severity === 'high') {
        high.add(f.id)
        const since = this.slowSince.get(f.id) ?? now
        this.slowSince.set(f.id, since)
        if (now - since >= SLOW_FOR_MS) this.deps.emit({ kind: 'mac', key: 'mac:slow', cooldownMs: HOUR, title: f.title, body: f.detail, target })
      }
    }
    for (const id of this.slowSince.keys()) if (!high.has(id)) this.slowSince.delete(id)
  }

  private async checkSecrets(): Promise<void> {
    const items = await this.deps.changes()
    for (const i of items.filter((x) => x.secrets > 0 && !this.secretProjects.has(x.projectId))) {
      this.deps.emit({ kind: 'secrets', key: `secrets:${i.projectId}`, cooldownMs: 24 * HOUR, title: `Possible secret in ${i.name}`, body: 'Uncommitted changes look like they contain a credential. Check before you commit.', projectId: i.projectId, target: { kind: 'project', projectId: i.projectId, tab: 'changes' } })
    }
    this.secretProjects = new Set(items.filter((x) => x.secrets > 0).map((x) => x.projectId))
  }
}
