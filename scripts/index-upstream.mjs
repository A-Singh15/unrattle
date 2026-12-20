// Regenerate the search catalog with Node and curl. Normal builds use the checked-in JSON.
//   node scripts/index-upstream.mjs
//   node scripts/index-upstream.mjs --cache /path/outside/this/repository
//   node scripts/index-upstream.mjs --checkout /path/to/anthropics/rattle
// The checkout must contain the pinned commit. Read only committed files, even if HEAD has moved.
// Optional cache stores the original responses for offline re-indexing.
// Do not distribute that directory as part of the npm package.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parseArgs, promisify } from 'node:util'

const {
  values: { cache, checkout },
} = parseArgs({
  options: { cache: { type: 'string' }, checkout: { type: 'string' } },
})
if (checkout && cache) throw Error('Choose --checkout for Git or --cache for the HTTP cache.')
const commit = '3237c1496bb7566637d2bacf51c67d8c984d4e56'
const repository = 'anthropics/rattle'
const github = 'https://github.com/' + repository
const api = 'https://api.github.com/repos/' + repository + '/git/trees/'
const raw = 'https://raw.githubusercontent.com/' + repository + '/' + commit + '/'
const execute = promisify(execFile)

async function download(url, filename) {
  if (cache) {
    try {
      return await readFile(join(cache, filename))
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
    }
  }
  const { stdout } = await execute(
    'curl',
    [
      '--fail',
      '--silent',
      '--show-error',
      '--location',
      '--proto',
      '=https',
      '--retry',
      '3',
      '--max-time',
      '90',
      '--user-agent',
      'unrattle-reference-index',
      url,
    ],
    { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 },
  )
  if (cache) {
    const path = join(cache, filename)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, stdout)
  }
  return stdout
}

// A recursive query of the repository root is truncated by GitHub.
// Fetch each root directory separately and refuse to publish incomplete results.
async function tree(name, sha, recursive) {
  const url = api + sha + (recursive ? '?recursive=1' : '')
  const response = JSON.parse((await download(url, 'tree-' + name + '.json')).toString('utf8'))
  if (response.sha !== sha || response.truncated !== false || !Array.isArray(response.tree))
    throw Error('Incomplete or mismatched tree for ' + name + '. Clear any stale cache and try again.')
  for (const item of response.tree) {
    if (
      !/^[a-f0-9]{40}$/.test(item.sha) ||
      /[\\:\0]/.test(item.path) ||
      item.path.split('/').some((part) => !part || part === '..' || part === '.')
    )
      throw Error('Invalid tree entry in ' + name)
  }
  return response.tree
}

function label(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*`]/g, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function outline(text, path) {
  let fence = '',
    title = ''
  const headings = new Set()
  for (const line of text.split(/\r?\n/)) {
    const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (delimiter?.startsWith(fence) && line.trim() === delimiter) fence = ''
      continue
    }
    if (delimiter) {
      fence = delimiter
      continue
    }
    const section = /^ {0,3}(#{1,6})\s+(.+)$/.exec(line)
    if (!section) continue
    const heading = label(section[2])
    if (!heading || heading.length > 160) continue
    if (section[1] === '#' && !title) title = heading
    else headings.add(heading)
  }
  if (!title) {
    const stem = path.replace(/\.md$/, '').split('/')
    const basename = stem.pop()
    title = basename === 'README' ? stem.join(' / ') : basename
    if (title.startsWith('LICENSE-') || title === 'LICENSE') title = stem.at(-1) + ' ' + title
  }
  return { title, headings: [...headings] }
}

async function remoteGroups() {
  const root = await tree('root', commit, false)
  return [
    ['root', root],
    ...(await Promise.all(
      root.filter((e) => e.type === 'tree').map(async (e) => [e.path, await tree(e.path, e.sha, true)]),
    )),
  ]
}

async function git(...args) {
  return (
    await execute('git', ['--no-replace-objects', '-C', checkout, ...args], {
      encoding: 'buffer',
      maxBuffer: 32 * 1024 * 1024,
    })
  ).stdout
}

async function localGroups() {
  const listing = await git('ls-tree', '-r', '-z', '--full-tree', commit)
  const groups = new Map([['root', []]])
  for (const record of listing.toString('utf8').split('\0')) {
    if (!record) continue
    const tab = record.indexOf('\t')
    const [, type, sha] = record.slice(0, tab).split(' ')
    const name = record.slice(tab + 1)
    const slash = name.indexOf('/')
    const category = slash < 0 ? 'root' : name.slice(0, slash)
    if (!groups.has(category)) groups.set(category, [])
    groups.get(category).push({ type, sha, path: name.slice(slash + 1) })
  }
  return groups
}

const groups = checkout ? await localGroups() : await remoteGroups()
const stats = {}
const sources = []
for (const [category, entries] of groups) {
  const tally = (stats[category] = { files: 0, rt: 0, antt: 0, md: 0 })
  for (const item of entries) {
    if (item.type !== 'blob') continue
    tally.files++
    const ext = /\.(rt|antt|md)$/.exec(item.path)?.[1]
    if (ext) tally[ext]++
    if (ext !== 'md') continue
    const path = category === 'root' ? item.path : category + '/' + item.path
    sources.push({ path, category, sha: item.sha })
  }
}

// Keep memory use bounded. Git's blob ID checks that each response is the expected file.
const documents = []
async function index() {
  while (sources.length) {
    const { path, category, sha } = sources.shift()
    const encoded = path.split('/').map(encodeURIComponent).join('/')
    const bytes = checkout
      ? await git('cat-file', 'blob', sha)
      : await download(raw + encoded, 'docs/' + path)
    const actual = createHash('sha1')
      .update('blob ' + bytes.length + '\0')
      .update(bytes)
      .digest('hex')
    if (actual !== sha) throw Error('Content mismatch for ' + path)
    const { title, headings } = outline(bytes.toString('utf8'), path)
    documents.push({ path, title, category, headings, url: github + '/blob/' + commit + '/' + encoded })
  }
}
await Promise.all(Array.from({ length: 8 }, index))
documents.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
if (new Set(documents.map((d) => d.path)).size !== Object.values(stats).reduce((n, x) => n + x.md, 0))
  throw Error('Unexpected duplicate or missing document')
await writeFile(
  new URL('../packages/knowledge-base/upstream.json', import.meta.url),
  JSON.stringify({ commit, stats, documents }, null, 2) + '\n',
)
console.log('Indexed ' + documents.length + ' Markdown files at ' + commit)
