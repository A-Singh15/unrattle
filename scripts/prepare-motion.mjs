// Same files as the React Bits GradientASCII-JS-CSS and NeonLogo-JS-CSS
// registry items, fetched only when building the app from source.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const root = '.cache/react-bits/'
const pinned = '14b5503e0fe85fa507300b71ca108facbaeb1932'
const paths = {
  'GradientASCII.jsx': '267251064907680b06ccc697ef48a1cc99ac0f8eb23765d722cd938a0bf6538b',
  'GradientASCII.css': '5f30a34fd613c0392a9cc0902fc333960bea4fcfce00f6a6f87e3e27692d2b80',
  'NeonLogo.jsx': '2d9da3b1f33666848d0e9ea12253ba86394e792aaa3646178552b4b02524a7c6',
  'NeonLogo.css': 'b3089d823b5ffb894c297f3e5397cfcf3c607b0ddb544f99011e32046b4d6c9f',
}
mkdirSync(root, { recursive: true })
for (const [name, digest] of Object.entries(paths)) {
  const folder = name.startsWith('Neon') ? 'Animations/NeonLogo' : 'Backgrounds/GradientASCII'
  const url =
    'https://raw.githubusercontent.com/DavidHDev/react-bits/' +
    pinned +
    '/src/content/' +
    folder +
    '/' +
    name
  const check = (b) => createHash('sha256').update(b).digest('hex') === digest
  if (existsSync(root + name) && check(readFileSync(root + name))) continue
  const data = execFileSync('curl', ['-fsSL', '--proto', '=https', '--max-time', '45', url])
  if (!check(data)) throw Error('React Bits source mismatch: ' + name)
  writeFileSync(root + name, data)
}
