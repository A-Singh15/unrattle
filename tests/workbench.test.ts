import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trace, preview } from '../packages/core/preview.ts'
import { table } from '../packages/core/table.ts'
import { assess, practiceTests } from '../packages/core/lessons.ts'
import { projectArchive } from '../packages/web-playground/archive.ts'
import { examples, lessons } from '../packages/knowledge-base/index.ts'

test('trace preserves the program and captures real nested calls, values, branches and checks', () => {
  const source = lessons[3].solution
  const { frames, functions, truncated, ...run } = trace(source)
  assert.deepEqual(run, preview(source))
  assert.equal(truncated, false)
  assert.equal(functions[0].name, 'larger')
  const branch = frames.find((f) => f.kind === 'branch')!
  assert.equal(branch.depth, 1)
  assert.deepEqual(branch.locals, [
    ['a', 3],
    ['b', 8],
  ])
  assert.match(branch.detail, /true/)
  assert.match(source.split('\n')[branch.line - 1], /if a < b/)
  assert.deepEqual(frames.find((f) => f.kind === 'output')?.locals, [['answer', 8]])
  assert.equal(frames.filter((f) => f.kind === 'check').length, 3)
  assert.match(
    trace(source.replace('larger(3, 8)', 'larger(9, 3)')).frames.find((f) => f.kind === 'branch')!.detail,
    /false/,
  )
})

test('trace caps long runs, stops on an error and records the failing source location', () => {
  const input = 'fn main() { ' + 'let x: u8 = 1;'.repeat(211) + '\nassert!(false); }'
  const t = trace(input)
  assert.equal(t.truncated, true)
  assert.equal(t.frames.length, 200)
  assert.equal(t.frames.at(-1)?.line, 2)
  assert.equal(t.frames.at(-1)?.kind, 'error')
  assert.equal(t.ok, false)
  const broken = trace(lessons[2].starter)
  assert.equal(broken.frames.at(-2)?.line, 3)
  assert.equal(broken.frames.at(-1)?.line, 11)
  assert.match(broken.frames.at(-1)!.detail, /next\(255\)/)
  assert.equal(trace(lessons[0].starter).frames[0].kind, 'error')
  assert.ok(trace(examples[6].content, 'check').frames.some((f) => f.fn === 'batch_boundaries'))
})

test('table checks the declared types, handles booleans and signed values, and ignores main', () => {
  const source =
    'fn choose(n:i32, enabled:bool)->i32 { if enabled { n } else { 0 } } fn main(){ assert!(false); }'
  assert.equal(preview(source).ok, false)
  assert.equal(
    table(source, 'choose', 'n,enabled\r\n -2 , true\r\n5,false').csv,
    'n,enabled,result\n-2,true,-2\n5,false,0\n',
  )
  assert.throws(() => table(source, 'choose', 'n,enabled\n1,2'), /enabled .*bool.*true or false/)
  assert.throws(() => table(source, 'choose', 'enabled,n\ntrue,1'), /order/)
  assert.equal(
    table(examples[5].content, 'rack_watts', 'servers,watts_each\n12,450\n14,450').csv,
    'servers,watts_each,result\n12,450,5400\n14,450,6300\n',
  )
})

test('invalid tables are rejected before publishing results, including bad preconditions', () => {
  const run = (csv: string) => table(examples[6].content, 'batches', csv)
  for (const csv of [
    'jobs',
    'jobs\n=1+3',
    'jobs\n0,1',
    'jobs\n"3"',
    'jobs\n1.2',
    'jobs\n1\n\n3',
    'jobs\n' + '1\n'.repeat(257),
    'jobs\n-1',
    'jobs\n65536',
    'jobs\ntrue',
    'x\n2',
    'jobs\n' + '3'.repeat(32768),
  ])
    assert.throws(() => run(csv))
  assert.throws(() => run('jobs\n8\n65529'), /Data row 2.*requires/)
  assert.throws(() => table('fn main() {}', 'main', 'jobs\n1'), /scalar/)
  assert.throws(() => table('#[unconfined] fn f(n:u8)->u8 {n}', 'f', 'n\n1'), /scalar/)
  assert.equal(run('jobs\n' + '8\n'.repeat(256)).data.length, 256)
})

test('alternative correct expressions pass and deleted clauses and single-case hacks fail', () => {
  const larger = lessons[3]
  const variant = larger.solution.replace('if a < b { b } else { a }', 'if b <= a { a } else { b }')
  assert.ok(assess(larger, variant, preview(variant)).passed)
  const removed = variant.replace('ensures { a ≤ result }', '')
  assert.equal(assess(larger, removed, preview(removed)).passed, false)
  const task = lessons[8]
  assert.ok(preview(task.starter).ok)
  assert.match(assess(task, task.starter, preview(task.starter)).message, /dispatch\(2, 8\)/)
  const withoutProof = lessons[4].solution.replace('prove! { n + n < 256 };', '')
  assert.equal(assess(lessons[4], withoutProof, preview(withoutProof)).passed, false)
})

test('exported exercises include runnable regression tests and safe fixed project paths', () => {
  for (const lesson of lessons.slice(3)) {
    const combined = lesson.solution + practiceTests(lesson)
    const result = preview(combined, 'check')
    assert.equal(result.ok, true, lesson.id)
    assert.ok(result.checks >= lesson.challenge!.cases.length)
    const bytes = projectArchive('test', lesson.solution, false, lesson)
    assert.deepEqual([...bytes.slice(0, 4)], [80, 75, 3, 4])
    const body = new TextDecoder().decode(bytes)
    assert.ok(body.includes('test/src/main.rt'))
    assert.ok(body.includes('exercise_boundaries'))
    assert.ok(body.includes('test/inputs.csv'))
  }
  for (const name of ['', '..', 'foo/bar', '-name', 'a\\z', 'foo\nbar'])
    assert.throws(() => projectArchive(name, 'fn main(){}', false))
  const library = projectArchive('pack', 'fn id(n:u8)->u8 { n }', true)
  assert.ok(new TextDecoder().decode(library).includes('pack/src/lib.rt'))
})
