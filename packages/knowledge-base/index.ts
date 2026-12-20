import manifest from './manifest.json' with { type: 'json' }
import lessonData from './lessons.json' with { type: 'json' }
import { read } from './read.ts'

export interface Entry {
  id: string
  title: string
  content: string
  path: string
  concepts: string[]
  keywords: string[]
  difficulty: string
  source: string
  preview: boolean
}

export interface Lesson {
  id: string
  title: string
  summary: string
  body: string
  hint: string
  starter: string
  solution: string
  expected: string
  challenge?: { name: string; header: string[]; cases: number[][] }
}

export const lessons: Lesson[] = lessonData
export const entries: Entry[] = manifest.map((item) => ({ ...item, content: read(item.path) }))

const ignore = new Set(
  'i me the what why how it my a with is an in on for to and do of can rattle this please you code'.split(
    ' ',
  ),
)
function terms(text: string) {
  return [...new Set(text.toLowerCase().match(/[a-z0-9]+|≡/g) ?? [])].filter((t) => !ignore.has(t))
}
const index = entries.map((entry) => ({
  entry,
  title: new Set(terms(entry.title)),
  labels: new Set(terms([...entry.concepts, ...entry.keywords].join(' '))),
  full: new Set(terms(entry.content)),
}))

/** Deterministic weighted keyword retrieval. An unrelated query returns no matches. */
export function search(query: string, limit = 4): Entry[] {
  const words = terms(query.slice(0, 4096))
  if (!words.length) return []
  return index
    .map(({ entry, title, labels, full }) => ({
      entry,
      score: words.reduce(
        (n, w) => n + (title.has(w) ? 8 : 0) + (labels.has(w) ? 5 : 0) + (full.has(w) ? 1 : 0),
        0,
      ),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, Math.min(limit, 20)))
    .map((x) => x.entry)
}

export const chapters = entries
  .filter((e) => e.path.startsWith('guide/'))
  .sort((a, b) => a.id.localeCompare(b.id))
export const examples = entries.filter((e) => e.path.endsWith('.rt')).sort((a, b) => a.id.localeCompare(b.id))

import catalog from './upstream.json' with { type: 'json' }
export { catalog }
export function references(query: string) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0, 8)
  const matches = catalog.documents.map((e) => {
    const title = e.title.toLowerCase()
    const path = e.path.toLowerCase()
    const headings = e.headings.join(' ').toLowerCase()
    const score = words.map((word) =>
      title.includes(word) ? 8 : path.includes(word) ? 4 : headings.includes(word) ? 2 : 0,
    )
    return {
      e,
      score: score.includes(0)
        ? -1
        : score.reduce<number>((sum, n) => sum + n, 0) + (e.category === 'rattle' ? 1 : 0),
    }
  })
  return matches
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.e)
}
