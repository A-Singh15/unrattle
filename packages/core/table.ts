import { evaluateRows, type Scalar } from './preview.ts'

/** A deliberately small CSV dialect. Headers are identifiers, values are decimal integers or booleans. */
export function table(source: string, name: string, csv: string) {
  if (csv.length > 32768) throw Error('Limit the table to 32,768 characters.')
  const lines = csv.trim().split(/\r?\n/)
  if (lines.length < 2 || lines.length > 257) throw Error('Supply a header and 1–256 data rows.')
  const split = (line: string) => line.split(',').map((cell) => cell.trim())
  const header = split(lines[0])
  if (header.length > 16 || header.some((h) => !/^[A-Za-z_]\w*$/.test(h)))
    throw Error('Use parameter names as the first row.')
  const rows = lines.slice(1).map((line, i) => {
    const cells = split(line)
    if (cells.length !== header.length)
      throw Error('Data row ' + (i + 1) + ' needs ' + header.length + ' cells.')
    return cells.map((s, j): Scalar => {
      if (s === 'true' || s === 'false') return s === 'true'
      if (!/^-?\d+$/.test(s) || !Number.isSafeInteger(Number(s)))
        throw Error('Data row ' + (i + 1) + ', ' + header[j] + ' needs an integer or boolean.')
      return Number(s)
    })
  })
  const result = evaluateRows(source, name, header, rows)
  if (!result.ok) {
    const d = result.diagnostics[0]
    throw Error(
      'Data row ' + result.failedRow + ' · source line ' + d.line + ' · ' + d.message + ' ' + d.hint,
    )
  }
  const columns = [...header, header.includes('result') ? name + '_result' : 'result']
  const data = rows.map((row, i) => [...row, result.values[i]])
  return {
    columns,
    data,
    checks: result.checks,
    csv: [columns, ...data].map((row) => row.join(',')).join('\n') + '\n',
  }
}
