import { describe, expect, it, vi } from 'vitest'
import { trayItems, type TrayState } from '../src/main/tray-menu'

const state = (over: Partial<TrayState> = {}): TrayState => ({ alerts: [], servers: [], scripts: [], paused: false, ...over })
const act = () => ({ show: vi.fn(), go: vi.fn(), pause: vi.fn(), quit: vi.fn() })
const labels = (s: TrayState): string[] => trayItems(s, act()).flatMap((i) => (i.label ? [i.label] : []))

describe('menu bar menu', () => {
  it('says when nothing needs you', () => {
    expect(labels(state())).toEqual(['Open Cairix', 'Nothing needs you', 'No dev servers or scripts running', 'Pause banners', 'Quit Cairix'])
  })
  it('lists alerts, servers and scripts, and opens the right page', () => {
    const a = act()
    const items = trayItems(state({ alerts: [{ title: 'Disk full', target: { kind: 'machine', page: 'slowdown' } }], servers: [{ port: 3000, name: 'web' }], scripts: ['web · dev'] }), a)
    expect(items.map((i) => i.label)).toEqual(expect.arrayContaining(['Needs you', 'Disk full', ':3000  web', 'web · dev']))
    items.find((i) => i.label === 'Disk full')!.click!()
    items.find((i) => i.label === ':3000  web')!.click!()
    expect(a.go.mock.calls).toEqual([[{ kind: 'machine', page: 'slowdown' }], [{ kind: 'machine', page: 'ports' }]])
  })
  it('offers to resume while paused', () => {
    expect(labels(state({ paused: true }))).toContain('Resume banners')
  })
})
