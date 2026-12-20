import { $, button, dialog, esc, icon, modal, number } from './ui.ts'
import { download } from './files.ts'
import type { Recording, Signature } from '../core/preview.ts'
import type { Lesson } from '../knowledge-base/index.ts'
import type { table } from '../core/table.ts'
import type { Request } from './worker.ts'

/** Replay the last bounded worker result. Stepping does not re-run user code. */
export function playback(highlight: (n: number) => void, showEditor: () => void) {
  const panel = $('#steps')
  const launch = button('trace')
  const range = $<HTMLInputElement>('#step-range')
  const back = button('step-back'),
    next = button('step-next')
  let record: Recording | undefined
  let i = 0
  function close() {
    panel.hidden = true
    launch.setAttribute('aria-expanded', 'false')
    highlight(0)
  }
  function draw(index: number) {
    if (!record) return
    const frames = record.frames
    i = Math.max(0, Math.min(frames.length - 1, index))
    const frame = frames[i]
    range.value = String(i)
    back.disabled = i === 0
    next.disabled = i === frames.length - 1
    $('#step-count').textContent =
      number(i + 1) + ' / ' + number(frames.length) + (record.truncated ? '+' : '')
    $('#step-meta').textContent =
      'Line ' + frame.line + ' · ' + frame.kind + (frame.fn ? ' · ' + frame.fn : '')
    $('#step-detail').textContent = frame.detail
    const vars = $('#step-locals')
    vars.innerHTML = frame.locals
      .map(([name, value]) => '<code>' + esc(name) + ' = ' + (value ?? '()') + '</code>')
      .join('')
    if (!frame.locals.length)
      vars.textContent = frame.kind === 'error' ? 'See Output for the diagnostic.' : 'No local values yet.'
    highlight(frame.line)
  }
  range.oninput = () => draw(Number(range.value))
  back.onclick = () => draw(i - 1)
  next.onclick = () => draw(i + 1)
  button('exit-steps').onclick = close
  launch.onclick = () => {
    if (!panel.hidden) return close()
    if (!record?.frames.length) return
    showEditor()
    panel.hidden = false
    launch.setAttribute('aria-expanded', 'true')
    range.max = String(record.frames.length - 1)
    draw(0)
    range.focus()
  }
  return (data?: Recording) => {
    close()
    record = data
    launch.disabled = !data?.frames.length
    button('data').disabled = !data?.functions.length
    button('data').title = data?.functions.length
      ? 'Run a helper on several inputs'
      : 'Add a scalar helper with arguments and a return value to run data'
  }
}

function initialRows(fn: Signature, lesson?: Lesson) {
  const header = fn.params.map((p) => p.name).join(',')
  const c = lesson?.challenge
  const sample: Record<string, string> = {
    'double:n': '0\n21\n127',
    'next:n': '0\n100\n254',
    'rack_watts:servers,watts_each': '12,450\n13,450\n14,450',
    'batches:jobs': '0\n8\n9\n19',
  }
  const rows =
    c?.name === fn.name
      ? c.cases.map((row) => row.slice(0, -1).join(',')).join('\n')
      : (sample[fn.name + ':' + header] ??
        [0, 1].map((n) => fn.params.map((p) => (p.type === 'bool' ? !!n : n)).join(',')).join('\n'))
  return header + '\n' + rows
}

const drafts = new Map<string, string>()
export function dataDialog(url: string, source: string, funcs: Signature[], active: string, lesson?: Lesson) {
  if (!funcs.length) return
  modal(
    'Run a data table',
    `
    <p>Call a helper once per row. Check up to 256 inputs in the local preview. The table skips main and the program’s tests.</p>
    <form class="fields" id="data-form">
      <label>Function<select id="helper">${funcs.map((f, i) => '<option value="' + i + '">' + esc(f.name) + ' → ' + esc(f.result) + '</option>').join('')}</select></label>
      <label>Inputs in CSV format<textarea id="csv" rows="6" maxlength="32768" spellcheck="false"></textarea></label>
      <small id="params"></small>
      <div class="actions"><button class="secondary" type="button" id="data-reset">Sample inputs</button>
      <button class="primary" id="evaluate-rows">${icon('play')}Run rows</button></div>
    </form>
    <div id="results" role="status" aria-live="polite"></div>`,
  )
  const pick = $<HTMLSelectElement>('#helper')
  const csv = $<HTMLTextAreaElement>('#csv')
  const output = $('#results')
  const run = button('evaluate-rows')
  const current = () => funcs[Number(pick.value)]
  const key = () =>
    active +
    '-' +
    current().name +
    '-' +
    current()
      .params.map((p) => p.name)
      .join(',')
  let worker: Worker | undefined,
    timer = 0
  function cancel() {
    clearTimeout(timer)
    worker?.terminate()
    worker = undefined
    run.disabled = false
    output.replaceChildren()
  }
  dialog.addEventListener('close', cancel, { once: true })
  function refresh(reset = false) {
    cancel()
    const fn = current()
    $('#params').textContent = fn.params.map((p) => p.name + ' · ' + p.type).join('     /     ')
    if (reset) drafts.delete(key())
    csv.value = drafts.get(key()) ?? initialRows(fn, lesson)
  }
  csv.oninput = () => {
    cancel()
    if (!drafts.has(key()) && drafts.size >= 24) drafts.delete(drafts.keys().next().value!)
    drafts.set(key(), csv.value)
  }
  pick.onchange = () => refresh()
  button('data-reset').onclick = () => refresh(true)
  refresh()
  $('#data-form').onsubmit = (e) => {
    e.preventDefault()
    cancel()
    const job = new Worker(url)
    worker = job
    run.disabled = true
    output.textContent = 'Checking rows…'
    function fail(message: string) {
      if (job !== worker) return
      cancel()
      output.textContent = message
    }
    timer = window.setTimeout(() => fail('Stopped after two seconds. Try fewer rows.'), 2000)
    job.onerror = () => fail('The local worker could not run.')
    job.onmessage = ({ data }: { data: { result?: ReturnType<typeof table>; error?: string } }) => {
      if (job !== worker) return
      const result = data.result
      if (!result) return fail(data.error || 'Could not evaluate this table.')
      cancel()
      output.innerHTML = `<div class="table-heading"><strong>${result.data.length} rows · ${result.checks} checks</strong>
        <button id="save-csv">${icon('download')}Save CSV</button></div>
        <div class="table"><table><thead><tr>${result.columns.map((h) => '<th>' + esc(h) + '</th>').join('')}</tr></thead><tbody>${result.data.map((row) => '<tr>' + row.map((value) => '<td>' + value + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
      button('save-csv').onclick = () =>
        download(current().name + '-results.csv', new Blob([result.csv], { type: 'text/csv;charset=utf-8' }))
      output.scrollIntoView({ block: 'nearest' })
    }
    job.postMessage({ task: 'table', name: current().name, source, csv: csv.value } satisfies Request)
  }
}
