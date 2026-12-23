import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC } from '@shared/ipc'
import type { CairixAPI, Unsubscribe } from '@shared/api'
import type { NavigateTarget } from '@shared/types'

// The preload runs in a sandbox: it may import 'electron' and our own bundled
// constants, nothing else. No zod, no node built-ins. Validation lives in main.

const call =
  <T>(channel: string) =>
  (...args: unknown[]): Promise<T> =>
    ipcRenderer.invoke(channel, ...args) as Promise<T>

function on<T>(channel: string, cb: (payload: T) => void): Unsubscribe {
  const listener = (_e: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

/** Main can send these right after recreating the window, before the page subscribes: keep the last one. */
function held<T>(channel: string): (cb: (payload: T) => void) => Unsubscribe {
  let handler: ((payload: T) => void) | undefined
  let pending: { payload: T } | undefined
  ipcRenderer.on(channel, (_e: IpcRendererEvent, payload: T) => {
    if (handler) handler(payload)
    else pending = { payload }
  })
  return (cb) => {
    handler = cb
    if (pending) cb(pending.payload)
    pending = undefined
    return () => {
      if (handler === cb) handler = undefined
    }
  }
}

const onOpenPalette = held<void>(IPC.uiOpenPalette)
const onNavigate = held<NavigateTarget>(IPC.uiNavigate)

const api: CairixAPI = {
  app: {
    info: call(IPC.appInfo),
    openExternal: call(IPC.appOpenExternal),
    showInFolder: call(IPC.appShowInFolder),
    openInApp: call(IPC.appOpenInApp),
    onOpenPalette: (cb) => onOpenPalette(() => cb()),
    onNavigate: (cb) => onNavigate(cb),
    testNotification: call(IPC.notifyTest)
  },
  settings: {
    get: call(IPC.settingsGet),
    set: call(IPC.settingsSet),
    onChange: (cb) => on(IPC.settingsChanged, cb)
  },
  projects: {
    list: call(IPC.projectsList),
    pickFolder: call(IPC.projectsPickFolder),
    preview: call(IPC.projectsPreview),
    add: call(IPC.projectsAdd),
    remove: call(IPC.projectsRemove),
    rescan: call(IPC.projectsRescan),
    setTrust: call(IPC.projectsSetTrust),
    onChange: (cb) => on(IPC.projectsChanged, cb)
  },
  scripts: {
    list: call(IPC.scriptsList),
    run: call(IPC.scriptsRun),
    stop: call(IPC.scriptsStop),
    openInTerminal: call(IPC.scriptsOpenInTerminal),
    runs: call(IPC.scriptsRuns),
    log: call(IPC.scriptsLog),
    onRunEvent: (cb) => on(IPC.scriptsRunEvent, cb),
    onOutput: (cb) => on(IPC.scriptsOutput, cb),
    checkPorts: call(IPC.scriptsCheckPorts),
    openFile: call(IPC.scriptsOpenFile),
    configs: call(IPC.scriptsConfigs),
    setConfig: call(IPC.scriptsSetConfig),
    onConfigsChange: (cb) => on(IPC.scriptsConfigsChanged, cb)
  },
  ports: {
    scan: call(IPC.portsScan),
    kill: call(IPC.portsKill),
    watch: call(IPC.portsWatch),
    onChange: (cb) => on(IPC.portsChanged, cb)
  },
  changes: {
    get: call(IPC.changesGet),
    review: call(IPC.changesReview),
    overview: call(IPC.changesOverview),
    dismiss: call(IPC.changesDismiss),
    fix: call(IPC.changesFix),
    apply: call(IPC.changesApply),
    undo: call(IPC.changesUndo)
  },
  audit: {
    plan: call(IPC.auditPlan),
    start: call(IPC.auditStart),
    status: call(IPC.auditStatus),
    cancel: call(IPC.auditCancel),
    fix: call(IPC.auditFix),
    dismiss: call(IPC.auditDismiss)
  },
  actions: {
    list: call(IPC.actionsList),
    save: call(IPC.actionsSave),
    delete: call(IPC.actionsDelete),
    preview: call(IPC.actionsPreview),
    run: call(IPC.actionsRun),
    onChange: (cb) => on(IPC.actionsChanged, cb)
  },
  tasks: {
    capabilities: call(IPC.tasksCapabilities),
    list: call(IPC.tasksList),
    start: call(IPC.tasksStart),
    cancel: call(IPC.tasksCancel),
    propose: call(IPC.tasksPropose),
    remove: call(IPC.tasksRemove)
  },
  plugins: {
    list: call(IPC.pluginsList),
    install: call(IPC.pluginsInstall),
    setEnabled: call(IPC.pluginsSetEnabled),
    uninstall: call(IPC.pluginsUninstall),
    render: call(IPC.pluginsRender),
    action: call(IPC.pluginsAction),
    runCommand: call(IPC.pluginsCommand),
    onChange: (cb) => on<void>(IPC.pluginsChanged, () => cb()),
    onNotify: (cb) => on(IPC.pluginsNotify, cb)
  },
  flight: {
    list: call(IPC.flightList),
    sinceGood: call(IPC.flightSinceGood)
  },
  agents: {
    snapshot: call(IPC.agentsSnapshot)
  },
  processes: {
    scan: call(IPC.processesScan),
    stop: call(IPC.processesStop),
    watch: call(IPC.processesWatch),
    onChange: (cb) => on(IPC.processesChanged, cb)
  },
  alerts: {
    list: call(IPC.alertsList),
    markRead: call(IPC.alertsMarkRead),
    clear: call(IPC.alertsClear),
    onChange: (cb) => on(IPC.alertsChanged, cb)
  },
  runs: {
    list: call(IPC.runsList),
    tail: call(IPC.runsTail),
    clear: call(IPC.runsClear),
    onChange: (cb) => on(IPC.runsChanged, cb)
  },
  history: {
    list: call(IPC.historyList),
    rerun: call(IPC.historyRerun),
    runbooks: call(IPC.historyRunbooks),
    saveRunbook: call(IPC.historySaveRunbook),
    ignore: call(IPC.historyIgnore),
    unignore: call(IPC.historyUnignore),
    installHook: call(IPC.historyHookInstall),
    removeHook: call(IPC.historyHookRemove),
    onChange: (cb) => on(IPC.historyChanged, cb)
  },
  env: {
    list: call(IPC.envList),
    drift: call(IPC.envDrift),
    reveal: call(IPC.envReveal),
    set: call(IPC.envSet),
    remove: call(IPC.envRemove),
    create: call(IPC.envCreate),
    addMissing: call(IPC.envAddMissing)
  },
  learn: {
    list: call(IPC.learnList),
    generate: call(IPC.learnGenerate),
    mark: call(IPC.learnMark),
    delete: call(IPC.learnDelete),
    onChange: (cb) => on(IPC.learnChanged, cb)
  },
  git: {
    state: call(IPC.gitState),
    checkout: call(IPC.gitCheckout),
    createBranch: call(IPC.gitCreateBranch),
    stash: call(IPC.gitStash),
    commit: call(IPC.gitCommit),
    push: call(IPC.gitPush),
    pull: call(IPC.gitPull),
    fetch: call(IPC.gitFetch),
    pr: call(IPC.gitPr)
  },
  containers: {
    list: call(IPC.containersList),
    action: call(IPC.containersAction),
    logs: call(IPC.containersLogs)
  },
  slowdown: {
    diagnose: call(IPC.slowdownDiagnose),
    fix: call(IPC.slowdownFix)
  },
  wifi: {
    status: call(IPC.wifiStatus),
    speedTest: call(IPC.wifiSpeedTest),
    saveRouter: call(IPC.wifiSaveRouter),
    readRouterImage: call(IPC.wifiReadRouterImage),
    aiPlan: call(IPC.wifiAiPlan)
  },
  health: {
    scan: call(IPC.healthScan),
    deps: call(IPC.healthDeps),
    clean: call(IPC.healthClean)
  },
  sharedDeps: {
    scan: call(IPC.sharedDepsScan),
    apply: call(IPC.sharedDepsApply),
    prune: call(IPC.sharedDepsPrune)
  },
  schedules: {
    list: call(IPC.schedulesList),
    save: call(IPC.schedulesSave),
    delete: call(IPC.schedulesDelete),
    runNow: call(IPC.schedulesRunNow),
    onChange: (cb) => on(IPC.schedulesChanged, cb)
  }
}

contextBridge.exposeInMainWorld('cairix', api)
