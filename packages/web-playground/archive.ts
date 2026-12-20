import { projectFiles } from '../core/templates.ts'
import { practiceTests } from '../core/lessons.ts'
import type { Lesson } from '../knowledge-base/index.ts'

/** ZIP32, stored entries only. All filenames come from the project scaffold.
 * A portable, fixed DOS timestamp keeps exported projects reproducible. */
function zip(files: Record<string, string>) {
  const utf8 = new TextEncoder()
  const entries = Object.entries(files).map(([name, value]) => ({
    key: utf8.encode(name),
    bytes: utf8.encode(value),
  }))
  const size = entries.reduce((n, e) => n + 30 + 46 + 2 * e.key.length + e.bytes.length, 22)
  const data = new Uint8Array(size)
  const view = new DataView(data.buffer)
  let pos = 0
  function u16(n: number) {
    view.setUint16(pos, n, true)
    pos += 2
  }
  function u32(n: number) {
    view.setUint32(pos, n, true)
    pos += 4
  }
  function write(raw: Uint8Array) {
    data.set(raw, pos)
    pos += raw.length
  }
  const directory = entries.map(({ key, bytes }) => {
    const offset = pos
    let crc = 0xffffffff
    for (const byte of bytes) {
      crc ^= byte
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    function header() {
      u16(20)
      u16(0x0800)
      u16(0)
      u16(0)
      u16(0x21)
      u32(~crc)
      u32(bytes.length)
      u32(bytes.length)
      u16(key.length)
      u16(0)
    }
    u32(0x04034b50)
    header()
    write(key)
    write(bytes)
    return () => {
      u32(0x02014b50)
      u16(20)
      header()
      u16(0)
      u16(0)
      u16(0)
      u32(0)
      u32(offset)
      write(key)
    }
  })
  const start = pos
  directory.forEach((writeRecord) => writeRecord())
  const length = pos - start
  u32(0x06054b50)
  u16(0)
  u16(0)
  u16(entries.length)
  u16(entries.length)
  u32(length)
  u32(start)
  u16(0)
  return data
}

export function projectArchive(name: string, source: string, library: boolean, lesson?: Lesson) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name))
    throw Error('Use 1–64 letters, digits, hyphens or underscores. Start with a letter or digit.')
  if (!source.trim() || source.length > 32768) throw Error('Use 1–32,768 characters of Rattle source.')
  const files = projectFiles(name, library ? 'verified-lib' : 'basic')
  const entry = library ? 'src/lib.rt' : 'src/main.rt'
  files[entry] = source
  files['README.md'] +=
    '\n## From the Unrattle playground\n\nThis archive contains your editor draft. Run `unrattle check --preview` to try the supported subset with tests. Run `unrattle trace --check` to follow each sample. Review the project before using a native build.\n'
  if (lesson?.challenge && !library && !/\bfn\s+exercise_boundaries\b/.test(source)) {
    files[entry] = source.trimEnd() + '\n' + practiceTests(lesson)
    const { header, cases, name: fn } = lesson.challenge
    files['inputs.csv'] =
      [header, ...cases.map((c) => c.slice(0, -1))].map((r) => r.join(',')).join('\n') + '\n'
    files['README.md'] +=
      '\nThis exercise includes its boundary tests and a CSV input file. Try `unrattle table ' +
      fn +
      ' inputs.csv`.\n'
  }
  return zip(Object.fromEntries(Object.entries(files).map(([path, content]) => [name + '/' + path, content])))
}
