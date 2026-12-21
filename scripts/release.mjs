import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
mkdirSync('release', { recursive: true })
const read = (p) => readFileSync(p, 'utf8')
const reg = JSON.parse(read('package.json'))
const filename = reg.name + '-' + reg.version + '.tgz'
execFileSync('npm', ['pack', '--pack-destination', 'release'], { stdio: 'inherit' })
const archive = readFileSync('release/' + filename)
const tag =
  '<a hidden id="package-download" download="' +
  filename +
  '" href="data:application/gzip;base64,' +
  archive.toString('base64') +
  '"></a>'
const page = read('dist/index.html')
if (!page.includes('<!--ARCHIVE-->')) throw Error('No package slot in the app')
writeFileSync(
  'release/Unrattle.html',
  page.replace('<!--ARCHIVE-->', () => tag),
)
const kb = 'packages/knowledge-base/'
const course = readdirSync(kb + 'guide')
  .sort()
  .map((f) => read(kb + 'guide/' + f))
const practice = JSON.parse(read(kb + 'lessons.json'))
const handbook = [
  '# Unrattle · A practical guide to Rattle',
  'A free course for developers—maintained by **Aaron S (`A-Singh15`)** as an independent learning platform and CLI for [Anthropic’s Rattle](https://github.com/anthropics/rattle). Start with the playground or install the CLI with Node.js 22.18 or later. Run `npm install -g unrattle` (or `npm install -g ./unrattle-' +
    reg.version +
    '.tgz` offline), then `unrattle web`, `unrattle learn`, or `unrattle intent "I want to cap a percentage at 100" --demo`. The browser and CLI preview cover sample inputs. Chapter 6 explains native proof checking.',
  '## Contents',
  course.map((c, i) => i + 1 + '. ' + c.split('\n')[0].slice(2)).join('\n'),
  ...course.map((c, i) => c.replace(/^# /, '# ' + String(i + 1).padStart(2, '0') + ' · ')),
  read(kb + 'syntax-and-semantics.md'),
  read(kb + 'idioms-and-patterns.md'),
  read(kb + 'rattle-in-depth.md'),
  read(kb + 'rattle-tips-and-claude-code.md'),
  '# Practice workbook',
  'Run `unrattle learn --list` to see progress or open Lessons in the playground. Keep your own solution, then run it against the supplied cases. The examples section contains worked programs.',
  ...practice.map((l, i) =>
    [
      '## ' + String(i + 1).padStart(2, '0') + ' · ' + l.title,
      l.body,
      '```rattle\n' + l.starter + '```',
      '### Hint',
      l.hint,
      l.challenge
        ? '### Sample inputs and expected outputs\n\n```csv\n' +
          [[...l.challenge.header, 'result'], ...l.challenge.cases].map((row) => row.join(',')).join('\n') +
          '\n```'
        : 'Expected output is `' + l.expected + '`.',
    ].join('\n\n'),
  ),
  '# Example programs',
  ...readdirSync(kb + 'examples')
    .sort()
    .map((f) => '## ' + f + '\n\n```rattle\n' + read(kb + 'examples/' + f) + '```'),
  '# Index of upstream documentation',
  'The index covers every Markdown file in the pinned repository. Search the paths and headings with `unrattle docs <keywords>`.',
  JSON.parse(read(kb + 'upstream.json'))
    .documents.map((e) => '- [`' + e.path + '`](' + e.url + ')')
    .join('\n'),
]
writeFileSync('release/Unrattle-Guide.md', handbook.join('\n\n') + '\n')
