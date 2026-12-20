import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  catalog,
  chapters,
  entries,
  examples,
  lessons,
  references,
  search,
} from '../packages/knowledge-base/index.ts'
import inventory from '../packages/knowledge-base/source-stats.json' with { type: 'json' }
import { preview } from '../packages/core/preview.ts'
import { assess } from '../packages/core/lessons.ts'
test('the whole pinned repository has a linked documentation catalog', () => {
  assert.equal(catalog.commit, inventory.commit)
  assert.equal(
    Object.values(catalog.stats).reduce((n, g) => n + g.files, 0),
    inventory.totals.files + inventory.totals.symlinks,
  )
  assert.equal(new Set(catalog.documents.map((x) => x.path)).size, 379)
  assert.equal(
    catalog.documents.length,
    Object.values(catalog.stats).reduce((n, g) => n + g.md, 0),
  )
  assert.ok(
    catalog.documents.every((x) =>
      x.url.startsWith('https://github.com/anthropics/rattle/blob/' + catalog.commit + '/'),
    ),
  )
  assert.match(references('borrow')[0].path, /borrowck/)
  assert.ok(references('unicorn-vacuum-x').length === 0)
})

test('all learning entries and their cited Markdown sources are indexed', () => {
  assert.equal(chapters.length, 11)
  assert.ok(search('automation').length > 0)
  assert.ok(search('claude').length > 0)
  assert.equal(new Set(entries.map((x) => x.id)).size, entries.length)
  for (const e of entries) {
    assert.ok(e.keywords.length && e.concepts.length && e.difficulty && e.source.includes(catalog.commit))
    assert.equal(
      e.content,
      readFileSync(new URL('../packages/knowledge-base/' + e.path, import.meta.url), 'utf8'),
    )
    for (const link of e.content.matchAll(
      /https:\/\/github.com\/anthropics\/rattle\/blob\/[a-z0-9]+\/([^\s)#]+\.md)/g,
    )) {
      assert.ok(
        catalog.documents.some((d) => d.path === link[1]),
        link[1],
      )
    }
  }
})

test('all twelve exercises require real edits, input checks and the expected output', () => {
  assert.equal(lessons.length, 12)
  for (const lesson of lessons) {
    assert.equal(assess(lesson, lesson.starter, preview(lesson.starter)).passed, false)
    const result = preview(lesson.solution)
    assert.equal(result.ok, true)
    assert.equal(assess(lesson, lesson.solution, result).passed, true)
    assert.equal(assess(lesson, lesson.solution, { ...result, output: '' }).passed, false)
  }
})

test('all examples honor their stated preview support and sample output', () => {
  const expected = [
    'Hello, Rattle!',
    '255',
    '255',
    '254',
    null,
    '5400 W of 6000 W\nWithin budget? true',
    '19 jobs need 3 batches',
    'Clamped 135% -> 100%',
    '25 tasks across 4 nodes: 6 each',
  ]
  assert.equal(examples.length, expected.length)
  examples.forEach((e, i) => {
    const run = preview(e.content)
    assert.equal(run.ok, e.preview, e.id)
    if (e.preview) {
      assert.equal(run.output.trim(), expected[i])
      assert.equal(preview(e.content, 'check').ok, true)
    }
  })
  assert.equal(preview(examples[6].content.replace('= 19;', '= 65529;')).ok, false)
  assert.match(
    preview(examples[5].content.replace('rack_watts(12, 450)', 'rack_watts(14, 450)')).output,
    /false/,
  )
})
