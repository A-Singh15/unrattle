import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync, accessSync, constants } from 'node:fs'
import { dirname, join, resolve, delimiter } from 'node:path'
import { parseArgs } from 'node:util'
import { projectFiles, type Template } from '../core/templates.ts'
import { native } from '../core/native.ts'
import { preview } from '../core/preview.ts'
import { ask, adviseIntent, composeRattle, COMPOSE_PRESETS, formatIntentReport } from '../agent/index.ts'
import type { ComposePresetId, ScalarType } from '../agent/advisor.ts'
import { serveMcp } from '../agent/mcp.ts'
import { chapters, examples, lessons, references } from '../knowledge-base/index.ts'
import { practiceCommand } from './practice.ts'
import { learn } from './learn.ts'
import { web } from './web.ts'
import { clean, entry, nativeHelp, diagnostics, green, red, yellow, dim, bold } from './terminal.ts'
import pkg from '../../package.json' with { type: 'json' }

function help() {
  console.log(bold('Unrattle') + '  ' + pkg.version + '   ·   Learning workbench & CLI for Anthropic’s Rattle\n')
  console.log(dim('Maintained by AaronS (A-Singh15) · Language & reference by Anthropic (anthropics/rattle)\n'))
  console.log(
    [
      '  init <name> [--template basic|verified-lib|cli-app]',
      '  intent "<goal>" [--demo]   Match a plain-English goal to Rattle constructs',
      '  compose [preset] [--demo]  Generate contract-bearing Rattle without syntax',
      '  guide [chapter]            Explore the Rattle handbook and upstream links',
      '  docs <keywords>            Search Anthropic’s Rattle documentation index',
      '  examples                   List runnable projects and their prerequisites',
      '  example <number> <name>    Create a project from a worked example',
      `  learn [1-${lessons.length}] [--check]     Solve ${lessons.length} exercises in .unrattle/exercises`,
      '  learn --list               Show all exercises and local progress',
      '  trace [--json] [--check]   Step through sample calls and checks',
      '  table <helper> <file.csv>  Evaluate typed input rows and print CSV',
      '  check [--preview]          Build with proofs or sample a lesson locally',
      '  run [--preview] [-- args]  Run the program',
      '  test                       Run native Rattle tests',
      '  ask "<question>"           Ask the offline guide about the entry file',
      '  ask "generate: <request>"  Use a configured model and isolated verifier',
      '  web [--port 4173]          Serve the offline playground on loopback',
      '  mcp                        Start the stdio MCP server',
      '  doctor                     Inspect native prerequisites',
      '  -h, --help                 Show this guide',
      '  -v, --version              Print the installed version',
    ].join('\n'),
  )
  console.log(
    dim(
      '\nPreview samples concrete inputs only. Native builds require a trusted x86-64 Linux Rattle installation.',
    ),
  )
}

function intentCommand(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      demo: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      limit: { type: 'string', default: '3' },
    },
  })
  const query = positionals.join(' ').trim()
  if (!query)
    throw Error(
      'Usage: unrattle intent "<what you want to do>" [--demo] [--json]\nExample: unrattle intent "I want to cap a percentage at 100" --demo',
    )
  const limit = Number(values.limit)
  const report = adviseIntent(query, Number.isInteger(limit) ? limit : 3)
  if (values.json) {
    const first = report.matches[0]
    const demoResult =
      values.demo && first?.previewable ? preview(first.code, 'run') : undefined
    console.log(JSON.stringify({ mode: 'offline-intent', ...report, demo: demoResult }, null, 2))
    return
  }
  console.log(bold('Unrattle  /  Intent Advisor') + dim('   Offline NLP · no API key needed\n'))
  console.log(clean(formatIntentReport(report)))
  const top = report.matches[0]
  if (top) {
    console.log('\n' + bold('Suggested Rattle code') + dim('  (' + (top.previewable ? 'preview + native' : 'native Rattle pattern') + ')'))
    console.log(clean(top.code.trimEnd()))
    if (values.demo) {
      if (top.previewable) {
        const res = preview(top.code, 'run')
        console.log('\n' + bold('Live demo') + dim('  · concrete sample only · no formal proof'))
        if (res.ok) console.log(green('✓ ') + clean(res.output.trimEnd()) + dim(` (${res.checks} checks)`))
        else console.log(red('✗ ') + clean(res.diagnostics[0]?.message ?? 'Preview failed.'))
      } else {
        console.log('\n' + yellow('· ') + 'This pattern requires native Rattle (x86-64 Linux). Explore: ' + top.cliCommand)
      }
    }
  }
}

function composeCommand(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      list: { type: 'boolean', default: false },
      name: { type: 'string' },
      type: { type: 'string' },
      limit: { type: 'string' },
      max: { type: 'string' },
      sample: { type: 'string' },
      write: { type: 'string' },
      demo: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const preset = positionals[0] as ComposePresetId | undefined
  if (values.list || !preset) {
    console.log(bold('Unrattle  /  No-Code Composer') + dim('   Generate contract-bearing Rattle without memorizing syntax\n'))
    for (const p of COMPOSE_PRESETS) {
      console.log('  ' + bold(p.id.padEnd(10)) + ' ' + p.label + dim(' — ' + p.plainGoal))
    }
    console.log(
      '\nExample:\n  unrattle compose clamp --name clamp_percent --type u16 --max 100 --demo\n  unrattle compose batches --limit 8 --write src/main.rt',
    )
    return
  }
  const rawLimit = values.limit ?? values.max
  const composed = composeRattle({
    preset,
    name: values.name,
    type: values.type as ScalarType | undefined,
    limit: rawLimit !== undefined ? Number(rawLimit) : undefined,
    sample: values.sample !== undefined ? Number(values.sample) : undefined,
  })
  if (values.write) {
    const target = resolve(values.write)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, composed.code, 'utf8')
    console.error(green('✓ Wrote ') + values.write)
  }
  const check = preview(composed.code, 'check')
  const run = values.demo ? preview(composed.code, 'run') : undefined
  if (values.json) {
    console.log(JSON.stringify({ ...composed, previewCheck: check, demo: run }, null, 2))
    return
  }
  console.log(clean(composed.code.trimEnd()))
  console.error('\n' + dim(composed.description))
  console.error(
    (check.ok ? green('✓ Preview checks passed') : red('✗ Preview check failed')) +
      dim(` (${check.checks} sample checks · no formal proof)`),
  )
  if (run) {
    if (run.ok) console.error(bold('Demo output: ') + clean(run.output.trimEnd()))
    else console.error(red('Demo failed: ') + clean(run.diagnostics[0]?.message ?? ''))
  }
  if (!check.ok) process.exitCode = 1
}

function init(args: string[], example?: (typeof examples)[number]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { template: { type: 'string', default: 'basic' } },
  })
  const [name] = positionals
  if (positionals.length !== 1 || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(name))
    throw Error('Choose a new directory name with letters, digits, hyphens or underscores.')
  if (!['basic', 'verified-lib', 'cli-app'].includes(values.template))
    throw Error('Choose basic, verified-lib or cli-app.')
  const template = values.template as Template
  const files = projectFiles(name, template, process.env.RATTLE_ROOT)
  if (example) {
    files['src/main.rt'] = example.content
    files['README.md'] += '\n## ' + example.title + '\n\n[Anthropic reference](' + example.source + ')\n'
    if (!example.preview)
      files['README.md'] = files['README.md'].replace(
        /Use .unrattle check --preview.*?prove the crate\./,
        'This example requires the native Rattle toolchain.',
      )
  }
  try {
    mkdirSync(name)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST')
      throw Error(name + ' already exists. Choose a new directory.')
    throw e
  }
  try {
    for (const [path, content] of Object.entries(files)) {
      const file = join(name, path)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, content, { flag: 'wx' })
    }
  } catch (e) {
    rmSync(name, { recursive: true, force: true })
    throw e
  }
  console.log(
    green('✓ Created ' + name) + dim('  ' + template + ' · ' + Object.keys(files).length + ' files'),
  )
  console.log(
    '\n  cd ' +
      name +
      '\n  unrattle ' +
      (example && !example.preview
        ? 'run'
        : template === 'verified-lib'
          ? 'check --preview'
          : template === 'basic'
            ? 'run --preview'
            : 'run -- Ada'),
  )
  console.log(dim('\nNative proofs and tests need Bazel and Rattle. Run unrattle doctor for details.'))
}

function doctor() {
  let moduleRoot: string | undefined
  try {
    const text = readFileSync('MODULE.bazel', 'utf8')
    const path = text.match(
      /local_path_override\(\s*module_name\s*=\s*"rattle"\s*,\s*path\s*=\s*("(?:[^"\\]|\\.)*")/,
    )
    if (path) moduleRoot = resolve(JSON.parse(path[1]))
  } catch {
    /* No generated local override. */
  }
  const root = process.env.RATTLE_ROOT || moduleRoot || resolve('../rattle/rattle')
  const bazel = process.env.UNRATTLE_BAZEL || 'bazel'
  const executable = (p: string) => {
    try {
      accessSync(p, constants.X_OK)
      return true
    } catch {
      return false
    }
  }
  const found = bazel.includes('/')
    ? executable(bazel)
    : (process.env.PATH || '').split(delimiter).some((d) => executable(join(d, bazel)))
  const status = (ok: boolean, msg: string) => console.log((ok ? green('✓ ') : yellow('· ')) + msg)
  status(true, 'Node ' + process.versions.node + ' · offline practice available')
  status(
    process.platform === 'linux' && process.arch === 'x64',
    'Host ' + process.platform + '/' + process.arch + ' · native requires x86-64 Linux with AVX2',
  )
  status(found, 'Bazel command ' + bazel + (found ? '' : ' unavailable'))
  status(
    existsSync(join(root, 'MODULE.bazel')) && executable(join(root, 'build/rattle')),
    'Compiler lookup ' + join(root, 'build/rattle'),
  )
  console.log(
    'Set RATTLE_ROOT to the bootstrapped rattle/ directory.\nhttps://github.com/anthropics/rattle/blob/main/rattle/README.md#building-from-source',
  )
}

async function main([cmd, ...args]: string[]) {
  if (!cmd || ['-h', '--help', 'help'].includes(cmd)) return help()
  if (['-v', '--version'].includes(cmd)) return console.log(pkg.version)
  if (cmd === 'guide') {
    if (!args.length) {
      console.log(bold('Start here · Rattle and Unrattle') + '\n')
      console.log('Rattle is a Rust-like language for expressing and proving program contracts.')
      console.log('Unrattle helps you learn it, scaffold projects and automate checks.\n')
      chapters.forEach((e, i) => console.log(String(i + 1).padStart(2, '0') + '  ' + e.title))
      console.log('\nRead a chapter with unrattle guide 1, or open the interactive guide with unrattle web.')
      return
    }
    const chapter = chapters[Number(args[0]) - 1]
    if (!chapter || args.length !== 1) throw Error('Run unrattle guide to see available chapters.')
    console.log(chapter.content.trimEnd() + '\n')
    return
  }
  if (cmd === 'docs') {
    const results = references(args.join(' '))
    if (!results.length) return console.log('No matching documentation. Try borrow, contracts or proof.')
    for (const doc of results.slice(0, 12))
      console.log(bold(doc.title) + '  ' + dim(doc.path) + '\n' + doc.url)
    console.log(
      results.length + ' matches. Use the Reference search in the playground to browse all results.',
    )
    return
  }
  if (cmd === 'examples') {
    for (const e of examples)
      console.log(
        e.id.slice(0, 2) + '  ' + e.title + '  ' + dim(e.preview ? 'preview + native' : 'native only'),
      )
    return console.log('\nCreate a working directory with unrattle example 04 demo')
  }
  if (cmd === 'example') {
    const example = examples.find((x) => x.id.slice(0, 2) === args[0]?.padStart(2, '0'))
    if (!example || args.length !== 2)
      throw Error('Usage: unrattle example <number> <name>. Run unrattle examples to list projects.')
    return init([args[1]], example)
  }
  if (cmd === 'init') return init(args)
  if (cmd === 'intent' || cmd === 'what' || cmd === 'plan') return intentCommand(args)
  if (cmd === 'compose') return composeCommand(args)
  if (cmd === 'trace' || cmd === 'table') return practiceCommand(cmd, args)
  if (cmd === 'learn') return learn(args)
  if (cmd === 'doctor') return doctor()
  if (cmd === 'web') return web(args)
  if (cmd === 'mcp') return serveMcp()
  if (cmd === 'ask') {
    const question = args.join(' ').trim()
    if (!question) throw Error('Usage: unrattle ask "What does requires mean?"')
    const { source, path } = entry(false)
    const errors = source ? preview(source, 'check').diagnostics : []
    const context = errors.map((d) => path + ':' + d.line + ': ' + d.message + ' ' + d.hint).join('\n')
    console.log(clean(await ask(question, source, context)))
    return
  }
  if (cmd !== 'check' && cmd !== 'run' && cmd !== 'test') throw Error('Unknown command. Use unrattle --help.')
  if (args.length === 1 && args[0] === '--preview' && cmd !== 'test') {
    const { path, source } = entry()
    const result = preview(source, cmd)
    console.error(dim('Practice preview · concrete inputs only · no formal proof'))
    if (!result.ok) {
      console.error(diagnostics(path, result.diagnostics))
      process.exitCode = 1
    } else if (cmd === 'run' && result.output) process.stdout.write(clean(result.output))
    else console.log(green('✓ Preview passed') + '  ' + path)
    return
  }
  if (args.length && (cmd !== 'run' || args[0] !== '--'))
    throw Error('See unrattle --help. Pass program arguments after run --')
  console.error(dim('Native Rattle · Bazel ' + (cmd === 'check' ? 'build' : cmd)))
  const result = await native(process.cwd(), cmd, args.slice(1))
  if (result.stdout) process.stdout.write(result.stdout)
  if (result.stderr) process.stderr.write(result.stderr + (result.stderr.endsWith('\n') ? '' : '\n'))
  if (!result.ok) {
    console.error(
      red('✗ Native ' + cmd + ' failed') +
        '\n' +
        yellow('help  ') +
        nativeHelp(result.stderr + result.stdout),
    )
    process.exitCode = result.code > 0 ? result.code : 1
  } else if (cmd !== 'run') console.log(green('✓ Bazel ' + (cmd === 'check' ? 'build' : cmd) + ' passed'))
}

main(process.argv.slice(2)).catch((e) => {
  console.error(red('error  ') + clean(e instanceof Error ? e.message : String(e)))
  process.exitCode = 1
})
