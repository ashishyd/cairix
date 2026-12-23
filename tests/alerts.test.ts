import { afterEach, describe, expect, it } from 'vitest'
import { AlertStore } from '../src/main/modules/alerts/store'
import { Watcher, type WatchDeps } from '../src/main/modules/alerts/watch'
import { Notifier, type NotifierDeps } from '../src/main/modules/notify/notifier'
import { crashLoopNotice, inQuietHours, runNotice, watchLoopNotice, type Notice } from '../src/main/modules/notify/rules'
import { settingsSchema } from '../src/shared/settings'
import { DEFAULT_NOTIFICATIONS, type NotificationSettings } from '../src/shared/settings-types'
import type { AgentSession, AgentsSnapshot, ChangesOverviewItem, PortEntry, PortSnapshot, SlowFinding } from '../src/shared/types'
import { makeTree } from './helpers'

const cleanups: Array<() => void> = []
afterEach(() => {
  while (cleanups.length) cleanups.pop()!()
})
const dir = (): string => {
  const t = makeTree({ x: '' })
  cleanups.push(t.cleanup)
  return t.root
}

const notice = (over: Partial<Notice> = {}): Notice => ({ kind: 'servers', title: 'Server stopped', body: 'b', target: { kind: 'machine', page: 'ports' }, ...over })

describe('the alert inbox', () => {
  it('keeps alerts across restarts, newest first, and marks them read', () => {
    const d = dir()
    const s = new AlertStore(d)
    s.add(notice({ title: 'one' }), 1)
    s.add(notice({ title: 'two' }), 2)
    expect(new AlertStore(d).all().map((a) => a.title)).toEqual(['two', 'one'])
    s.markRead([s.all()[0].id])
    expect(s.unread()).toBe(1)
    s.markRead()
    expect(s.unread()).toBe(0)
    s.clear()
    expect(new AlertStore(d).all()).toEqual([])
  })
  it('refuses the same problem again within its cooldown', () => {
    const s = new AlertStore(dir())
    const n = notice({ key: 'server:3000', cooldownMs: 1000 })
    expect(s.add(n, 0)).toBe(true)
    expect(s.add(n, 999)).toBe(false)
    expect(s.add(n, 1000)).toBe(true)
  })
  it('masks tokens and keeps at most 200', () => {
    const s = new AlertStore(dir())
    s.add(notice({ body: 'run --api-key sk-abcdefghijklmnopqrstuvwxyz' }), 0)
    expect(s.all()[0].body).not.toContain('sk-abcdefghijklmnop')
    for (let i = 0; i < 210; i++) s.add(notice(), i)
    expect(s.all()).toHaveLength(200)
  })
})

describe('which project an alert can mute', () => {
  const run = { runId: 'r', scriptId: 's', projectId: 'p1', projectName: 'web', scriptName: 'dev', command: 'x', pid: 1, startedAt: 0, endedAt: 1, status: 'failed' as const, exitCode: 1, ports: [] }
  it('tags crash loops like other runs, and leaves Commands runs untagged', () => {
    const yes = (): boolean => true
    for (const n of [runNotice(run, yes)!, crashLoopNotice(run, 5, yes), watchLoopNotice(run, yes)]) expect(n.projectId).toBe('p1')
    expect(runNotice({ ...run, projectId: 'history' }, yes)!.projectId).toBeUndefined()
  })
})

describe('banners', () => {
  const make = (over: Partial<NotificationSettings> = {}): { n: Notifier; shown: string[]; recorded: string[]; at: (t: number) => void } => {
    let now = new Date(2025, 0, 15, 12, 0).getTime()
    const shown: string[] = []
    const recorded: string[] = []
    const deps: NotifierDeps = {
      settings: () => ({ ...DEFAULT_NOTIFICATIONS, ...over }),
      appFocused: () => false,
      show: ({ title }) => (shown.push(title), true),
      navigate: () => undefined,
      projectExists: () => true,
      projectName: () => 'p',
      now: () => now,
      record: (x) => (recorded.push(x.title), x.key !== 'seen')
    }
    return { n: new Notifier(deps), shown, recorded, at: (t) => void (now = t) }
  }

  it('records every alert, even when its banner is off, muted or in quiet hours', () => {
    for (const settings of [{ servers: false }, { mutedProjects: ['p1'] }, { quietFrom: '11:00', quietTo: '13:00' }, { enabled: false }]) {
      const h = make(settings)
      h.n.alert(notice({ projectId: 'p1' }))
      expect([h.recorded.length, h.shown.length], JSON.stringify(settings)).toEqual([1, 0])
    }
  })
  it('shows nothing for a repeat the inbox refused', () => {
    const h = make()
    h.n.alert(notice({ key: 'seen' }))
    expect(h.shown).toEqual([])
  })
  it('collapses a burst into one "more alerts" banner', () => {
    const h = make()
    for (let i = 0; i < 8; i++) h.n.alert(notice({ title: `n${i}` }))
    expect(h.shown).toEqual(['n0', 'n1', 'n2', 'More alerts in Cairix'])
    h.at(new Date(2025, 0, 15, 12, 2).getTime())
    h.n.alert(notice({ title: 'later' }))
    expect(h.shown.at(-1)).toBe('later')
  })
  it('understands quiet hours that cross midnight', () => {
    const at = (h: number): number => new Date(2025, 0, 15, h, 0).getTime()
    expect(inQuietHours('22:00', '07:00', at(23))).toBe(true)
    expect(inQuietHours('22:00', '07:00', at(6))).toBe(true)
    expect(inQuietHours('22:00', '07:00', at(12))).toBe(false)
    expect(inQuietHours('', '07:00', at(6))).toBe(false)
  })
  it('keeps the choices in a settings file written before alerts existed', () => {
    const old = { notifications: { enabled: false, onlyInBackground: false, runs: false, tasks: true, audits: true } }
    expect(settingsSchema.parse(old).notifications).toMatchObject({ enabled: false, runs: false, agents: true, quietFrom: '', mutedProjects: [] })
  })
})

const session = (status: AgentSession['status']): AgentSession => ({ id: 's1', kind: 'claude', pid: 1, title: 'Fix login', cwd: '/x', projectId: 'p1', projectName: 'web', status, startedAt: 0, rssKb: 0, cpu: 0 })
const server = (over: Partial<PortEntry> = {}): PortEntry => ({ port: 3000, address: '*', exposed: false, pid: 2, ppid: 1, pgid: 2, name: 'node', cmdline: 'node', user: 'u', rssKb: 1, category: 'dev', protected: false, projectId: 'p1', projectName: 'web', ...over }) as PortEntry
const slow = (id: string, severity: SlowFinding['severity'] = 'high'): SlowFinding => ({ id, severity, title: `${id} title`, detail: 'd' })

function watch(over: Partial<WatchDeps> = {}) {
  let t = 1_000_000
  const world = { sessions: [] as AgentSession[], collisions: [] as AgentsSnapshot['collisions'], ports: [] as PortEntry[], findings: [] as SlowFinding[], changes: [] as ChangesOverviewItem[], focused: false, enabled: true, net: { checks: false, deps: false, summary: false, summaryAt: '09:00' }, prs: [] as Array<{ projectId: string; name: string; number: number; url: string; failed: number }>, vulns: [] as Array<{ projectId: string; name: string; packages: string[] }>, summary: null as string | null }
  const out: Notice[] = []
  const w = new Watcher({
    now: () => t,
    isEnabled: () => world.enabled,
    appFocused: () => world.focused,
    agents: async () => ({ sessions: world.sessions, collisions: world.collisions }),
    ports: () => ({ at: t, entries: world.ports, devRssKb: 0, tookMs: 1 }) as PortSnapshot,
    slow: async () => ({ at: t, cores: 8, load1: 1, findings: world.findings }),
    changes: async () => world.changes,
    settings: () => world.net,
    prChecks: async () => world.prs,
    vulns: async () => world.vulns,
    summary: async () => world.summary,
    emit: (n) => out.push(n),
    ...over
  })
  const run = async (ms: number): Promise<void> => {
    for (let passed = 0; passed < ms; passed += 10_000) {
      t += 10_000
      await w.tick()
    }
  }
  return { world, out, run, set: (x: number) => void (t = x), titles: () => out.map((n) => n.title) }
}

describe('the watcher', () => {
  it('says an agent is waiting only after a long turn', async () => {
    const h = watch()
    h.world.sessions = [session('busy')]
    await h.run(30_000)
    h.world.sessions = [session('idle')]
    await h.run(30_000)
    expect(h.out).toEqual([]) // a short turn: you were probably watching
    h.world.sessions = [session('busy')]
    await h.run(90_000)
    h.world.sessions = [session('idle')]
    await h.run(60_000)
    expect(h.titles()).toEqual(['Claude Code is waiting for you'])
    expect(h.out[0]).toMatchObject({ kind: 'agents', key: 'agent:s1', projectId: 'p1' })
  })
  it('warns when two working agents share files', async () => {
    const h = watch()
    h.world.collisions = [{ repo: '/r', projectName: 'web', sessionIds: ['b', 'a'], files: ['x.ts'], severity: 'warning' }]
    await h.run(10_000)
    expect(h.out[0]).toMatchObject({ kind: 'agents', key: 'collision:/r:a,b' })
  })
  it('reports a long-running project server that disappears, but not a quick restart', async () => {
    const h = watch()
    h.world.ports = [server()]
    await h.run(150_000)
    h.world.ports = []
    await h.run(10_000)
    h.world.ports = [server({ pid: 9 })]
    await h.run(30_000)
    expect(h.out).toEqual([])
    h.world.ports = []
    await h.run(60_000)
    expect(h.titles()).toEqual(['web: server on port 3000 stopped'])
  })
  it('ignores servers Cairix ran, short-lived ones, unknown ones, and stops while you are in Cairix', async () => {
    for (const [name, entry, upFor] of [['own run', server({ runId: 'r' }), 150_000], ['short', server(), 30_000], ['no project', server({ projectId: undefined }), 150_000]] as const) {
      const h = watch()
      h.world.ports = [entry]
      await h.run(upFor)
      h.world.ports = []
      await h.run(60_000)
      expect(h.out, name).toEqual([])
    }
    const h = watch()
    h.world.ports = [server()]
    await h.run(150_000)
    h.world.focused = true
    h.world.ports = []
    await h.run(60_000)
    expect(h.out).toEqual([])
  })
  it('reports a full disk at once and slowness only when it lasts five minutes', async () => {
    const h = watch()
    h.world.findings = [slow('disk', 'medium'), slow('memory')]
    await h.run(10_000)
    expect(h.out.map((n) => n.key)).toEqual(['mac:disk'])
    await h.run(6 * 60_000)
    expect(h.out.filter((n) => n.key === 'mac:slow').length).toBeGreaterThan(0)
  })
  it('reports a secret once when it appears in uncommitted changes', async () => {
    const h = watch()
    h.world.changes = [{ projectId: 'p1', name: 'web', files: 1, errors: 1, warnings: 0, secrets: 1 }]
    await h.run(5 * 60_000)
    expect(h.titles()).toEqual(['Possible secret in web'])
  })
  it('does nothing while switched off', async () => {
    const h = watch()
    h.world.enabled = false
    h.world.findings = [slow('disk')]
    await h.run(60_000)
    expect(h.out).toEqual([])
  })
})

describe('network checks and the morning summary', () => {
  const failing = { projectId: 'p1', name: 'web', number: 7, url: 'u', failed: 2 }
  const vuln = { projectId: 'p1', name: 'web', packages: ['minimist'] }

  it('asks nothing while they are off', async () => {
    let asked = 0
    const h = watch({ prChecks: async () => (asked++, [failing]), vulns: async () => (asked++, [vuln]), summary: async () => (asked++, 'x') })
    await h.run(10 * 60_000)
    expect([asked, h.out.length]).toEqual([0, 0])
  })
  it('reports failing PR checks once, and again only after they pass and fail', async () => {
    const h = watch()
    h.world.net.checks = true
    h.world.prs = [failing]
    await h.run(11 * 60_000)
    expect(h.titles()).toEqual(['web: checks failing on PR #7'])
    h.world.prs = []
    await h.run(6 * 60_000)
    h.world.prs = [failing]
    await h.run(6 * 60_000)
    expect(h.out).toHaveLength(2)
  })
  it('checks vulnerabilities once a day, after start-up has settled', async () => {
    const h = watch()
    h.world.net.deps = true
    h.world.vulns = [vuln]
    await h.run(4 * 60_000)
    expect(h.out).toEqual([])
    await h.run(10 * 60_000)
    expect(h.titles()).toEqual(['web: vulnerable packages'])
    expect(h.out[0].key).toBe('vuln:p1:minimist')
  })
  it('sends one summary a day, at the chosen time, not hours later', async () => {
    const h = watch()
    Object.assign(h.world.net, { summary: true })
    h.world.summary = '1 failed run'
    h.set(new Date(2025, 0, 15, 8, 58).getTime())
    await h.run(60_000)
    expect(h.out).toEqual([])
    await h.run(5 * 60_000)
    expect(h.titles()).toEqual(['Your morning summary'])
    h.set(new Date(2025, 0, 16, 18, 0).getTime())
    await h.run(60_000)
    expect(h.out).toHaveLength(1)
  })
})

describe('pausing banners', () => {
  it('records but shows nothing while paused', () => {
    const shown: string[] = []
    const recorded: string[] = []
    const n = new Notifier({ settings: () => DEFAULT_NOTIFICATIONS, appFocused: () => false, show: ({ title }) => (shown.push(title), true), navigate: () => undefined, projectExists: () => true, projectName: () => 'p', record: (x) => (recorded.push(x.title), true), paused: () => true })
    n.alert(notice())
    expect([recorded.length, shown.length]).toEqual([1, 0])
  })
})
