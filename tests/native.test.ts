import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { native } from '../packages/core/native.ts'
import { projectFiles, type Template } from '../packages/core/templates.ts'
import { preview } from '../packages/core/preview.ts'

for (const template of ['basic', 'verified-lib', 'cli-app'] as const) {
  test(`${template} contains a crate, AnTT tactic and matching Bazel test`, () => {
    const files = projectFiles('demo', template)
    const cfg = JSON.parse(files['unrattle.json'])
    const build = files['BUILD.bazel']
    assert.match(files[cfg.entry], /#\[test\]/)
    assert.match(files['proofs/Lib.antt'], /default_tactic/)
    assert.ok(build.includes(`name = "${cfg.target.slice(3)}"`))
    assert.ok(build.includes(`name = "${cfg.testTarget.slice(3)}"`))
    assert.doesNotMatch(build, /proved = False|unproved/)
    if (template !== 'cli-app') {
      const result = preview(files[cfg.entry], 'check')
      assert.equal(result.ok, true, JSON.stringify(result.diagnostics))
      assert.ok(result.checks > 0)
    }
  })
}

test('init escapes Starlark strings and rejects relative environment paths', () => {
  const root = '/folder "quoted"/rattle'
  assert.ok(projectFiles('demo', 'basic', root)['MODULE.bazel'].includes(JSON.stringify(root)))
  assert.throws(() => projectFiles('demo', 'basic', './toolchain'))
})

// The stand-in only records transport behavior. It does not compile or check Rattle.
async function fixture(t: TestContext, template: Template = 'basic') {
  const cwd = await mkdtemp(join(tmpdir(), 'unrattle tools '))
  const vars = ['RATTLE_ROOT', 'UNRATTLE_BAZEL', 'UNRATTLE_TIMEOUT_MS']
  const saved = vars.map((name) => process.env[name])
  t.after(async () => {
    vars.forEach((name, i) => {
      if (saved[i] === undefined) delete process.env[name]
      else process.env[name] = saved[i]
    })
    await rm(cwd, { recursive: true, force: true })
  })
  const files = projectFiles('sample', template)
  const bin = join(cwd, 'bazel fixture.mjs')
  for (const name of ['unrattle.json', 'MODULE.bazel']) {
    await writeFile(join(cwd, name), files[name])
  }
  await writeFile(
    bin,
    `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args.includes("fail")) { console.error("proof obligation"); process.exit(13); }
if (args.includes("sleep")) { setTimeout(() => {}, 30000); }
if (args.includes("flood")) process.stdout.write("x".repeat(3 * 1024 * 1024));
else console.log(JSON.stringify(args));
`,
    { mode: 0o700 },
  )
  process.env.UNRATTLE_BAZEL = bin
  process.env.RATTLE_ROOT = join(cwd, 'Rattle checkout')
  process.env.UNRATTLE_TIMEOUT_MS = '5000'
  return cwd
}

const posix = { skip: process.platform === 'win32' }

test('check, run and test use an environment override without editing the module', posix, async (t) => {
  const cwd = await fixture(t)
  const module = join(cwd, 'MODULE.bazel')
  await writeFile(module, '# edited by the user')
  const flags = ['--noshow_progress', `--override_module=rattle=${process.env.RATTLE_ROOT}`]
  const args = ['--flag', 'two words', '$(printf example)', '*']
  for (const mode of ['check', 'run', 'test'] as const) {
    const result = await native(cwd, mode, mode === 'run' ? args : [])
    assert.equal(result.ok, true, result.stderr)
    assert.deepEqual(JSON.parse(result.stdout), [
      mode === 'check' ? 'build' : mode,
      ...flags,
      mode === 'test' ? '//:program_test' : '//:program',
      ...(mode === 'run' ? ['--', ...args] : []),
    ])
  }
  assert.equal(await readFile(module, 'utf8'), '# edited by the user')
})

test('library builds and tests use library labels, run gives guidance', posix, async (t) => {
  const cwd = await fixture(t, 'verified-lib')
  delete process.env.RATTLE_ROOT
  assert.match((await native(cwd, 'run')).stderr, /unrattle test/)
  assert.deepEqual(JSON.parse((await native(cwd, 'check')).stdout), [
    'build',
    '--noshow_progress',
    '//:counter',
  ])
  assert.match((await native(cwd, 'test')).stdout, /counter_test/)
})

test('native preserves compiler failures and never falls back to preview', posix, async (t) => {
  const cwd = await fixture(t)
  const result = await native(cwd, 'run', ['fail'])
  assert.equal(result.code, 13)
  assert.match(result.stderr, /proof obligation/)
  process.env.UNRATTLE_BAZEL = join(cwd, 'missing-bazel')
  const missing = await native(cwd, 'check')
  assert.equal(missing.code, 127)
  assert.match(missing.stderr, /Bazelisk/)
})

test('native rejects invalid labels, stops excess output and limits duration', posix, async (t) => {
  const cwd = await fixture(t)
  assert.equal((await native(cwd, 'run', ['flood'])).code, 125)
  process.env.UNRATTLE_TIMEOUT_MS = '100'
  assert.equal((await native(cwd, 'run', ['sleep'])).code, 124)
  const config = JSON.parse(projectFiles('demo', 'basic')['unrattle.json'])
  await writeFile(join(cwd, 'unrattle.json'), JSON.stringify({ ...config, target: '--extra' }))
  assert.match((await native(cwd, 'check')).stderr, /Bazel labels/)
})
