import { mkdirSync, lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { lessons } from '../knowledge-base/index.ts'
import { preview } from '../core/preview.ts'
import { assess } from '../core/lessons.ts'
import { printTrace, printFrames } from './practice.ts'
import { green, yellow, bold, dim, diagnostics, clean } from './terminal.ts'

function ensureDirectory(path: string) {
  const existing = lstatSync(path, { throwIfNoEntry: false })
  if (!existing) mkdirSync(path)
  else if (!existing.isDirectory()) throw Error('Expected a local directory at ' + path)
}

function setup() {
  ensureDirectory('.unrattle')
  ensureDirectory('.unrattle/exercises')
  return lessons.map((lesson) => {
    const path = '.unrattle/exercises/' + lesson.id + '.rt'
    if (!lstatSync(path, { throwIfNoEntry: false })) writeFileSync(path, lesson.starter, { flag: 'wx' })
    const read = () => {
      const file = lstatSync(path)
      if (!file.isFile() || file.nlink !== 1 || file.size > 131072)
        throw Error('Expected a small local file at ' + path)
      return readFileSync(path, 'utf8')
    }
    function evaluate(show = false) {
      const source = read()
      const result = preview(source)
      const { passed, message } = assess(lesson, source, result)
      if (show) {
        console.log('\n' + bold(lesson.title) + '   ' + dim(path))
        console.log(lesson.body + '\n')
        console.log(
          clean(source)
            .trimEnd()
            .split('\n')
            .map((s, i) => dim(String(i + 1).padStart(3) + '  ') + s)
            .join('\n'),
        )
        if (!result.ok) console.log('\n' + diagnostics(path, result.diagnostics))
        else
          console.log(
            '\n' + clean(result.output.trimEnd()) + '\n' + (passed ? green('✓ ' + message) : yellow(message)),
          )
      }
      return passed
    }
    return { lesson, path, read, evaluate }
  })
}

export async function learn(args: string[]) {
  const count = lessons.length
  const valid = (s: string) => /^[1-9]\d*$/.test(s) && Number(s) <= count
  if (args.length === 1 && args[0] === '--list') {
    for (const [i, t] of setup().entries())
      console.log(
        (t.evaluate() ? green('✓') : '·') +
          ' ' +
          String(i + 1).padStart(2, '0') +
          '  ' +
          t.lesson.title +
          '  ' +
          dim(t.lesson.summary),
      )
    return
  }
  const check = args.includes('--check')
  const rest = args.filter((a) => a !== '--check')
  if (rest.length > 1 || (rest.length && !valid(rest[0])))
    throw Error('Usage: unrattle learn [1-' + count + '] [--check] or unrattle learn --list')
  const tasks = setup()
  const pending = () => tasks.findIndex((t) => !t.evaluate())
  let index = rest[0] ? Number(rest[0]) - 1 : pending()
  console.log(bold('Unrattle  /  Practice') + dim('    Local examples · no formal proof'))
  const done = () =>
    console.log(
      green('✓ All ' + count + ' exercises complete. Try unrattle init counter --template verified-lib'),
    )
  if (index < 0) return done()
  if (check) {
    if (!tasks[index].evaluate(true)) process.exitCode = 1
    if (!rest.length) console.log(dim(tasks.filter((t) => t.evaluate()).length + '/' + count + ' complete'))
    return
  }
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: !!process.stdin.isTTY,
  })
  function show() {
    const passed = tasks[index].evaluate(true)
    console.log(dim('\n' + tasks.filter((t) => t.evaluate()).length + '/' + count + ' complete'))
    console.log(
      passed
        ? 'Enter  next    q  quit'
        : 'Edit the file and press Enter, or type a line number and its replacement.\nh  hint    t  trace    1–' +
            count +
            '  switch lesson    q  quit',
    )
    rl.setPrompt('› ')
    rl.prompt()
  }
  try {
    show()
    for await (const command of rl) {
      const task = tasks[index]
      const key = command.trim()
      if (key === 'q' || key === 'quit') break
      if (key === 'h' || key === 'hint') {
        console.log(yellow(task.lesson.hint))
        rl.prompt()
        continue
      }
      if (key === 't' || key === 'trace') {
        const source = task.read()
        const { failureTrace } = assess(task.lesson, source, preview(source))
        if (failureTrace) printFrames(failureTrace)
        else printTrace(task.path, source)
        rl.prompt()
        continue
      }
      if (valid(key)) index = Number(key) - 1
      else if (!key || key === 'check' || key === 'n') {
        if (task.evaluate()) {
          console.log(green('✓ ' + task.lesson.title))
          index = pending()
          if (index < 0) return done()
        }
      } else {
        const edit = command.match(/^(\d+)\s(.*)$/)
        const lines = task.read().split('\n')
        if (!edit || +edit[1] < 1 || +edit[1] > lines.length || edit[2].length > 4096) {
          console.log('Use a line number and replacement, for example 2 fn main() {')
          rl.prompt()
          continue
        }
        const i = +edit[1] - 1
        lines[i] = (lines[i].match(/^\s*/)?.[0] ?? '') + edit[2].trimStart()
        writeFileSync(task.path, lines.join('\n'))
      }
      show()
    }
  } finally {
    rl.close()
  }
}
