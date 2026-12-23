import { randomUUID } from 'crypto'
import { join } from 'path'
import { z } from 'zod'
import { redactTokens } from '@shared/redact'
import type { AlertItem } from '@shared/types'
import { readJson, writeJsonAtomic } from '../../json-store'
import type { Notice } from '../notify/rules'

const MAX_ALERTS = 200

const alert = z.object({
  id: z.string(),
  key: z.string().optional(),
  kind: z.enum(['runs', 'tasks', 'audits', 'agents', 'servers', 'mac', 'secrets', 'checks', 'deps', 'summary']),
  title: z.string(),
  body: z.string(),
  target: z.discriminatedUnion('kind', [z.object({ kind: z.literal('project'), projectId: z.string(), tab: z.string() }), z.object({ kind: z.literal('machine'), page: z.string() })]),
  projectId: z.string().optional(),
  at: z.number(),
  read: z.boolean()
})
const file = z.object({ version: z.literal(1), alerts: z.array(alert) })

/** The inbox: every alert Cairix raised, newest first, so a missed banner is not lost. */
export class AlertStore {
  private list: AlertItem[]
  private readonly path: string

  constructor(dir: string, private readonly onChange: () => void = () => undefined) {
    this.path = join(dir, 'alerts.json')
    this.list = readJson<z.infer<typeof file>>(this.path, file, () => ({ version: 1, alerts: [] })).alerts
  }

  all(): AlertItem[] {
    return this.list
  }

  unread(): number {
    return this.list.filter((a) => !a.read).length
  }

  /** False when the same problem (same key) was raised within its cooldown. */
  add(n: Notice, now = Date.now()): boolean {
    if (n.key && this.list.some((a) => a.key === n.key && now - a.at < (n.cooldownMs ?? 0))) return false
    const item: AlertItem = { id: randomUUID(), key: n.key, kind: n.kind, title: redactTokens(n.title), body: redactTokens(n.body), target: n.target, projectId: n.projectId, at: now, read: false }
    this.list = [item, ...this.list].slice(0, MAX_ALERTS)
    this.persist()
    return true
  }

  /** Marks the given alerts read, or all of them. */
  markRead(ids?: string[]): void {
    this.list = this.list.map((a) => (!ids || ids.includes(a.id) ? { ...a, read: true } : a))
    this.persist()
  }

  clear(): void {
    this.list = []
    this.persist()
  }

  private persist(): void {
    writeJsonAtomic(this.path, { version: 1, alerts: this.list })
    this.onChange()
  }
}
