/**
 * Static description of every feature module. The renderer maps `id` to a
 * component (modules/registry.tsx) and main maps it to IPC handlers
 * (main/modules/index.ts); this file is the single list both agree on, and
 * what the Settings screen renders for enabling/disabling.
 */
export type ModuleScope = 'project' | 'machine' | 'learn'
export type ModuleStatus = 'ready' | 'planned'

export interface ModuleManifest {
  id: string
  title: string
  description: string
  scope: ModuleScope
  status: ModuleStatus
  defaultEnabled: boolean
}

export const MODULES: ModuleManifest[] = [
  {
    id: 'alerts',
    title: 'Alerts',
    description: 'Watches in the background and tells you when an agent is waiting, a server stops, the disk fills up or a secret appears in your changes.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'scripts',
    title: 'Scripts',
    description: 'One-click package.json, Python, Make and Compose scripts for every project.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'env',
    title: 'Env',
    description: 'View and edit a project\'s .env files, compare them with .env.example, and spot secrets that are not git-ignored.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'git',
    title: 'Git',
    description: 'Branches, ahead/behind, stash, commit and push, and the pull request and checks for the current branch.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'health',
    title: 'Health',
    description: 'Wrong Node/Python/package-manager versions, outdated and vulnerable dependencies, and folders eating disk space.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'shareddeps',
    title: 'Shared deps',
    description: 'Finds packages installed at the same version in several projects and shares one copy on disk to save space.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'review',
    title: 'Review',
    description: 'One workspace for pending changes, agent tasks and audits — fix and learn in place.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'changes',
    title: 'Changes',
    description: 'Automatic review of pending git changes, with one-click fixes and learn links. Lives under Review.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'tasks',
    title: 'Tasks',
    description: 'Give Claude or Cursor a job in plain words. It works in a safe copy and you review the result. Lives under Review.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'audit',
    title: 'Audit',
    description: 'On-demand code audit for bugs, security, performance, accessibility and UX. Lives under Review.',
    scope: 'project',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'ports',
    title: 'Ports',
    description: 'Every dev server listening on localhost, with memory, and a safe kill.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'processes',
    title: 'Processes',
    description: 'Background processes running on your Mac, with memory and CPU, and a safe way to close them.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'keymap',
    title: 'Keymap',
    description: 'Keyboard shortcuts for your operating system: the system, text editing, Finder, browser, terminal and code editor.',
    scope: 'learn',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'learn',
    title: 'Daily learn',
    description: 'A short lesson each day, written by Claude, on the topics and level you choose in Settings.',
    scope: 'learn',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'containers',
    title: 'Containers',
    description: 'Docker containers on this Mac, grouped by Compose project: start, stop, restart and read logs.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'wifi',
    title: 'Wi-Fi',
    description: 'Signal, band, channel crowding and a speed test, with plain steps to make Wi-Fi faster.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'slowdown',
    title: 'Slow Mac',
    description: 'Finds what is slowing this Mac down (runaway processes, memory, disk, heat) and fixes what is safe to fix.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'schedules',
    title: 'Schedules',
    description: 'Run a script or an agent task every few minutes, at a time of day, or when a branch changes.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'runs',
    title: 'Runs',
    description: 'Every script run, kept across restarts: status, duration, output, and how reliable each script is.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'history',
    title: 'Commands',
    description: 'Commands you run in any terminal: how often, what they do, one-click re-run, and a never-track list.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'agents',
    title: 'Agents',
    description: 'Live view of local Claude Code and Cursor agents.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'flight',
    title: 'Flight recorder',
    description: 'What changed in your projects: branch switches, commits, dependency and env changes, failed runs.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'actions',
    title: 'Actions',
    description: 'Your own one-click commands, links and "open in app" shortcuts for projects, ports and findings.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  },
  {
    id: 'plugins',
    title: 'Plugins',
    description: 'Install sandboxed plugins that add widgets, project tabs and commands.',
    scope: 'machine',
    status: 'ready',
    defaultEnabled: true
  }
]

export interface MachineFacts {
  /** `process.platform` */
  platform: string
  claude: boolean
  cursor: boolean
}

const NEEDS_CLAUDE = ['review', 'changes', 'audit', 'learn']
const NEEDS_ANY_AGENT = ['tasks', 'agents']
// shortcut: built on lsof, ps, zsh, du and process starts that cannot run .cmd files; drop an id here once it is ported.
const NOT_ON_WINDOWS = ['health', 'shareddeps', 'ports', 'processes', 'wifi', 'slowdown', 'history', 'agents', 'actions']

/** Module ids that cannot work on this machine, plus `claude` when that CLI is missing. */
export function unavailableModules(m: MachineFacts): string[] {
  return [...new Set([
    ...(m.claude ? [] : ['claude', ...NEEDS_CLAUDE]),
    ...(m.claude || m.cursor ? [] : NEEDS_ANY_AGENT),
    ...(m.platform === 'win32' ? NOT_ON_WINDOWS : [])
  ])]
}

// Set once at start-up in each process (main detects, the page asks main).
let unavailable: ReadonlySet<string> = new Set()
export const setUnavailable = (ids: readonly string[]): void => {
  unavailable = new Set(ids)
}
export const isAvailable = (id: string): boolean => !unavailable.has(id)

/** The module a keyboard command belongs to, if it belongs to one. */
export function commandModule(commandId: string): string | undefined {
  if (commandId === 'review.ai') return 'changes'
  if (commandId === 'tasks.new') return 'tasks'
  if (commandId.startsWith('review.')) return 'review'
  const [group, name] = commandId.split('.')
  if (group !== 'nav' && group !== 'project') return undefined
  return MODULES.some((m) => m.id === name) ? name : undefined
}

export function isModuleEnabled(m: ModuleManifest, enabled: Record<string, boolean>): boolean {
  return m.status === 'ready' && isAvailable(m.id) && (enabled[m.id] ?? m.defaultEnabled)
}
