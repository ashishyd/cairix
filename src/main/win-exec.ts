import { existsSync } from 'fs'
import { win32 } from 'path'

/**
 * What to hand to `spawn` for a command named by a bare word. On Windows `npm`,
 * `pnpm` and `code` are .cmd files, which only cmd.exe can run.
 */
export interface Command {
  file: string
  args: string[]
  windowsVerbatimArguments?: boolean
}

// Inside double quotes cmd.exe still expands %VAR% and a quote ends the quoting, so these cannot be passed safely.
const UNSAFE_FOR_CMD = /["%\r\n\0]/

/** A trailing backslash would otherwise escape the closing quote. */
const quote = (s: string): string => `"${s.replace(/\\+$/, '$&$&')}"`

/** Looks on PATH only, never in the working folder: a project must not be able to plant its own `npm`. */
function findOnPath(name: string, env: NodeJS.ProcessEnv, exists: (path: string) => boolean): string | undefined {
  if (win32.isAbsolute(name)) return name
  for (const dir of (env.Path ?? env.PATH ?? '').split(';')) {
    if (!win32.isAbsolute(dir)) continue
    for (const ext of ['.exe', '.com', '.cmd', '.bat']) {
      const full = win32.join(dir, name + ext)
      if (exists(full)) return full
    }
  }
  return undefined
}

export function commandFor(
  file: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  platform: string = process.platform,
  exists: (path: string) => boolean = existsSync
): Command {
  if (platform !== 'win32') return { file, args }
  const full = findOnPath(file, env, exists)
  if (!full || !/\.(cmd|bat)$/i.test(full)) return { file: full ?? file, args }
  if ([full, ...args].some((a) => UNSAFE_FOR_CMD.test(a))) {
    throw new Error('On Windows this command cannot take arguments that contain a double quote, a percent sign or a line break.')
  }
  return {
    file: win32.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe'),
    args: ['/d', '/v:off', '/s', '/c', `"${[full, ...args].map(quote).join(' ')}"`],
    windowsVerbatimArguments: true
  }
}
