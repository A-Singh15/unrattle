import { once } from 'node:events'
import { preview, trace } from '../core/preview.ts'
import { search, references } from '../knowledge-base/index.ts'
import { adviseIntent } from './advisor.ts'
import { verify } from './verify.ts'
import pkg from '../../package.json' with { type: 'json' }

const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const maxLine = 262144

function tool(name: string, description: string, key: string, maxLength: number) {
  return {
    name,
    description,
    inputSchema: {
      type: 'object',
      properties: { [key]: { type: 'string', minLength: 1, maxLength } },
      required: [key],
      additionalProperties: false,
    },
  }
}

export const tools = [
  tool(
    'rattle_references',
    'Find upstream Rattle documentation by title, path and section headings.',
    'query',
    256,
  ),
  tool(
    'rattle_search',
    'Search the bundled Rattle guides and examples. Returns up to three entries including upstream URLs.',
    'query',
    2048,
  ),
  tool(
    'rattle_preview',
    'Run the offline teaching subset on sample inputs. This is not a proof.',
    'code',
    32768,
  ),
  tool(
    'rattle_trace',
    'Step through sample calls, branches, bindings and contract checks. Shows up to 200 steps. No formal proof.',
    'code',
    32768,
  ),
  tool(
    'rattle_intent',
    'Map a plain-English goal ("I want to...") to recommended Rattle constructs, proof notes, Claude Code tips, and runnable code.',
    'query',
    2048,
  ),
  tool(
    'rattle_verify',
    'Check a single .rt program including fn main() with the configured isolated proof build. Requires UNRATTLE_VERIFY.',
    'code',
    32768,
  ),
]

type Id = number | string | null
function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
function failure(id: Id, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}
function result(id: Id, value: unknown) {
  return { jsonrpc: '2.0', id, result: value }
}
function payload(id: Id, value: unknown, isError = false) {
  return result(id, { content: [{ type: 'text', text: JSON.stringify(value) }], isError })
}

async function call(id: Id, params: unknown) {
  if (!record(params) || !record(params.arguments)) return failure(id, -32602, 'Expected name and arguments.')
  const def = tools.find((t) => t.name === params.name)
  if (!def) return failure(id, -32602, 'Unknown tool.')
  const key = def.inputSchema.required[0]
  const value = params.arguments[key]
  if (
    Object.keys(params.arguments).length !== 1 ||
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > def.inputSchema.properties[key].maxLength
  ) {
    return failure(id, -32602, 'Invalid argument for ' + key + '.')
  }
  try {
    if (def.name === 'rattle_references') return payload(id, references(value).slice(0, 8))
    if (def.name === 'rattle_search') return payload(id, search(value, 3))
    if (def.name === 'rattle_intent') return payload(id, { mode: 'offline-intent', ...adviseIntent(value, 3) })
    if (def.name === 'rattle_preview' || def.name === 'rattle_trace') {
      const example = def.name === 'rattle_trace' ? trace(value) : preview(value)
      return payload(id, { mode: 'sample only', ...example }, !example.ok)
    }
    const verdict = await verify(value)
    return payload(id, { mode: 'configured proof build', ...verdict }, !verdict.ok)
  } catch (e) {
    return payload(id, { error: e instanceof Error ? e.message : 'Tool failed.' }, true)
  }
}

/** One session per stdio connection. Notifications never produce responses. */
export function createSession() {
  let state: 'new' | 'initializing' | 'ready' = 'new'
  return async function handle(line: string) {
    let msg: unknown
    try {
      msg = JSON.parse(line)
    } catch {
      return failure(null, -32700, 'Invalid JSON.')
    }
    if (!record(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return failure(null, -32600, 'Invalid request.')
    }
    const { id, method, params } = msg
    if (id === undefined) {
      if (method === 'notifications/initialized' && state === 'initializing') state = 'ready'
      return
    }
    if (typeof id !== 'string' && !(typeof id === 'number' && Number.isSafeInteger(id))) {
      return failure(null, -32600, 'Invalid id.')
    }
    if (method === 'ping') return result(id, {})
    if (method === 'initialize') {
      if (state !== 'new') return failure(id, -32600, 'Already initialized.')
      if (!record(params) || typeof params.protocolVersion !== 'string')
        return failure(id, -32602, 'Expected protocolVersion.')
      state = 'initializing'
      return result(id, {
        protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'unrattle', version: pkg.version },
      })
    }
    if (state !== 'ready') return failure(id, -32002, 'Complete initialization before calling tools.')
    if (method === 'tools/list') return result(id, { tools })
    if (method === 'tools/call') return call(id, params)
    return failure(id, -32601, 'Unknown method.')
  }
}

export async function serveMcp(): Promise<void> {
  const handle = createSession()
  let line = ''
  let oversized = false
  async function flush() {
    const reply = oversized ? failure(null, -32600, 'Message too large.') : await handle(line)
    line = ''
    oversized = false
    if (reply && !process.stdout.write(JSON.stringify(reply) + '\n')) await once(process.stdout, 'drain')
  }
  for await (const chunk of process.stdin.setEncoding('utf8')) {
    const pieces = String(chunk).split('\n')
    for (const [i, piece] of pieces.entries()) {
      if (i) await flush()
      if (line.length + piece.length > maxLine) oversized = true
      if (!oversized) line += piece
    }
  }
  if (line || oversized) await flush()
}
