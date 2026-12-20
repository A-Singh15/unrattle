import { home } from './home.ts'
import { guide } from '../agent/guide.ts'
import { assess } from '../core/lessons.ts'
import type { PreviewResult } from '../core/preview.ts'
import { entries, examples, lessons, chapters } from '../knowledge-base/index.ts'
import { logo, plate, sun } from './art.ts'
import { createEditor } from './editor.ts'
import { $, button, dialog, esc, icon, inline, initChrome, modal, notify, number } from './ui.ts'
import { library } from './library.ts'

declare const __WORKER_SOURCE__: string
const demo = [
  '// A small program with a contract',
  '#[total]',
  'fn double(n: u8) -> u8',
  '    requires { n < 128 }',
  '    ensures { result ≡ n + n }',
  '{',
  '    n + n',
  '}',
  '',
  '#[unconfined]',
  'fn main() {',
  '    // Change this value and run again.',
  '    let x: u8 = 21;',
  '    println!("Hello, Rattle!");',
  '    println!("Double {} is {}.", x, double(x));',
  '}',
  '',
].join('\n')
const sources = new Map<string, string>([['welcome', demo]])
for (const l of lessons) sources.set('lesson-' + l.id, l.starter)
for (const e of examples) sources.set(e.id, e.content)
const key = 'unrattle-practice-v1'
function restore() {
  const state = {
    selected: 0,
    active: 'welcome',
    completed: [] as string[],
    quiz: [] as string[],
    drafts: {} as Record<string, string>,
  }
  try {
    const old = JSON.parse(localStorage.getItem(key) || '{}')
    if (Number.isInteger(old.selected) && lessons[old.selected]) state.selected = old.selected
    if (sources.has(old.active)) state.active = old.active
    state.completed = lessons
      .filter((e) => Array.isArray(old.completed) && old.completed.includes(e.id))
      .map((e) => e.id)
    state.quiz = chapters.filter((e) => Array.isArray(old.quiz) && old.quiz.includes(e.id)).map((e) => e.id)
    for (const id of sources.keys()) {
      if (typeof old.drafts?.[id] === 'string' && old.drafts[id].length <= 32768)
        state.drafts[id] = old.drafts[id]
    }
  } catch {
    /* Private windows can disable local storage. */
  }
  return state
}
const state = restore()
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    $('#save').textContent = 'Saved on this device'
  } catch {
    $('#save').textContent = 'Session only'
  }
}
function text() {
  return state.drafts[state.active] ?? sources.get(state.active)!
}
const exercise = () => lessons.find((e) => 'lesson-' + e.id === state.active)
const isMobile = () => matchMedia('(max-width: 940px)').matches
function pane(name: string) {
  $('main').dataset.pane = name
  document
    .querySelectorAll<HTMLElement>('[data-show]')
    .forEach((b) => b.classList.toggle('on', b.dataset.show === name))
}

initChrome()
$('.logo').innerHTML = logo()
$('.sun').innerHTML = sun()
const mac = /Mac|iPhone|iPad/.test(navigator.platform)
const mod = mac ? '⌘' : 'Ctrl'
$('#run kbd').textContent = mod + ' ↵'
document
  .querySelectorAll<HTMLElement>('[data-show]')
  .forEach((b) => (b.onclick = () => pane(b.dataset.show!)))

const editor = createEditor($('#editor'), text(), changed, () => execute(true))
const article = library({
  open: load,
  lesson: (i) => {
    select(i)
    load('lesson-' + lessons[i].id)
  },
  completed: () => state.completed,
  quiz: state.quiz,
  save: persist,
})
function progress() {
  $('#progress span').textContent = state.completed.length + ' / ' + lessons.length
  document
    .querySelectorAll('#progress b')
    .forEach((b, i) => b.classList.toggle('finished', state.completed.includes(lessons[i].id)))
  $('#progress').title = state.completed.length + ' of ' + lessons.length + ' exercises complete'
  const current = lessons[state.selected]
  $('#lesson-no').textContent =
    'Lesson ' +
    number(state.selected + 1) +
    '   /   ' +
    (state.completed.includes(current.id) ? 'Complete' : state.selected === 2 ? 'Intermediate' : 'Beginner')
  $('#task').innerHTML = inline(
    (exercise() === current ? '' : 'Load the exercise. ') + current.body.split('\n\n')[1],
  )
  $('#load span').textContent =
    exercise() === current
      ? 'Go to editor'
      : state.drafts['lesson-' + current.id] !== undefined
        ? 'Resume in editor'
        : 'Load into editor'
}
function select(i: number) {
  state.selected = i
  const cur = lessons[i]
  const [body, task] = cur.body.split('\n\n')
  $('.reading .plate').innerHTML = plate(i)
  $('#lesson-title').textContent = cur.title
  $('#body').innerHTML = inline(body)
  $('#task').innerHTML = inline(task)
  $<HTMLDetailsElement>('#hint').open = false
  $('#hint p').innerHTML = inline(cur.hint)
  button('prev').disabled = i === 0
  button('next').innerHTML = (i === lessons.length - 1 ? 'All lessons' : 'Next lesson') + icon('right')
  $('.reading').scrollTop = 0
  progress()
  persist()
}
$('#hint').ontoggle = () =>
  ($('#hint span').textContent = $<HTMLDetailsElement>('#hint').open ? 'Hide hint' : 'Show hint')
button('load').onclick = () => {
  load('lesson-' + lessons[state.selected].id)
  editor.focus()
}
button('next').onclick = () =>
  state.selected === lessons.length - 1 ? button('curriculum').click() : select(state.selected + 1)
button('prev').onclick = () => select(state.selected - 1)
button('playground').onclick = () => {
  enter()
  pane('code')
  editor.focus()
}
function load(id: string, first = false) {
  if (!first) enter()
  state.active = id
  editor.set(text())
  progress()
  persist()
  pane('code')
  startChat()
  execute(false)
}
function changed() {
  const source = editor.source()
  if (source.length <= 32768) {
    state.drafts[state.active] = source
    persist()
  } else $('#save').textContent = 'Too large to save'
  cancel()
  diagnostic = ''
  log.textContent = 'Checking…'
  debounce = window.setTimeout(() => execute(false), 450)
}
function cancel() {
  clearTimeout(debounce)
  clearTimeout(timeout)
  worker?.terminate()
  worker = undefined
}
let worker: Worker | undefined,
  debounce = 0,
  timeout = 0,
  diagnostic = ''
const log = $('#log')
const workerURL = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: 'text/javascript' }))
function execute(explicit: boolean) {
  cancel()
  if (explicit && isMobile()) pane('output')
  log.textContent = 'Running preview…'
  const start = performance.now()
  const source = editor.source()
  const run = new Worker(workerURL)
  worker = run
  const fail = (message: string) => {
    if (worker !== run) return
    cancel()
    diagnostic = message
    log.textContent = message
  }
  timeout = window.setTimeout(
    () => fail('Preview stopped after 2 seconds. Reduce the input or simplify the program.'),
    2000,
  )
  run.onerror = () => fail('The preview worker could not run. Try opening this page through unrattle web.')
  run.onmessage = ({ data: result }: { data: PreviewResult }) => {
    if (worker !== run) return
    cancel()
    const ms = Math.round(performance.now() - start)
    editor.mark(result.diagnostics)
    diagnostic = result.diagnostics
      .map((d) => 'Line ' + d.line + ' · ' + d.message + ' ' + d.hint)
      .join('\n')
    const context = exercise()
    const label = context
      ? 'Exercise ' + number(lessons.indexOf(context) + 1)
      : state.active === 'welcome'
        ? 'Playground'
        : 'Example ' + state.active.slice(0, 2)
    $('.file').title = label + ' · main.rt'
    log.innerHTML = '<div class="command"><span>›</span> unrattle run --preview</div>'
    if (result.ok) {
      const checks =
        result.checks === 0
          ? 'Preview passed'
          : result.checks + ' sample check' + (result.checks === 1 ? '' : 's') + ' passed'
      log.innerHTML +=
        '<pre>' +
        esc(result.output || 'No output') +
        '</pre><div class="status">' +
        icon('pass') +
        checks +
        '<span>·</span>' +
        ms +
        ' ms</div>'
      if (context) {
        const { passed, message } = assess(context, source, result)
        if (passed && explicit) {
          if (!state.completed.includes(context.id)) state.completed.push(context.id)
          progress()
          persist()
        }
        const note = !passed
          ? message
          : state.completed.includes(context.id)
            ? '✓ ' + context.title + ' complete'
            : 'Ready. Press Run to finish this exercise.'
        log.innerHTML += '<p class="notice">' + esc(note) + '</p>'
      }
    } else {
      const d = result.diagnostics[0]
      log.innerHTML +=
        '<button id="jump" class="mistake">' +
        icon('error') +
        'Line ' +
        d.line +
        ', column ' +
        d.column +
        '</button><pre>' +
        esc(d.message) +
        '</pre><p>' +
        esc(d.hint) +
        '</p>'
      button('jump').onclick = () => {
        pane('code')
        editor.focus(d.line)
      }
    }
    log.scrollTop = 0
  }
  run.postMessage(source)
}
button('run').onclick = () => execute(true)
button('clear').onclick = () => {
  cancel()
  log.textContent = 'Output cleared. Run the program to see results.'
}
button('reset').onclick = () => {
  if (editor.source() === sources.get(state.active)) return notify('Already at the original code')
  modal(
    'Restore original code?',
    '<p>This replaces changes to the open file. Your other drafts and completed lessons will stay saved.</p><div class="actions"><button class="secondary" id="cancel">Cancel</button><button class="primary" id="restore">Restore code</button></div>',
  )
  button('cancel').onclick = () => dialog.close()
  button('restore').onclick = () => {
    dialog.close()
    delete state.drafts[state.active]
    load(state.active)
  }
}
button('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(editor.source())
    notify('Copied main.rt')
  } catch {
    editor.focus()
    notify('Use ' + mod + ' + A, then ' + mod + ' + C to copy')
  }
}
button('download').onclick = () => {
  const a = document.createElement('a')
  a.download = 'main.rt'
  a.href = URL.createObjectURL(new Blob([editor.source()], { type: 'text/plain;charset=utf-8' }))
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
for (const [symbol, meaning] of Object.entries({
  '≡': 'equality',
  '≤': 'at most',
  '≥': 'at least',
  '×': 'and',
  '⊎': 'or',
  '→': 'implies',
})) {
  const b = document.createElement('button')
  b.textContent = symbol
  b.title = 'Insert ' + symbol + ' · ' + meaning
  b.onclick = () => editor.insert(symbol)
  $('.symbols').append(b)
}

const chat = $('#chat')
const question = $<HTMLTextAreaElement>('#ask textarea')
const send = $<HTMLButtonElement>('#ask button')
function startChat() {
  const options = exercise()
    ? ['Give me a hint', 'Explain this code']
    : ['Explain this code', 'How do contracts work?']
  chat.innerHTML =
    '<p class="welcome">I can explain your code, help you fix errors, or walk you through a Rattle concept.</p><div class="suggestions">' +
    options.map((p) => '<button>' + p + icon('out') + '</button>').join('') +
    '</div>'
  chat.querySelectorAll('button').forEach((b) => (b.onclick = () => reply(b.textContent!)))
  question.value = ''
  send.disabled = true
}
function reply(message: string) {
  const prompt = message.trim()
  if (!prompt) return
  chat.querySelector('.suggestions')?.remove()
  const answer = guide(prompt, editor.source(), diagnostic)
  const [body, path] = answer.split('\n\nSee ')
  const turn = document.createElement('div')
  turn.innerHTML = '<p class="user">' + esc(prompt) + '</p><p class="response">' + esc(body) + '</p>'
  const ref = entries.find((e) => e.path === path)
  if (ref) {
    const b = document.createElement('button')
    b.className = 'citation'
    b.innerHTML = icon('book') + esc(ref.title) + icon('out')
    b.onclick = () => article(ref)
    turn.append(b)
  }
  chat.append(turn)
  question.value = ''
  send.disabled = true
  chat.scrollTop = chat.scrollHeight
}
question.addEventListener('input', () => (send.disabled = !question.value.trim()))
question.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    reply(question.value)
  }
}
$('#ask').onsubmit = (e) => {
  e.preventDefault()
  reply(question.value)
}
button('newchat').onclick = () => {
  startChat()
  question.focus()
}
button('keys').onclick = () =>
  modal(
    'Keyboard shortcuts',
    '<p><kbd>' +
      mod +
      ' + Enter</kbd> Run the editor</p><p><kbd>' +
      mod +
      ' + /</kbd> Toggle a line comment</p><p><kbd>Tab</kbd> Indent code</p><p><kbd>Esc then Tab</kbd> Move focus out of the editor</p><p><kbd>Enter</kbd> Send a guide question</p><p><kbd>Shift + Enter</kbd> Add a line in a question</p>',
  )
const enter = home(
  () => article(chapters[0]),
  () => article(entries.find((e) => e.id === 'rattle-in-depth')!),
)
select(state.selected)
load(state.active, true)
