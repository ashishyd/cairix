import { describe, expect, it } from 'vitest'
import { findWrappedFileRefs } from '../src/shared/log-links'

describe('file paths that wrap onto a second terminal row', () => {
  it('are found whole, with the cells they cover', () => {
    const cols = 20
    const text = 'boom at /tmp/web-app/server.js:3:5'
    const rows = [text.slice(0, cols), text.slice(cols).padEnd(cols)]
    const [ref] = findWrappedFileRefs(rows, 7)
    expect([ref.path, ref.line, ref.column]).toEqual(['/tmp/web-app/server.js', 3, 5])
    expect(ref.from).toEqual({ x: 9, y: 7 })
    expect(ref.to).toEqual({ x: 14, y: 8 })
  })
})
