import { inject } from '@vercel/analytics'
import { home } from './home.ts'
import { openBuilder } from './builder.ts'
import { openCertificate } from './certificate.ts'
import { guide } from '../agent/guide.ts'

// Enable Vercel Web Analytics only when served over HTTPS (never for offline HTML or loopback dev).
if (location.protocol === 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  inject({ mode: 'production' })
}
import type { Assessment } from '../core/lessons.ts'
import type { Request } from './worker.ts'
import { playback, dataDialog } from './inspect.ts'
import { attachments, readProgress, storageKey } from './progress.ts'
import { fileDialog } from './files.ts'
import type { PreviewResult, Recording } from '../core/preview.ts'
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
sources.set('scratch', '#[unconfined]\nfn main() {\n    println!("Hello, Rattle!");\n}\n')
const state = readProgress(sources)
function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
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
const replay = playback(editor.highlight, () => pane('code'))
for (const _ of lessons) $('#progress').append(document.createElement('b'))
const article = library({
  open: load,
  lesson: (i) => {
    load('lesson-' + lessons[i].id)
  },
  backup: () =>
    attachments(state, sources, () => {
      select(state.selected)
      load(state.active)
    }),
  completed: () => state.completed,
  quiz: state.quiz,
  save: persist,
  certificate: () => openCertificate(state.completed, state.quiz),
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
    (state.completed.includes(current.id)
      ? 'Complete'
      : state.selected < 2
        ? 'Beginner'
        : state.selected < 6
          ? 'Intermediate'
          : 'Applied')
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
  const task = exercise()
  if (task && task !== lessons[state.selected]) select(lessons.indexOf(task))
  $('.file span').textContent = id === 'scratch' ? 'scratch.rt' : 'main.rt'
  diagnostic = ''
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
  replay()
  lastRecording = undefined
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
let lastRecording: Recording | undefined
const log = $('#log')
const workerURL = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: 'text/javascript' }))
function execute(explicit: boolean) {
  cancel()
  replay()
  lastRecording = undefined
  if (explicit && isMobile()) pane('output')
  log.textContent = 'Running preview…'
  const start = performance.now()
  const source = editor.source()
  const run = new Worker(workerURL)
  worker = run
  const fail = (message: string) => {
    if (worker !== run) return
    cancel()
    replay()
    diagnostic = message
    log.textContent = message
  }
  timeout = window.setTimeout(
    () => fail('Preview stopped after 2 seconds. Reduce the input or simplify the program.'),
    2000,
  )
  run.onerror = () => fail('The preview worker could not run. Try opening this page through unrattle web.')
  run.onmessage = ({ data: result }: { data: PreviewResult & Recording & { assessment?: Assessment } }) => {
    if (worker !== run) return
    cancel()
    const ms = Math.round(performance.now() - start)
    editor.mark(result.diagnostics)
    diagnostic = result.diagnostics.map((d) => 'Line ' + d.line + ' · ' + d.message + ' ' + d.hint).join('\n')
    const context = exercise()
    lastRecording = result.assessment?.failureTrace ?? result
    replay(lastRecording)
    button('data').onclick = () => dataDialog(workerURL, source, result.functions, state.active, context)
    const label = context
      ? 'Exercise ' + number(lessons.indexOf(context) + 1)
      : state.active === 'welcome'
        ? 'Playground'
        : state.active === 'scratch'
          ? 'Scratchpad'
          : 'Example ' + state.active.slice(0, 2)
    $('.file').title = label + ' · Project files'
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
        const { passed, message, caseCount } = result.assessment!
        if (!passed) diagnostic = message
        if (passed && explicit) {
          if (!state.completed.includes(context.id)) state.completed.push(context.id)
          progress()
          persist()
        }
        const note = !passed
          ? message + (result.assessment?.failureTrace ? ' Open Trace for this failing case.' : '')
          : state.completed.includes(context.id)
            ? '✓ ' + context.title + ' complete' + (caseCount ? ' · ' + message : '')
            : 'Ready. Press Run to finish this exercise.'
        log.innerHTML += '<p class="notice">' + esc(note) + '</p>'
        if (passed && explicit) {
          const next =
            lessons.find((l, i) => i > lessons.indexOf(context) && !state.completed.includes(l.id)) ??
            lessons.find((l) => !state.completed.includes(l.id))
          const advance = document.createElement('button')
          advance.id = 'advance'
          advance.innerHTML = (next ? 'Start ' + esc(next.title) : 'Claim certificate') + icon('arrow')
          advance.onclick = () =>
            next ? load('lesson-' + next.id) : openCertificate(state.completed, state.quiz)
          log.append(advance)
        }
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
  run.postMessage({ task: 'run', source, lesson: exercise() } satisfies Request)
}
button('run').onclick = () => execute(true)
button('clear').onclick = () => {
  cancel()
  replay()
  lastRecording = undefined
  diagnostic = ''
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
button('file-menu').onclick = button('download').onclick = () =>
  fileDialog(
    editor.source(),
    exercise(),
    (code) => {
      state.drafts.scratch = code
      load('scratch')
    },
    state.drafts.scratch !== undefined,
    () => load('scratch'),
  )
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
    : ['Explain this code', 'How do contracts work?', 'I want to cap a percentage at 100']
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
  const lesson = exercise()
  const answer =
    lesson?.challenge && /hint|stuck|help me/i.test(prompt)
      ? lesson.hint + '\n\nSee ' + chapters[lessons.indexOf(lesson) < 6 ? 4 : 8].path
      : guide(prompt, editor.source(), diagnostic, lastRecording)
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
  if (/want to|wanna|how do i|cap|clamp|divide|builder|compose/i.test(prompt)) {
    const open = document.createElement('button')
    open.className = 'citation'
    open.innerHTML = icon('bulb') + 'Open in No-Code Builder' + icon('out')
    open.onclick = () => launchBuilder('intent', prompt)
    turn.append(open)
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
const launchBuilder = (mode: 'intent' | 'compose' = 'intent', initialQuery = '') =>
  openBuilder(
    (code) => {
      state.drafts.scratch = code
      load('scratch')
      execute(true)
    },
    mode,
    'clamp',
    initialQuery,
  )
button('builder').onclick = () => launchBuilder('intent')
const enter = home(
  () => button('guide').click(),
  () => article(entries.find((e) => e.id === 'rattle-in-depth')!),
  () => launchBuilder('compose'),
  () => article(entries.find((e) => e.id === 'rattle-tips-and-claude-code')!),
)
select(state.selected)
load(state.active, true)
