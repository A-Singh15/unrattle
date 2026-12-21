import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, chmodSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))
await import('./prepare-motion.mjs')
mkdirSync('dist', { recursive: true })
const read = (path) => readFileSync(path, 'utf8')
const kb = 'packages/knowledge-base'
const web = 'packages/web-playground'
const manifest = JSON.parse(read(kb + '/manifest.json'))
const paths = [
  ...readdirSync(kb).filter((p) => p.endsWith('.md')),
  ...['examples', 'guide'].flatMap((dir) => readdirSync(kb + '/' + dir).map((p) => dir + '/' + p)),
]
if (
  new Set(manifest.map((x) => x.id)).size !== manifest.length ||
  paths.length !== manifest.length ||
  paths.some((p) => !manifest.find((e) => e.path === p))
)
  throw Error('Knowledge manifest is incomplete')
const data = Object.fromEntries(paths.map((p) => [p, read(join(kb, p))]))
const embed = {
  name: 'knowledge',
  setup(build) {
    build.onLoad({ filter: /[\\/]knowledge-base[\\/]read\.ts$/ }, () => ({
      contents: 'const data = ' + JSON.stringify(data) + '; export const read = path => data[path]',
    }))
  },
}
const options = { bundle: true, plugins: [embed], charset: 'utf8', logLevel: 'warning' }
await build({
  ...options,
  entryPoints: ['packages/cli/index.ts'],
  outfile: 'dist/cli.mjs',
  format: 'esm',
  platform: 'node',
  target: 'node22',
  banner: { js: '#!/usr/bin/env node' },
})
chmodSync('dist/cli.mjs', 0o755)

async function client(entry, define = {}) {
  const result = await build({
    ...options,
    entryPoints: [web + '/' + entry],
    write: false,
    platform: 'browser',
    target: 'es2022',
    minify: true,
    jsx: 'automatic',
    define,
    loader: { '.woff2': 'dataurl' },
    outfile: 'dist/' + entry.replace('.ts', '.js'),
  })
  return result.outputFiles.find((f) => f.path.endsWith(entry.endsWith('css') ? '.css' : '.js')).text
}
const worker = await client('worker.ts')
const js = await client('app.ts', { __WORKER_SOURCE__: JSON.stringify(worker) })
const css = await client('style.css')
const page = read(web + '/index.html')
  .replace('<!--CSS-->', () => '<style>' + css + '</style>')
  .replace('<!--JS-->', () => '<script>' + js.replaceAll(/<\\?\/script/gi, '<\\/script') + '</script>')
const deps = [
  'react',
  'react-dom',
  'scheduler',
  '@vercel/analytics',
  '@fontsource-variable/inter',
  '@fontsource-variable/source-serif-4',
  '@fontsource/jetbrains-mono',
  'lucide',
  ...['commands', 'language', 'lint', 'state', 'view'].map((n) => '@codemirror/' + n),
  '@lezer/common',
  '@lezer/highlight',
  '@lezer/lr',
  'crelt',
  'style-mod',
  'w3c-keyname',
  '@marijn/find-cluster-break',
  '@codemirror/streamparser',
]
const notices =
  read('REACT-BITS-LICENSE.md') +
  '\n\n' +
  deps
    .map((name) => {
      const dir = resolve('node_modules', name)
      if (!Object.keys(JSON.parse(read('package-lock.json')).packages).includes('node_modules/' + name))
        return ''
      const file = readdirSync(dir).find((p) => /^licen[cs]e/i.test(p))
      if (!file) throw Error('Missing license for ' + name)
      return name + '\n' + read(join(dir, file))
    })
    .join('\n\n')
writeFileSync('dist/THIRD_PARTY.txt', notices)
writeFileSync('dist/index.html', page + '\n<!--\n' + notices.replaceAll('--', '- -') + '\n-->\n')
console.log('Built offline CLI and playground in dist/')
