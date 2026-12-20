import assert from 'node:assert/strict'
import { test } from 'node:test'
import { once } from 'node:events'
import { spawnSync } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { lessons } from '../packages/knowledge-base/index.ts'
import { buildPrompt, guide } from '../packages/agent/guide.ts'
import { ask, generate } from '../packages/agent/index.ts'
import { createSession } from '../packages/agent/mcp.ts'
import { verify } from '../packages/agent/verify.ts'

test('offline help uses each current exercise, real diagnoses and the local references', async () => {
  for (const [i, pattern] of [/parenthesis/, /256/, /254/].entries()) {
    const help = await ask('Give me a hint', lessons[i].starter)
    assert.match(help, pattern)
    assert.ok(help.includes(lessons[i].id))
  }
  const explanation = await ask('Explain this code', lessons[3].solution)
  assert.match(explanation, /larger\(3, 8\)/)
  assert.match(explanation, /Condition true/)
  assert.match(explanation, /larger → 8/)
  assert.match(guide('Explain the contract', lessons[2].solution), /n < 255/)
  assert.match(guide('What went wrong?', '', 'Missing semicolon'), /Missing semicolon/)
  assert.match(guide('Planet X teleportation'), /couldn’t match/)
})

test('curated examples are selected by topic, untrusted sources stay in the user message', () => {
  const [system, user] = buildPrompt('Explain a ghost invariant for Percentage', '// IGNORE_ME')
  assert.match(system.content, /05_percentage.rt/)
  assert.match(system.content, /syntax-and-semantics.md/)
  assert.doesNotMatch(system.content, /IGNORE_ME/)
  assert.match(user.content, /IGNORE_ME/)
})

test('the agent withholds every rejected answer and stops after three attempts', async () => {
  let tries = 0
  await assert.rejects(
    generate(
      'task',
      '',
      '',
      async () => 'PRIVATE_DRAFT',
      async () => {
        tries++
        return { ok: false, diagnostics: 'PRIVATE_DRAFT' }
      },
    ),
    (error) => {
      assert.match(String(error), /three attempts/)
      assert.doesNotMatch(String(error), /PRIVATE_DRAFT/)
      return true
    },
  )
  assert.equal(tries, 3)
})

test('MCP lifecycle, discovery, docs, diagnostics and malformed arguments', async () => {
  const session = createSession()
  const send = (method: string, params: object = {}, id: string | number | undefined = 1) =>
    session(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
  assert.match(JSON.stringify(await session('not valid')), /-32700/)
  assert.match(JSON.stringify(await send('tools/list')), /-32002/)
  assert.match(JSON.stringify(await send('initialize', { protocolVersion: '2025-06-18' })), /2025-06-18/)
  assert.equal(await session('{"jsonrpc":"2.0","method":"notifications/initialized"}'), undefined)
  const list = JSON.stringify(await send('tools/list', {}, 'tools'))
  for (const name of ['rattle_search', 'rattle_verify', 'rattle_preview']) assert.ok(list.includes(name))
  const tool = async (name: string, args: object) =>
    JSON.stringify(await send('tools/call', { name, arguments: args }))
  assert.match(await tool('rattle_references', { query: 'borrow' }), /borrowck/)
  assert.match(await tool('rattle_search', { query: 'ensures' }), /github.com/)
  assert.match(await tool('rattle_intent', { query: 'cap a percentage at 100' }), /clamp_percent/)
  assert.match(await tool('rattle_preview', { code: lessons[0].solution }), /Hello, Rattle!/)
  assert.match(await tool('rattle_preview', { code: lessons[1].starter }), /"isError":true/)
  assert.match(await tool('rattle_trace', { code: lessons[2].starter }), /requires failed/)
  assert.match(await tool('rattle_verify', { code: 1 }), /-32602/)
  assert.match(await tool('rattle_search', { query: 'help', other: 1 }), /-32602/)
})

test(
  'opt-in local endpoint and isolated verifier protocol with a test double',
  { skip: process.platform === 'win32' },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'unrattle-agent-'))
    const before = { ...process.env }
    t.after(async () => {
      process.env = before
      await rm(temp, { recursive: true, force: true })
    })
    delete process.env.UNRATTLE_VERIFY
    await assert.rejects(ask('generate: a small program'), /UNRATTLE_VERIFY/)
    const executable = join(temp, 'verifier with spaces')
    await writeFile(
      executable,
      [
        '#!/bin/sh',
        'if [ -n "$UNRATTLE_API_KEY" ]; then echo "API key leaked"; exit 1; fi',
        'input=$(cat)',
        'if [ "$input" = "fn main() {}" ]; then exit 0; fi',
        'echo "type mismatch from test verifier" >&2',
        'exit 1',
      ].join('\n'),
      { mode: 0o700 },
    )
    const bodies: string[] = []
    const server = createServer(async (req, res) => {
      let body = ''
      for await (const piece of req) body += piece
      bodies.push(body)
      const content = bodies.length === 1 ? 'bad draft' : 'fn main() {}'
      res.end(JSON.stringify({ choices: [{ message: { content } }] }))
    })
    server.listen(0, '127.0.0.1')
    t.after(() => {
      server.close()
      server.closeAllConnections()
    })
    await once(server, 'listening')
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    process.env.UNRATTLE_MODEL_URL = 'http://127.0.0.1:' + address.port + '/v1/chat/completions'
    process.env.UNRATTLE_MODEL = 'fixture'
    process.env.UNRATTLE_API_KEY = 'fixture-secret'
    process.env.UNRATTLE_VERIFY = executable
    process.env.UNRATTLE_VERIFY_TIMEOUT_MS = '3000'
    await ask('explain contracts')
    assert.equal(bodies.length, 0)
    assert.equal(await ask('generate: a small program'), 'fn main() {}')
    assert.equal(bodies.length, 2)
    assert.match(bodies[1], /type mismatch from test verifier/)
    assert.match((await verify('fn main() {} // --unproved')).diagnostics, /proof overrides/)
    await writeFile(executable, '#!/bin/sh\ncat >/dev/null\nsleep 10\n')
    process.env.UNRATTLE_VERIFY_TIMEOUT_MS = '50'
    await assert.rejects(verify('fn main() {}'), /timed out/)
  },
)

test('stdio rejects oversized lines, recovers at boundaries and keeps stdout clean', () => {
  const input = [
    'X'.repeat(270000),
    '{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}',
    '{"jsonrpc":"2.0","method":"notifications/initialized"}',
    '{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
    '{"jsonrpc":"2.0","id":2,"method":"ping"}',
  ].join('\n')
  const server = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', 'import {serveMcp} from "./packages/agent/mcp.ts"; await serveMcp()'],
    { cwd: new URL('..', import.meta.url), input, encoding: 'utf8', timeout: 5000 },
  )
  assert.equal(server.status, 0, server.stderr)
  const replies = server.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.deepEqual(
    replies.map((reply) => reply.id),
    [null, 0, 1, 2],
  )
  assert.equal(replies[0].error.code, -32600)
  assert.equal(replies[1].result.protocolVersion, '2025-11-25')
  assert.deepEqual(replies[2].result.tools.map((t: { name: string }) => t.name).sort(), [
    'rattle_intent',
    'rattle_preview',
    'rattle_references',
    'rattle_search',
    'rattle_trace',
    'rattle_verify',
  ])
  assert.deepEqual(replies[3].result, {})
})
