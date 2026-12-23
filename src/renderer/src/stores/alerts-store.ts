import { create } from 'zustand'
import type { AlertItem } from '@shared/types'
import { errMsg } from '@/lib/util'
import { toast } from './toast-store'

interface AlertsState {
  alerts: AlertItem[]
  loaded: boolean
  error: string | null
  load(): Promise<void>
  markRead(ids?: string[]): Promise<void>
  clear(): Promise<void>
}

export const useAlertsStore = create<AlertsState>((set) => ({
  alerts: [],
  loaded: false,
  error: null,
  load: async () => {
    window.cairix.alerts.onChange((alerts) => set({ alerts }))
    try {
      set({ alerts: await window.cairix.alerts.list(), loaded: true, error: null })
    } catch (e) {
      set({ loaded: true, error: errMsg(e) })
    }
  },
  markRead: async (ids) => {
    try {
      await window.cairix.alerts.markRead(ids)
    } catch (e) {
      toast.error(errMsg(e))
    }
  },
  clear: async () => {
    try {
      await window.cairix.alerts.clear()
    } catch (e) {
      toast.error(errMsg(e))
    }
  }
}))

export const unreadCount = (s: AlertsState): number => s.alerts.filter((a) => !a.read).length
