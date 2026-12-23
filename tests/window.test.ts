import { describe, expect, it, vi } from 'vitest'
import { IPC } from '../src/shared/ipc'

const fake = vi.hoisted(() => {
  const windows: FakeWindow[] = []
  class Emitter {
    private map = new Map<string, Array<(...a: unknown[]) => void>>()
    on(name: string, cb: (...a: unknown[]) => void): void {
      this.map.set(name, [...(this.map.get(name) ?? []), cb])
    }
    once(name: string, cb: (...a: unknown[]) => void): void {
      this.on(name, cb)
    }
    emit(name: string, ...a: unknown[]): void {
      for (const cb of this.map.get(name) ?? []) cb(...a)
    }
  }
  class FakeWindow extends Emitter {
    webContents = Object.assign(new Emitter(), { send: vi.fn(), setWindowOpenHandler: () => undefined, getURL: () => '' })
    show = vi.fn()
    focus = vi.fn()
    restore = (): void => undefined
    isMinimized = (): boolean => false
    isDestroyed = (): boolean => false
    isMaximized = (): boolean => false
    isFullScreen = (): boolean => false
    loadFile = async (): Promise<void> => undefined
    loadURL = async (): Promise<void> => undefined
    constructor() {
      super()
      windows.push(this)
    }
  }
  const preload = { api: undefined as unknown, ipc: new Emitter() }
  return { windows, FakeWindow, preload }
})

vi.mock('electron', () => ({
  app: { getPath: () => '/nonexistent', isPackaged: true, isReady: () => true },
  BrowserWindow: fake.FakeWindow,
  screen: { getAllDisplays: () => [] },
  shell: {},
  contextBridge: { exposeInMainWorld: (_n: string, api: unknown) => void (fake.preload.api = api) },
  ipcRenderer: { on: (c: string, cb: (...a: unknown[]) => void) => fake.preload.ipc.on(c, cb), removeListener: () => undefined, invoke: async () => undefined }
}))
vi.mock('../src/main/settings', () => ({ getSettings: () => ({ vibrancy: false }) }))

describe('the main window', () => {
  it('is recreated when it was closed, and a message waits for the page to load', async () => {
    const { sendToMainWindow, showMainWindow } = await import('../src/main/window')
    showMainWindow() // no window at all
    expect(fake.windows).toHaveLength(1)
    fake.windows[0].emit('closed')

    sendToMainWindow(IPC.uiNavigate, { kind: 'machine', page: 'runs' })
    const win = fake.windows[1]
    expect(win.webContents.send).not.toHaveBeenCalled()
    win.webContents.emit('did-finish-load')
    expect(win.webContents.send).toHaveBeenCalledWith(IPC.uiNavigate, { kind: 'machine', page: 'runs' })

    sendToMainWindow(IPC.uiOpenPalette) // already loaded: sent straight away, no third window
    expect(fake.windows).toHaveLength(2)
    expect(win.webContents.send).toHaveBeenLastCalledWith(IPC.uiOpenPalette, undefined)
  })

  it('preload keeps a navigation that arrives before the page subscribes', async () => {
    await import('../src/preload/index')
    const api = fake.preload.api as import('../src/shared/api').CairixAPI
    fake.preload.ipc.emit(IPC.uiNavigate, {}, { kind: 'machine', page: 'runs' })
    const got: unknown[] = []
    api.app.onNavigate((t) => got.push(t))
    expect(got).toEqual([{ kind: 'machine', page: 'runs' }])
  })
})
