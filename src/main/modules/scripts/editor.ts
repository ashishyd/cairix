import { execFile } from 'child_process'
import { spawnEnv } from '../../shell-env'
import { commandFor } from '../../win-exec'

export interface EditorAttempt {
  file: string
  args: string[]
}

/**
 * The commands to try, in order, to open a file at a line. `cursor` and `code`
 * understand `--goto file:line:col`; the last resort opens the file in the
 * system's default editor, or Notepad on Windows (no line). `CAIRIX_EDITOR_BIN` replaces all of this in tests.
 */
export function editorAttempts(path: string, line?: number, column?: number, override = process.env.CAIRIX_EDITOR_BIN): EditorAttempt[] {
  const target = line ? `${path}:${line}${column ? `:${column}` : ''}` : path
  if (override) return [{ file: override, args: ['--goto', target] }]
  return [
    { file: 'cursor', args: ['--goto', target] },
    { file: 'code', args: ['--goto', target] },
    process.platform === 'win32' ? { file: 'notepad', args: [path] } : { file: 'open', args: ['-t', path] }
  ]
}

/** Opens the file with the first editor that exists. Resolves to the command that worked. */
export async function openInEditor(path: string, line?: number, column?: number): Promise<string> {
  const env = await spawnEnv()
  let last: Error | null = null
  for (const a of editorAttempts(path, line, column)) {
    try {
      const cmd = commandFor(a.file, a.args, env)
      // Notepad stays open until the user closes it, so it gets no time limit.
      const timeout = a.file === 'notepad' ? 0 : 10_000
      await new Promise<void>((resolve, reject) => {
        const child = execFile(cmd.file, cmd.args, { env, timeout, windowsVerbatimArguments: cmd.windowsVerbatimArguments }, (err) => (err ? reject(err) : resolve()))
        if (a.file === 'notepad') child.once('spawn', () => resolve())
      })
      return a.file
    } catch (e) {
      last = e as Error
    }
  }
  throw new Error(`Could not open the file in an editor${last ? `: ${last.message.split('\n')[0]}` : ''}.`)
}
