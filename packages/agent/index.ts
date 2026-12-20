import { trace } from '../core/preview.ts'
import { guide, buildPrompt } from './guide.ts'
import { adviseIntent, composeRattle, COMPOSE_PRESETS, formatIntentReport } from './advisor.ts'
import { verify, verifierPath, type Verdict } from './verify.ts'

export { adviseIntent, composeRattle, COMPOSE_PRESETS, formatIntentReport }

type Messages = ReturnType<typeof buildPrompt>
type Model = (messages: Messages) => Promise<string>

function configuredModel(): Model {
  const { UNRATTLE_MODEL_URL: url, UNRATTLE_MODEL: model, UNRATTLE_API_KEY: key } = process.env
  if (!url || !model) throw new Error('Set UNRATTLE_MODEL_URL and UNRATTLE_MODEL to enable generation.')
  const endpoint = new URL(url)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
  if (
    endpoint.username ||
    endpoint.password ||
    !(endpoint.protocol === 'https:' || (local && endpoint.protocol === 'http:'))
  ) {
    throw new Error('Use HTTPS or a loopback HTTP URL without embedded credentials.')
  }
  return async (messages) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
      headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify({ model, messages, stream: false, temperature: 0 }),
    })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new Error('Model request failed with HTTP ' + response.status)
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let text = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
      if (text.length > 262144) {
        await reader.cancel()
        throw new Error('Model response too large.')
      }
    }
    let content: unknown
    try {
      content = JSON.parse(text + decoder.decode())?.choices?.[0]?.message?.content
    } catch {
      throw new Error('Invalid JSON from the configured model.')
    }
    if (typeof content !== 'string' || !content.trim()) throw new Error('The model returned no source.')
    return content
  }
}

/** Return only the exact source checked by the verifier. Never expose a failed draft. */
export async function generate(
  task: string,
  code: string,
  diagnostics: string,
  model: Model,
  check: (source: string) => Promise<Verdict>,
): Promise<string> {
  const messages = buildPrompt(task, code, diagnostics)
  for (let attempt = 1; attempt <= 3; attempt++) {
    const answer = (await model(messages)).replace(/\r\n?/g, '\n').trim()
    if (answer === 'UNSUPPORTED')
      throw new Error('The model could not ground this request in the bundled references.')
    const source = answer.match(/^```(?:rt|rattle)?[ \t]*\n([\s\S]*?)\n```$/i)?.[1] ?? answer
    if (!source || source.length > 32768) throw new Error('Expected one .rt file of up to 32768 characters.')
    const verdict = await check(source)
    if (verdict.ok) return source
    messages.push(
      { role: 'assistant', content: source },
      {
        role: 'user',
        content: JSON.stringify({
          request:
            'Fix the failed proof build. Preserve the task and all required contracts. Return the entire corrected file.',
          diagnostics: verdict.diagnostics.slice(-4096),
        }),
      },
    )
  }
  throw new Error(
    'No draft passed verification in three attempts. Check the verifier configuration or narrow the request.',
  )
}

export async function ask(question: string, code = '', diagnostics = ''): Promise<string> {
  const generation = question.trim().match(/^generate:\s*([\s\S]*)$/i)
  if (!generation) {
    const recording =
      code && /explain|walk me through|what does this do|what happened/i.test(question)
        ? trace(code, 'check')
        : undefined
    return guide(question, code, diagnostics || recording?.diagnostics[0]?.message, recording)
  }
  if (!generation[1]?.trim()) throw new Error('Describe the program after "generate:".')
  verifierPath()
  return generate(generation[1], code, diagnostics, configuredModel(), verify)
}
