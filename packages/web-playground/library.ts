import {
  chapters,
  entries,
  examples,
  lessons,
  catalog,
  references,
  type Entry,
} from '../knowledge-base/index.ts'
import { $, button, dialog, esc, icon, inline, markdown, modal, number } from './ui.ts'

const questions = [
  [
    'Which tool establishes a native Rattle proof?',
    ['The browser preview', 'The proof-enabled Bazel build', 'The editor highlighter'],
    1,
    'The browser only evaluates concrete calls. Bazel invokes the Rattle toolchain.',
  ],
  [
    'What makes printing permissible in plain Rattle?',
    ['#[unconfined]', '#[total]', 'ensures'],
    0,
    'Printing performs I/O, so the entry point needs permission for effects.',
  ],
  [
    'Which combination of borrows is permitted for the same value?',
    ['One writer and two live readers', 'Two simultaneous writers', 'Two shared readers'],
    2,
    'A writer needs exclusive access. Shared readers can coexist.',
  ],
  [
    'Who establishes the requires clause?',
    ['The caller', 'The callee on return', 'The console'],
    0,
    'The function can assume its precondition. Its caller must supply the proof.',
  ],
  [
    'What does prove! add?',
    ['A run-time panic', 'An intermediate proof goal', 'An extra output line'],
    1,
    'The proposition becomes available to later goals after it has been established.',
  ],
  [
    'What does unrattle test add to the native build?',
    ['A smaller integer type', 'A proof bypass', 'Execution of the tests'],
    2,
    'Building checks the test bodies. Running tests also exercises their assertions.',
  ],
  [
    'Which command should block a trusted native workflow when a proof fails?',
    ['unrattle check', 'unrattle examples', 'unrattle run --preview'],
    0,
    'Use the nonzero exit status of the proof-enabled build to stop later steps.',
  ],
  [
    'Where should a command-line tool handle printing?',
    ['Inside a total helper', 'In an unconfined entry point', 'Inside an ensures clause'],
    1,
    'Keep I/O outside a total helper so its contract can describe the calculation.',
  ],
  [
    'Why test the maximum allowed input?',
    ['To replace the verifier', 'To exercise the edge of a contract', 'To avoid specifying bounds'],
    1,
    'Boundary tests exercise a particular case while native proofs cover the declared input domain.',
  ],
  [
    'Which rule should you give Claude Code when working on a Rattle proof?',
    ['Weaken ensures until it passes', 'Never weaken contracts or pass --unproved', 'Avoid writing loop invariants'],
    1,
    'Keep contracts locked and repair the body, add prove! checkpoints, or write a lemma in proofs/.',
  ],
  [
    'How can you explore Rattle constructs before memorizing syntax?',
    ['Run unrattle intent or open Build', 'Disable type checking', 'Remove all requires clauses'],
    0,
    'The offline intent advisor and composer map plain-English goals directly to valid Rattle code.',
  ],
] as const

type Handlers = {
  open: (id: string) => void
  lesson: (i: number) => void
  completed: () => string[]
  quiz: string[]
  save: () => void
  backup: () => void
  certificate: () => void
}

export function library(actions: Handlers) {
  function article(entry: Entry) {
    if (entry.path.startsWith('guide/')) return course(chapters.indexOf(entry))
    if (entry.path.endsWith('.rt')) return detail(entry)
    modal(
      'Reference',
      '<article>' +
        markdown(entry.content) +
        '</article><button id="back" class="secondary">All references</button>',
      true,
    )
    button('back').onclick = docs
  }
  function docs() {
    const pages = entries.filter((e) => e.path.endsWith('.md') && !e.path.startsWith('guide/'))
    modal(
      'Reference',
      '<input aria-label="Search official documentation" id="doc-search" placeholder="Search ' +
        catalog.documents.length +
        ' Anthropic documents…" type="search" maxlength="128"><div id="matches"></div><div id="local-pages">' +
        pages
          .map(
            (e) =>
              '<button class="row" id="' +
              e.id +
              '"><span><strong>' +
              esc(e.title) +
              '</strong><small>' +
              esc(e.concepts.join(' · ')) +
              '</small></span>' +
              icon('right') +
              '</button>',
          )
          .join('') +
        '<h3>Anthropic’s Rattle repository</h3>' +
        [
          ['', 'Project overview'],
          ['/blob/main/rattle/README.md', 'Compiler setup'],
          ['/blob/main/rattle/docs/GUIDE.md', 'Language guide'],
          ['/blob/main/rattle/docs/REFERENCE.md', 'Language reference'],
          ['/blob/main/antt/docs/primer.md', 'AnTT primer'],
          ['/tree/main/rattle/examples', 'Verified projects'],
          ['/blob/main/rattle/docs/THREAT_MODEL.md', 'Threat model'],
        ]
          .map(
            ([p, title]) =>
              '<a class="ref" target="_blank" rel="noreferrer" href="https://github.com/anthropics/rattle' +
              p +
              '">' +
              title +
              icon('out') +
              '</a>',
          )
          .join(''),
    )
    for (const e of pages) button(e.id).onclick = () => article(e)
    const input = $<HTMLInputElement>('#doc-search')
    function browse(limit = 20) {
      const results = references(input.value)
      $('#local-pages').hidden = true
      $('#matches').innerHTML =
        '<div class="kicker">' +
        results.length +
        ' documents</div>' +
        results
          .slice(0, limit)
          .map(
            (e) =>
              '<a class="ref" href="' +
              esc(e.url) +
              '" target="_blank" rel="noreferrer"><span>' +
              esc(e.title) +
              '<small>' +
              esc(e.path) +
              '</small></span>' +
              icon('out') +
              '</a>',
          )
          .join('') +
        (results.length > limit ? '<button class="secondary" id="more">Show more</button>' : '')
      if (results.length > limit) button('more').onclick = () => browse(limit + 30)
      $('#dialog-body').scrollTop = 0
    }
    input.oninput = () => {
      if (input.value.trim()) browse()
      else {
        $('#matches').innerHTML = ''
        $('#local-pages').hidden = false
      }
    }
    const all = document.createElement('button')
    all.className = 'secondary'
    all.textContent = 'Browse all ' + catalog.documents.length + ' documents'
    all.onclick = () => browse()
    $('#local-pages').append(all)
  }
  function detail(e: Entry) {
    modal(
      e.title,
      '<p>' +
        (e.preview
          ? 'Run this program in the local preview or create a project from the CLI.'
          : 'This example uses the native Rattle toolchain. The preview can display its source but cannot check the ghost model.') +
        '</p><pre>' +
        esc(e.content) +
        '</pre><pre>unrattle example ' +
        e.id.slice(0, 2) +
        ' demo</pre><a class="ref" href="' +
        esc(e.source) +
        '" rel="noreferrer" target="_blank">Anthropic reference' +
        icon('out') +
        '</a><div class="actions"><button id="back" class="secondary">All examples</button><button id="open" class="primary">Load into editor ' +
        icon('arrow') +
        '</button></div>',
    )
    button('back').onclick = exampleList
    button('open').onclick = () => {
      dialog.close()
      actions.open(e.id)
    }
  }
  function exampleList() {
    modal(
      'Examples',
      '<p>Explore a working program or scaffold it with the CLI. Each example has its own saved draft.</p><button class="row" id="welcome"><strong>Playground demo</strong>' +
        icon('right') +
        '</button>' +
        examples
          .map(
            (e) =>
              '<button class="row" id="ex-' +
              e.id +
              '"><code>' +
              e.id.slice(0, 2) +
              '</code><span><strong>' +
              esc(e.title) +
              '</strong><small>' +
              esc(e.difficulty) +
              ' · ' +
              (e.preview ? 'local preview' : 'native only') +
              '</small></span>' +
              icon('right') +
              '</button>',
          )
          .join(''),
    )
    button('welcome').onclick = () => {
      dialog.close()
      actions.open('welcome')
    }
    for (const e of examples) button('ex-' + e.id).onclick = () => detail(e)
  }

  function curriculum() {
    modal(
      'Practice exercises',
      '<p>' +
        actions.completed().length +
        ' of ' +
        lessons.length +
        ' complete. Repair a program, then press Run to record your progress.</p>' +
        lessons
          .map(
            (lesson, i) =>
              ([0, 3, 6, 9].includes(i)
                ? '<h3>' +
                  ['First steps', 'Contracts and branches', 'Automation projects', 'Boundaries and guards'][
                    i / 3
                  ] +
                  '</h3>'
                : '') +
              '<button class="row" id="practice-' +
              i +
              '"><code>' +
              number(i + 1) +
              '</code><span><strong>' +
              esc(lesson.title) +
              '</strong><small>' +
              esc(lesson.summary) +
              '</small></span>' +
              icon(actions.completed().includes(lesson.id) ? 'pass' : 'right') +
              '</button>',
          )
          .join('') +
        '<div class="actions"><button id="open-cert" class="secondary">' +
        (actions.completed().length >= lessons.length && actions.quiz.length >= chapters.length
          ? 'Claim certificate '
          : 'Course certificate ') +
        icon('arrow') +
        '</button><button id="start" class="secondary">Open learning guide ' +
        icon('arrow') +
        '</button></div><h3>Take your progress with you</h3><p>Back up quiz results, completed exercises and saved code drafts in one local file.</p><button class="secondary" id="save-progress">Back up</button> <button class="secondary" id="open-progress">Restore</button><input id="backup" type="file" accept=".json" hidden><p id="backup-error" role="alert"></p>',
    )
    actions.backup()
    lessons.forEach(
      (_, i) =>
        (button('practice-' + i).onclick = () => {
          dialog.close()
          actions.lesson(i)
        }),
    )
    button('open-cert').onclick = actions.certificate
    button('start').onclick = () => course()
  }

  let last = 0
  function course(i = last) {
    last = i
    const entry = chapters[i]
    const [question, answers, correct, explain] = questions[i]
    const targets = [[1], [1], [2], [3, 4], [5], [], [6], [7], [8, 9], [10, 11], [12]][i] ?? []
    const link =
      targets
        .map(
          (n) =>
            '<button id="practice-' +
            n +
            '" class="secondary">Exercise ' +
            number(n) +
            icon('arrow') +
            '</button>',
        )
        .join('') +
      (i === 5
        ? '<button id="projects" class="secondary">Explore examples' + icon('arrow') + '</button>'
        : '')
    modal(
      'Start here',
      '<div class="book"><div class="contents"><div class="kicker">Learning guide · ' +
        actions.quiz.length +
        ' / ' +
        chapters.length +
        '</div>' +
        chapters
          .map(
            (e, n) =>
              '<button id="chapter-' +
              n +
              '" class="' +
              (n === i ? 'chosen' : '') +
              '">' +
              (actions.quiz.includes(e.id) ? icon('pass') : number(n + 1)) +
              '<span>' +
              esc(e.title) +
              '</span></button>',
          )
          .join('') +
        '</div><article class="page"><div class="kicker">Chapter ' +
        number(i + 1) +
        ' / ' +
        number(chapters.length) +
        '</div>' +
        markdown(entry.content) +
        '<div class="quiz"><h3>' +
        esc(question) +
        '</h3>' +
        answers
          .map(
            (a, n) => '<button class="row" id="answer-' + n + '">' + inline(a) + icon('right') + '</button>',
          )
          .join('') +
        '<p id="verdict" role="status">' +
        (actions.quiz.includes(entry.id) ? '✓ ' + esc(explain) : '') +
        '</p></div><div class="actions">' +
        link +
        '<button class="primary" id="continue">' +
        (i === chapters.length - 1 ? 'View certificate' : 'Next chapter') +
        icon('arrow') +
        '</button></div></article></div>',
      true,
    )
    chapters.forEach((_, n) => (button('chapter-' + n).onclick = () => course(n)))
    answers.forEach(
      (_, n) =>
        (button('answer-' + n).onclick = () => {
          const right = n === correct
          $('#verdict').textContent = (right ? 'Correct. ' : 'Try again. ') + explain
          if (right && !actions.quiz.includes(entry.id)) {
            actions.quiz.push(entry.id)
            actions.save()
            button('chapter-' + i).innerHTML = icon('pass') + '<span>' + esc(entry.title) + '</span>'
            $('.contents .kicker').textContent =
              'Learning guide · ' + actions.quiz.length + ' / ' + chapters.length
          }
        }),
    )
    targets.forEach(
      (n) =>
        (button('practice-' + n).onclick = () => {
          dialog.close()
          actions.lesson(n - 1)
        }),
    )
    if (i === 5) button('projects').onclick = exampleList
    button('continue').onclick = () => {
      if (i < chapters.length - 1) course(i + 1)
      else actions.certificate()
    }
  }
  button('guide').onclick = () => {
    const index = chapters.findIndex((chapter) => !actions.quiz.includes(chapter.id))
    course(index < 0 ? last : index)
  }
  button('docs').onclick = docs
  button('examples').onclick = exampleList
  button('progress').onclick = button('curriculum').onclick = curriculum
  button('mode').onclick = () =>
    modal(
      'Local preview',
      '<p>A bounded interpreter runs a small part of Rattle in a browser worker. It checks the types and example calls it understands. It cannot prove a contract for all inputs.</p><p>The guide uses local notes, your editor and the last diagnostic. Your code stays in this browser. Use the CLI to connect a model and an isolated verifier.</p><a target="_blank" rel="noreferrer" class="ref" href="https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md">Read Anthropic’s guide ' +
        icon('out') +
        '</a>',
    )
  button('cli').onclick = () => {
    modal(
      'CLI setup',
      '<p>Install Node.js 22.18 or later. In the folder containing your downloaded npm archive, run these commands.</p><pre>npm install -g ./unrattle-0.3.0.tgz\nunrattle guide 1\nunrattle learn\nunrattle web</pre><h3>Ask in plain English &amp; compose without syntax</h3><pre>unrattle intent "cap a percentage at 100" --demo\nunrattle compose clamp --name clamp_percent --max 100 --demo</pre><h3>Start a project</h3><pre>unrattle example 06 rack\ncd rack\nunrattle run --preview\nunrattle trace\nunrattle ask "Explain requires"</pre><p>Practice mode works on macOS. Native proof builds need a bootstrapped x86-64 Linux toolchain.</p><button class="secondary" id="native">Read the setup guide ' +
        icon('arrow') +
        '</button>',
    )
    const archive = document.querySelector<HTMLAnchorElement>('#package-download')
    if (archive) {
      const link = archive.cloneNode(true) as HTMLAnchorElement
      link.id = 'get-cli'
      link.hidden = false
      link.className = 'primary'
      link.textContent = 'Download free npm archive'
      $('#dialog-body').prepend(link)
    }
    button('native').onclick = () => course(5)
  }
  return article
}
