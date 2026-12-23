import { describe, expect, it } from 'vitest'
import { commandFor, type Command } from '../src/main/win-exec'
import { detectScripts } from '../src/main/modules/scripts/detect'
import type { Project } from '../src/shared/types'
import { makeTree } from './helpers'

const env = { Path: 'relative;C:\\Program Files\\nodejs;C:\\tools', SystemRoot: 'C:\\Windows' }
const npm = 'C:\\Program Files\\nodejs\\npm.cmd'
const win = (file: string, args: string[], ...files: string[]): Command => commandFor(file, args, env, 'win32', (p) => files.includes(p))

describe('starting commands on Windows', () => {
  it('leaves other platforms alone', () => {
    expect(commandFor('npm', ['run', 'dev'], env, 'darwin')).toEqual({ file: 'npm', args: ['run', 'dev'] })
  })

  it('runs a .cmd through cmd.exe with every part quoted', () => {
    expect(win('npm', ['run', 'dev', 'a & calc', 'C:\\out\\'], npm)).toEqual({
      file: 'C:\\Windows\\System32\\cmd.exe',
      args: ['/d', '/v:off', '/s', '/c', `""${npm}" "run" "dev" "a & calc" "C:\\out\\\\""`],
      windowsVerbatimArguments: true
    })
  })

  it('refuses what quoting cannot protect', () => {
    for (const bad of ['x" & calc', '%PATH%', 'a\ncalc']) expect(() => win('npm', [bad], npm)).toThrow(/double quote/)
  })

  it('runs a real executable directly, whatever its arguments', () => {
    expect(win('cargo', ['"%x"'], 'C:\\tools\\cargo.exe')).toEqual({ file: 'C:\\tools\\cargo.exe', args: ['"%x"'] })
  })

  it('never searches a relative PATH entry or the working folder', () => {
    expect(win('npm', [], 'relative\\npm.cmd', 'npm.cmd')).toEqual({ file: 'npm', args: [] })
  })
})

describe('a Windows virtualenv', () => {
  it('is used for Python scripts', async () => {
    const { root: path, cleanup } = makeTree({ '.venv/Scripts/python.exe': '', 'manage.py': '' })
    const project = { id: 'p', path, kinds: ['python'] } as unknown as Project
    const run = (await detectScripts(project)).find((s) => s.def.name === 'runserver')
    expect(run?.spawn.file).toBe(`${path}/.venv/Scripts/python.exe`)
    cleanup()
  })
})
