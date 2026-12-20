import { trace } from '../core/preview.ts'
import { table } from '../core/table.ts'
import { assess } from '../core/lessons.ts'
import type { Lesson } from '../knowledge-base/index.ts'

export type Request =
  | { task: 'run'; source: string; lesson?: Lesson }
  | { task: 'table'; source: string; name: string; csv: string }

self.onmessage = ({ data }: { data: Request }) => {
  if (data.task === 'table') {
    try {
      self.postMessage({ result: table(data.source, data.name, data.csv) })
    } catch (error) {
      self.postMessage({ error: error instanceof Error ? error.message : 'Unable to run these rows.' })
    }
    return
  }
  const result = trace(data.source)
  self.postMessage({
    ...result,
    assessment: data.lesson ? assess(data.lesson, data.source, result) : undefined,
  })
}
