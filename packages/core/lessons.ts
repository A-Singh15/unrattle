import type { Lesson } from '../knowledge-base/index.ts'
import { evaluateRows, type PreviewResult, type Recording } from './preview.ts'

export type Assessment = { passed: boolean; message: string; caseCount?: number; failureTrace?: Recording }

const tokens = (s: string) =>
  (s.match(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\w+|[^\s]/g) ?? []).filter((t) => !t.startsWith('//'))

/** Preserve the supplied function, clauses and driver. Let the learner implement
 * the body freely. The first three exercises deliberately ask for a single edit. */
export function assess(lesson: Lesson, source: string, result: PreviewResult): Assessment {
  const reject = (message: string) => ({ passed: false, message })
  if (!result.ok) return reject('Fix the diagnostic and try again.')
  if (result.output.trim() !== lesson.expected.trim()) return reject('Expected output: ' + lesson.expected)
  const challenge = lesson.challenge
  if (!challenge) {
    if (JSON.stringify(tokens(source)) !== JSON.stringify(tokens(lesson.solution)))
      return reject(
        'The output matches. Keep the original program and change just the broken part to finish this exercise.',
      )
    return { passed: true, message: 'Exercise complete.' }
  }
  const [header, body] = lesson.starter.split('\n{\n')
  const start = tokens(header + '\n{' + (body.includes('prove!') ? body.split('\n')[0] : ''))
  const end = tokens(lesson.starter.slice(lesson.starter.indexOf('\n}\n')))
  const actual = tokens(source)
  if (
    start.some((t, i) => actual[i] !== t) ||
    end.some((t, i) => actual[actual.length - end.length + i] !== t) ||
    actual.slice(start.length, -end.length).includes('fn')
  )
    return reject(
      'Keep the original declaration, proof steps, contracts and main. Change only the helper body.',
    )
  const rows = challenge.cases.map((c) => c.slice(0, -1))
  const run = evaluateRows(source, challenge.name, challenge.header, rows)
  for (const [i, expected] of challenge.cases.entries()) {
    const args = challenge.name + '(' + rows[i].join(', ') + ')'
    if (run.failedRow === i + 1) {
      const message = args + ' · ' + run.diagnostics[0].message + ' ' + run.diagnostics[0].hint
      const failureTrace: Recording = { frames: [], functions: [], truncated: false }
      // Reproduce this input alone before offering a replay. A shared step limit can fail only in aggregate.
      const retry = evaluateRows(source, challenge.name, challenge.header, [rows[i]], failureTrace)
      return retry.ok ? reject(message) : { passed: false, message, failureTrace }
    }
    if (run.values[i] !== expected.at(-1))
      return reject(args + ' returned ' + run.values[i] + '. Expected ' + expected.at(-1) + '.')
  }
  return { passed: true, message: rows.length + ' input cases passed.', caseCount: rows.length }
}

/** Add editable regression tests to an exported project. */
export function practiceTests(lesson: Lesson) {
  const c = lesson.challenge
  if (!c) return ''
  return (
    '\n#[test]\nfn exercise_boundaries() {\n' +
    c.cases
      .map(
        (row) => '    assert_eq!(' + c.name + '(' + row.slice(0, -1).join(', ') + '), ' + row.at(-1) + ');',
      )
      .join('\n') +
    '\n}\n'
  )
}
