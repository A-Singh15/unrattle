import assert from 'node:assert/strict'
import { test } from 'node:test'
import { adviseIntent, COMPOSE_PRESETS, composeRattle, formatIntentReport } from '../packages/agent/advisor.ts'
import { preview } from '../packages/core/preview.ts'
import { guide } from '../packages/agent/guide.ts'
import { assess } from '../packages/core/lessons.ts'
import { lessons } from '../packages/knowledge-base/index.ts'

test('intent advisor maps plain-English goals to Rattle constructs and runnable code', () => {
  const cases: [string, string][] = [
    ['I want to cap a percentage at 100', 'clamp'],
    ['How do I divide tasks across workers without crashing?', 'safe-divide'],
    ['I wanna round jobs up into batches of 8', 'batch-ceil'],
    ['How do I share data without copying it?', 'borrow-share'],
    ['I want to use Claude Code better with Rattle proofs', 'tactics-claude'],
    ['Process a stream that might never end', 'stream-io'],
    ['Run two threads without deadlocks', 'concurrency'],
    ['Migrate existing Rust code gradually', 'rust-dialect'],
    ['Subtract a reserve without going negative', 'safe-subtract'],
    ['Evaluate a CSV spreadsheet of inputs', 'csv-batch'],
  ]
  for (const [query, expectedId] of cases) {
    const report = adviseIntent(query, 3)
    assert.ok(report.matches.length > 0, query)
    assert.equal(report.matches[0].id, expectedId, `${query} -> got ${report.matches[0].id}`)
    assert.ok(report.matches[0].referenceUrl.startsWith('https://github.com/anthropics/rattle/blob/'))
    if (report.matches[0].previewable) {
      const check = preview(report.matches[0].code, 'check')
      assert.equal(check.ok, true, `${expectedId}: ${check.diagnostics[0]?.message}`)
    }
  }
  assert.match(formatIntentReport(adviseIntent('cap a percentage at 100')), /Claude Code tip/)
  assert.match(formatIntentReport(adviseIntent('xyzzy plugh qqqq')), /No direct Rattle pattern/)
  assert.match(guide('If I want to cap a percentage at 100'), /Recommended pattern/)
  assert.match(guide('How do I use omega and grind with Claude Code?'), /default_tactic/)
})

test('composeRattle generates valid preview-checked code for every preset and type', () => {
  for (const preset of COMPOSE_PRESETS) {
    for (const type of ['u8', 'u16', 'u32'] as const) {
      const limit = preset.id === 'clamp' ? 100 : preset.id === 'batches' ? 8 : preset.id === 'within' ? 120 : undefined
      const generated = composeRattle({ preset: preset.id, name: 'my helper!', type, limit })
      assert.equal(generated.fnName, 'my_helper')
      const check = preview(generated.code, 'check')
      assert.equal(check.ok, true, `${preset.id}/${type}: ${check.diagnostics[0]?.message}`)
      const run = preview(generated.code, 'run')
      assert.equal(run.ok, true, `${preset.id}/${type}: ${run.diagnostics[0]?.message}`)
      assert.ok(run.output.trim().length > 0)
    }
  }
  assert.throws(() => composeRattle({ preset: 'batches', type: 'i32' as never, limit: 8 }))
  assert.throws(() => composeRattle({ preset: 'clamp', type: 'u8', limit: 300 }))
  assert.equal(composeRattle({ preset: 'clamp', name: 'main', type: 'u8', limit: 100 }).fnName, 'clamp_limit')
})

test('boundary clamp exercise catches 101 while passing the demo output', () => {
  const clampLesson = lessons[9]
  assert.equal(clampLesson.id, '10_boundary_clamp')
  const starterRun = preview(clampLesson.starter, 'run')
  assert.equal(starterRun.ok, true)
  assert.equal(starterRun.output.trim(), '42')
  const verdict = assess(clampLesson, clampLesson.starter, starterRun)
  assert.equal(verdict.passed, false)
  assert.match(verdict.message, /clamp_percent\(101\)/)
  assert.ok(verdict.failureTrace)
  const solvedRun = preview(clampLesson.solution, 'run')
  assert.equal(assess(clampLesson, clampLesson.solution, solvedRun).passed, true)
})
