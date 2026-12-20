import { lstatSync, readFileSync } from 'node:fs'
import { trace, type Recording } from '../core/preview.ts'
import { table } from '../core/table.ts'
import { bold, clean, diagnostics, dim, entry } from './terminal.ts'

export function printFrames(result: Recording) {
  console.log(dim('Execution trace · sample inputs only'))
  for (const [i, f] of result.frames.entries()) {
    const number = String(i + 1).padStart(3)
    const at = dim('  L' + String(f.line).padEnd(4))
    console.log(number + at + '  '.repeat(f.depth) + bold(f.kind.padEnd(8)) + clean(f.detail))
  }
  if (result.truncated) console.log(dim('Trace limited to 200 steps.'))
}
export function printTrace(path: string, source: string, json = false, check = false) {
  const result = trace(source, check ? 'check' : 'run')
  if (json) console.log(JSON.stringify({ mode: 'preview', ...result }))
  else {
    printFrames(result)
    if (!result.ok) console.error(diagnostics(path, result.diagnostics))
  }
  return result.ok
}

export function practiceCommand(cmd: 'trace' | 'table', args: string[]) {
  if (cmd === 'trace') {
    if (args.some((a) => !['--json', '--check'].includes(a)))
      throw Error('Usage: unrattle trace [--json] [--check]')
    const { source, path } = entry()
    if (!printTrace(path, source, args.includes('--json'), args.includes('--check'))) process.exitCode = 1
    return
  }
  if (args.length !== 2 || !/^[a-zA-Z_]\w*$/.test(args[0]))
    throw Error('Usage: unrattle table <function> <file.csv>')
  const file = lstatSync(args[1])
  if (!file.isFile() || file.size > 32768) throw Error('Choose a regular CSV file of at most 32 KiB.')
  const result = table(entry().source, args[0], readFileSync(args[1], 'utf8'))
  console.error(
    dim(
      'Practice preview · ' +
        result.data.length +
        ' rows · ' +
        result.checks +
        ' sample checks · no formal proof',
    ),
  )
  process.stdout.write(result.csv)
}
