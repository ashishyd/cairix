import { z } from 'zod'
import { IPC } from '@shared/ipc'
import { handle } from '../../ipc'
import type { AlertStore } from './store'

export function registerAlertsHandlers(store: AlertStore): void {
  handle(IPC.alertsList, z.tuple([]), () => store.all())
  handle(IPC.alertsMarkRead, z.tuple([z.array(z.string().max(64)).max(200).optional()]), (ids) => store.markRead(ids))
  handle(IPC.alertsClear, z.tuple([]), () => store.clear())
}
