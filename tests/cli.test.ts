import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { lessons } from '../packages/knowledge-base/index.ts'
import pkg from '../package.json' with { type: 'json' }

// Exercise the same executable as an npm install, outside the source tree.
// No developer credentials or installed native toolchain participate in these tests.
function installation(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'unrattle cli '))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const binary = join(root, 'dist/cli.mjs')
  mkdirSync(join(root, 'dist'))
  copyFileSync(new URL('../' + pkg.bin.unrattle, import.meta.url), binary)
  const invoke = (args: string[], cwd = root, input = '', expectedStatus = 0) => {
    const result = spawnSync(process.execPath, [binary, ...args], {
      cwd,
      input,
      timeout: 10_000,
      encoding: 'utf8',
      env: { NO_COLOR: '1', UNRATTLE_BAZEL: join(root, 'absent-bazel') },
    })
    assert.ifError(result.error)
    assert.equal(result.status, expectedStatus, args.join(' ') + '\n' + result.stderr + result.stdout)
    return result
  }
  return { root, invoke }
}

test('standalone executable reports its version, help, and missing prerequisites', (t) => {
  const { root, invoke } = installation(t)
  assert.equal(invoke(['--version']).stdout.trim(), pkg.version)
  assert.match(invoke([]).stdout, /init <name>/)
  assert.match(invoke(['invalid'], root, '', 1).stderr, /--help/)
  const { stdout } = invoke(['doctor'])
  assert.match(stdout, /offline practice/)
  assert.match(stdout, /absent-bazel unavailable/)
  assert.match(stdout, /RATTLE_ROOT/)
})

test('init materializes all templates and never replaces an existing directory', (t) => {
  const { root, invoke } = installation(t)
  for (const template of ['basic', 'verified-lib', 'cli-app']) {
    const dir = join(root, template)
    invoke(['init', template, '--template', template])
    const config = JSON.parse(readFileSync(join(dir, 'unrattle.json'), 'utf8'))
    assert.equal(config.template, template)
    assert.equal(config.entry, template === 'verified-lib' ? 'src/lib.rt' : 'src/main.rt')
    for (const file of [config.entry, 'BUILD.bazel', 'MODULE.bazel', 'proofs/Lib.antt', 'README.md'])
      assert.ok(existsSync(join(dir, file)), file)
    if (template === 'verified-lib')
      assert.match(invoke(['check', '--preview'], dir).stdout, /Preview passed/)
  }
  const main = join(root, 'basic/src/main.rt')
  writeFileSync(main, '// edited')
  assert.match(invoke(['init', 'basic'], root, '', 1).stderr, /already exists/)
  assert.equal(readFileSync(main, 'utf8'), '// edited')
  invoke(['init', '--template', 'unknown', 'sample'], root, '', 1)
  invoke(['init', 'bad/path'], root, '', 1)
  assert.equal(existsSync(join(root, 'sample')), false)
  assert.equal(existsSync(join(root, 'bad')), false)
})

test('preview returns output and diagnostics, and missing Bazel never triggers implicit preview', (t) => {
  const { root, invoke } = installation(t)
  invoke(['init', 'demo'])
  const cwd = join(root, 'demo')
  const result = invoke(['run', '--preview'], cwd)
  assert.equal(result.stdout, 'Hello, Rattle!\n')
  assert.match(result.stderr, /no formal proof/)
  assert.match(invoke(['check', '--preview'], cwd).stdout, /Preview passed/)
  for (const command of ['run', 'check', 'test']) {
    const native = invoke([command], cwd, '', 127)
    assert.match(native.stderr, /Bazelisk/)
    assert.equal(native.stdout, '')
  }
  writeFileSync(join(cwd, 'src/main.rt'), 'fn main() {\n    let n: u8 = 256;\n}\n')
  const failure = invoke(['check', '--preview'], cwd, '', 1)
  assert.match(failure.stderr, /main\.rt:2:\d+/)
  assert.match(failure.stderr, /help.*255/)
})

test('learn retains repairs between sessions and grades all exercises', (t) => {
  const { root, invoke } = installation(t)
  const directory = join(root, '.unrattle/exercises')
  const start = invoke(['learn', '--check'], root, '', 1)
  assert.match(start.stdout, /01_hello_world\.rt:3:/)
  assert.equal(readdirSync(directory).length, lessons.length)
  const first = invoke(['learn'], root, 'h\n3 println!("Hello, Rattle!");\nq\n')
  assert.match(first.stdout, /opening parenthesis/)
  assert.match(first.stdout, new RegExp(`1/${lessons.length} complete`))
  const rest = invoke(['learn'], root, '3 let count: u8 = 255;\n\n11 let answer: u8 = next(254);\n\n')
  assert.match(rest.stdout, /02_byte_limits\.rt:3:/)
  assert.match(rest.stdout, /03_contracts\.rt:11:/)
  assert.match(rest.stdout, new RegExp(`3/${lessons.length} complete`))
  assert.match(invoke(['learn', '--list']).stdout, /Dispatch the next run/)
  assert.match(invoke(['learn', '9', '--check'], root, '', 1).stdout, /dispatch\(2, 8\)/)
  assert.match(invoke(['learn', '10', '--check'], root, '', 1).stdout, /clamp_percent\(101\)/)
  assert.match(invoke(['learn', '4'], root, 't\nq\n').stdout, /Execution trace/)
  for (const lesson of lessons.slice(3)) writeFileSync(join(directory, lesson.id + '.rt'), lesson.solution)
  assert.match(invoke(['learn', '--check']).stdout, new RegExp(`All ${lessons.length} exercises complete`))
  // Matching stdout alone must not replace the requested contract.
  writeFileSync(join(directory, '03_contracts.rt'), '#[unconfined]\nfn main() { println!("255"); }')
  const rejected = invoke(['learn', '3', '--check'], root, '', 1)
  assert.match(rejected.stdout, /Keep the original program/)
})

test('intent and compose commands work offline with live preview demos', (t) => {
  const { root, invoke } = installation(t)
  const intent = invoke(['intent', 'I want to cap a percentage at 100', '--demo'])
  assert.match(intent.stdout, /Cap or clamp/)
  assert.match(intent.stdout, /Live demo/)
  assert.match(intent.stdout, /100/)
  const intentJson = JSON.parse(
    invoke(['intent', 'divide tasks across nodes without crashing', '--demo', '--json']).stdout,
  )
  assert.equal(intentJson.matches[0].id, 'safe-divide')
  assert.equal(intentJson.demo.ok, true)
  const presets = invoke(['compose', '--list'])
  assert.match(presets.stdout, /clamp/)
  assert.match(presets.stdout, /batches/)
  const out = join(root, 'gen/clamp.rt')
  const composed = invoke(['compose', 'clamp', '--name', 'cap_pct', '--type', 'u16', '--max', '100', '--demo', '--write', out])
  assert.match(composed.stdout, /pub fn cap_pct/)
  assert.match(composed.stderr, /Preview checks passed/)
  assert.match(composed.stderr, /Demo output:/)
  assert.ok(existsSync(out))
})

test('ask cites its local sources, reads current code and refuses unconfigured generation', (t) => {
  const { root, invoke } = installation(t)
  assert.match(invoke(['ask', 'What is a precondition?']).stdout, /syntax-and-semantics\.md/)
  invoke(['init', 'demo'])
  const cwd = join(root, 'demo')
  writeFileSync(join(cwd, 'src/main.rt'), 'fn main() { let number: u8 = 300; }')
  const answer = invoke(['ask', 'Why is my code failing?'], cwd).stdout
  assert.match(answer, /300/)
  assert.match(answer, /255/)
  assert.match(answer, /02_byte_limits\.rt/)
  const blocked = invoke(['ask', 'generate: a greeting'], cwd, '', 1)
  assert.match(blocked.stderr, /UNRATTLE_VERIFY/)
  assert.equal(blocked.stdout, '')
})

test('project context and exercise edits reject symlinks', { skip: process.platform === 'win32' }, (t) => {
  const { root, invoke } = installation(t)
  const other = join(root, 'other.rt')
  writeFileSync(other, 'private data')
  mkdirSync(join(root, 'src'))
  symlinkSync(other, join(root, 'src/main.rt'))
  const answer = invoke(['ask', 'Explain this code'], root, '', 1)
  assert.doesNotMatch(answer.stdout + answer.stderr, /private data/)
  mkdirSync(join(root, '.unrattle/exercises'), { recursive: true })
  symlinkSync(other, join(root, '.unrattle/exercises/01_hello_world.rt'))
  invoke(['learn'], root, '1 changed\n', 1)
  assert.equal(readFileSync(other, 'utf8'), 'private data')
})

test('trace JSON and CSV automation work from a standalone installation', (t) => {
  const { root, invoke } = installation(t)
  invoke(['example', '07', 'queue'])
  const dir = join(root, 'queue')
  const result = JSON.parse(invoke(['trace', '--json', '--check'], dir).stdout)
  assert.equal(result.ok, true)
  assert.ok(result.frames.some((f: { fn: string }) => f.fn === 'batch_boundaries'))
  assert.match(invoke(['trace'], dir).stdout, /batches\(19\)/)
  writeFileSync(join(dir, 'jobs.csv'), 'jobs\n0\n8\n9\n19\n')
  const output = invoke(['table', 'batches', 'jobs.csv'], dir)
  assert.equal(output.stdout, 'jobs,result\n0,0\n8,1\n9,2\n19,3\n')
  assert.match(output.stderr, /4 rows/)
  writeFileSync(join(dir, 'jobs.csv'), 'jobs\n8\n65529\n')
  const failed = invoke(['table', 'batches', 'jobs.csv'], dir, '', 1)
  assert.equal(failed.stdout, '')
  assert.match(failed.stderr, /row 2.*requires/)
  writeFileSync(join(dir, 'src/main.rt'), lessons[2].starter)
  assert.equal(JSON.parse(invoke(['trace', '--json'], dir, '', 1).stdout).ok, false)
})
