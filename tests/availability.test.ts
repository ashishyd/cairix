import { afterEach, describe, expect, it } from 'vitest'
import { availableToAdd, widgetAvailable } from '../src/shared/dashboard'
import { commandModule, isModuleEnabled, MODULES, setUnavailable, unavailableModules } from '../src/shared/modules'
import { onboardingSteps } from '../src/shared/onboarding'
import { isReviewGrouped } from '../src/shared/review'
import { windowsClaude } from '../src/main/modules/changes/ai'
import { Scheduler } from '../src/main/modules/schedules/service'
import type { ScheduleStore } from '../src/main/modules/schedules/store'

const mac = (claude: boolean, cursor: boolean): string[] => unavailableModules({ platform: 'darwin', claude, cursor })
const enabled = (): string[] => MODULES.filter((m) => isModuleEnabled(m, {})).map((m) => m.id)

afterEach(() => setUnavailable([]))

describe('what a machine can run', () => {
  it('hides nothing on a Mac with Claude', () => {
    expect(mac(true, false)).toEqual([])
  })

  it('hides every AI feature when no agent CLI is installed', () => {
    setUnavailable(mac(false, false))
    for (const id of ['review', 'changes', 'audit', 'learn', 'tasks', 'agents']) expect(enabled()).not.toContain(id)
    expect(enabled()).toContain('git')
    expect(isReviewGrouped({})).toBe(false)
    expect(availableToAdd([])).not.toContain('agents')
    expect(widgetAvailable('changes')).toBe(false)
    expect(onboardingSteps({ hasFolder: true, trusted: true, ranScript: false, openedChanges: false, openedTasks: false, dismissed: false }).map((s) => s.id)).toEqual(['add', 'trust', 'run'])
  })

  it('keeps tasks and agents when only Cursor is installed', () => {
    setUnavailable(mac(false, true))
    expect(enabled()).toContain('tasks')
    expect(enabled()).toContain('agents')
    expect(enabled()).not.toContain('changes')
  })

  it('hides the Mac-only modules on Windows and leaves the portable ones', () => {
    setUnavailable(unavailableModules({ platform: 'win32', claude: true, cursor: false }))
    for (const id of ['ports', 'processes', 'wifi', 'slowdown', 'history']) expect(enabled()).not.toContain(id)
    for (const id of ['scripts', 'schedules', 'runs', 'env', 'git', 'review', 'changes', 'audit', 'tasks', 'containers']) expect(enabled()).toContain(id)
  })

  it('knows which module a shortcut belongs to', () => {
    expect(commandModule('nav.learn')).toBe('learn')
    expect(commandModule('project.audit')).toBe('audit')
    expect(commandModule('review.ai')).toBe('changes')
    expect(commandModule('nav.home')).toBeUndefined()
    expect(commandModule('project.tab.next')).toBeUndefined()
  })
})

describe('finding Claude on Windows', () => {
  const env = { Path: 'C:\\tools;C:\\npm', USERPROFILE: 'C:\\Users\\me' }
  const find = (...files: string[]): string => windowsClaude(env, (p) => files.includes(p))

  it('takes claude.exe from PATH or the native install folder', () => {
    expect(find('C:\\tools\\claude.exe')).toBe('C:\\tools\\claude.exe')
    expect(find('C:\\Users\\me\\.local\\bin\\claude.exe')).toBe('C:\\Users\\me\\.local\\bin\\claude.exe')
  })

  it('looks behind the npm .cmd shim, which cannot be started without a shell', () => {
    const exe = 'C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe'
    expect(find('C:\\npm\\claude.cmd', exe)).toBe(exe)
    expect(find('C:\\npm\\claude.cmd')).toBe('claude')
  })
})

describe('agent schedules without an agent CLI', () => {
  it('are left alone, not run and not reported as failures', async () => {
    let started = 0
    const records: unknown[] = []
    const store = {
      all: () => [{ id: 's', name: 'Summary', enabled: true, createdAt: 0, trigger: { kind: 'every', minutes: 1 }, target: { kind: 'task', projectId: 'p', prompt: 'x', agent: 'claude' } }],
      record: (...r: unknown[]) => void records.push(r),
      agentRunsOn: () => 0,
      countAgentRun: () => undefined
    } as unknown as ScheduleStore
    const scheduler = new Scheduler(store, { isScriptActive: () => false, startScript: async () => undefined, startTask: async () => void started++, headOf: async () => undefined, canRunTasks: async () => false, now: () => 3_600_000 })
    await scheduler.tick()
    expect(started).toBe(0)
    expect(records).toEqual([])
  })
})
