import { app, Menu, nativeImage, Tray } from 'electron'
import { join } from 'path'
import { trayItems, type TrayActions, type TrayState } from './tray-menu'

let tray: Tray | null = null
let actions: TrayActions | null = null
let state: TrayState = { alerts: [], servers: [], scripts: [], paused: false }
let lastShown = ''

/** Packaged: extraResources land in Contents/Resources. Dev: the project's resources folder. */
export function resourcePath(...parts: string[]): string {
  return app.isPackaged ? join(process.resourcesPath, ...parts) : join(app.getAppPath(), 'resources', ...parts)
}

function apply(): void {
  if (tray && actions) tray.setContextMenu(Menu.buildFromTemplate(trayItems(state, actions)))
}

export function createTray(a: Omit<TrayActions, 'quit'>): void {
  actions = { ...a, quit: () => app.quit() }
  // The black template glyph is invisible on a dark Windows taskbar, so Windows gets the colour icon.
  const image = process.platform === 'win32'
    ? nativeImage.createFromPath(resourcePath('icon.png')).resize({ width: 16, height: 16 })
    : nativeImage.createFromPath(resourcePath('trayTemplate.png'))
  if (process.platform === 'darwin') image.setTemplateImage(true) // macOS tints it for light/dark menu bars
  tray = new Tray(image)
  tray.setToolTip('Cairix')
  apply()
}

/** Beside the icon: listening dev servers, and `!n` for unread alerts. `unread` may exceed the listed alerts. */
export function setTrayStatus(next: TrayState, unread: number, showCount: boolean): void {
  if (!tray) return
  const key = JSON.stringify([next, unread, showCount])
  if (key === lastShown) return // rebuilding would close an open menu
  lastShown = key
  state = next
  tray.setTitle(`${showCount && next.servers.length > 0 ? ` ${next.servers.length}` : ''}${unread > 0 ? ` !${unread}` : ''}`)
  apply()
}
