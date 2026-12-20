// Fetch pinned React Bits GradientASCII component using Node's built-in fetch
// (works cleanly on macOS, Linux, and Vercel without requiring curl).
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'

const root = '.cache/react-bits/'
const pinned = '14b5503e0fe85fa507300b71ca108facbaeb1932'
const paths = {
  'GradientASCII.jsx': '267251064907680b06ccc697ef48a1cc99ac0f8eb23765d722cd938a0bf6538b',
  'GradientASCII.css': '5f30a34fd613c0392a9cc0902fc333960bea4fcfce00f6a6f87e3e27692d2b80',
}

mkdirSync(root, { recursive: true })
for (const [name, digest] of Object.entries(paths)) {
  const url =
    'https://raw.githubusercontent.com/DavidHDev/react-bits/' +
    pinned +
    '/src/content/Backgrounds/GradientASCII/' +
    name
  const check = (b) => createHash('sha256').update(b).digest('hex') === digest
  if (existsSync(root + name) && check(readFileSync(root + name))) continue
  const res = await fetch(url, { signal: AbortSignal.timeout(45_000) })
  if (!res.ok) throw Error(`Failed to fetch ${name}: HTTP ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  if (!check(data)) throw Error('React Bits source mismatch: ' + name)
  writeFileSync(root + name, data)
}
