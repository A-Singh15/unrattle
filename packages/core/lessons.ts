import type { Lesson } from '../knowledge-base/index.ts'
import type { PreviewResult } from './preview.ts'

/** Practice tasks repair one local error. Preserve the surrounding example
 * so hard-coded output or deleting a contract cannot earn progress. */
export function assess(lesson: Lesson, source: string, result: PreviewResult) {
  if (!result.ok) return { passed: false, message: 'Fix the diagnostic and try again.' }
  if (result.output.trim() !== lesson.expected.trim())
    return { passed: false, message: 'Expected output: ' + lesson.expected }
  const tokenize = (s: string) =>
    JSON.stringify(
      (s.match(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\w+|[^\s]/g) ?? []).filter((t) => !t.startsWith('//')),
    )
  if (tokenize(source) !== tokenize(lesson.solution)) {
    return {
      passed: false,
      message:
        'The output matches. Keep the original program and change just the broken part to finish this exercise.',
    }
  }
  return { passed: true, message: 'Exercise complete.' }
}
