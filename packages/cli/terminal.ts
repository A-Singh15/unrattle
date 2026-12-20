import { readFileSync, lstatSync, statSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import type { Diagnostic } from '../core/preview.ts'

const paint = (n: number) => (msg: string) =>
  process.stdout.isTTY && !('NO_COLOR' in process.env) ? '\x1b[' + n + 'm' + msg + '\x1b[0m' : msg
export const green = paint(32),
  red = paint(31),
  bold = paint(1),
  dim = paint(2),
  yellow = paint(33)
export const clean = (s: string) => stripVTControlCharacters(s).replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
export function diagnostics(path: string, errors: Diagnostic[]) {
  return errors
    .map(
      (d) =>
        red(clean(path) + ':' + d.line + ':' + d.column) +
        '  ' +
        clean(d.message) +
        '\n  ' +
        yellow('help') +
        '  ' +
        clean(d.hint),
    )
    .join('\n')
}
export function nativeHelp(error: string) {
  if (/overflow|out of range|too large/i.test(error))
    return 'Check integer bounds. Narrow the input with a justified precondition or branch before the operation.'
  if (/requires|precondition/i.test(error))
    return 'Check the arguments at the call. Prove the callee’s requires clause there.'
  if (/ensures|postcondition/i.test(error))
    return 'Check the result on each return path against the ensures clause. Use ≡ for equality in AnTT.'
  if (/borrow|linear|moved/i.test(error))
    return 'Check the last use of each borrow. A linear value must be consumed once.'
  if (/proof|goal|tactic/i.test(error))
    return 'Read the first open goal and its known facts. An intermediate prove! may isolate the missing fact.'
  if (/type mismatch|expected.*found/i.test(error))
    return 'Compare the declared type, inferred value and function signature at the reported line.'
  if (/bazel|RATTLE_ROOT|linux/i.test(error))
    return 'Run unrattle doctor for setup details. Try --preview for the scalar lessons.'
  return 'Start at the first reported error. Use unrattle ask with a question about that diagnostic.'
}

// Only read the conventional entry point. Never walk repositories or follow links into unrelated files.
export function entry(required = true) {
  for (const path of ['src/main.rt', 'src/lib.rt']) {
    if (!lstatSync(path, { throwIfNoEntry: false })) continue
    if (realpathSync(path) !== resolve(path) || !statSync(path).isFile() || statSync(path).size > 131072)
      throw Error('Expected a regular entry file of at most 128 KiB at ' + path)
    return { path, source: readFileSync(path, 'utf8') }
  }
  if (required) throw Error('No src/main.rt or src/lib.rt. Run this inside an Unrattle project.')
  return { path: '', source: '' }
}
