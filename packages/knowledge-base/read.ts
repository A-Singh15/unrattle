import { readFileSync } from 'node:fs'

/** Source-mode loader. The build embeds the same files for both installable bundles. */
export function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}
