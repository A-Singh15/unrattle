import { catalog } from '../knowledge-base/index.ts'

export type ScalarType = 'u8' | 'u16' | 'u32'
export type ComposePresetId =
  | 'clamp'
  | 'batches'
  | 'divide'
  | 'add'
  | 'subtract'
  | 'min'
  | 'max'
  | 'within'

export interface IntentMatch {
  id: string
  score: number
  title: string
  summary: string
  constructs: string[]
  whenToUse: string
  why: string
  proofNote: string
  claudeTip: string
  code: string
  previewable: boolean
  cliCommand: string
  composePreset?: ComposePresetId
  referencePath: string
  referenceUrl: string
}

export interface IntentReport {
  query: string
  interpretedGoals: string[]
  matches: IntentMatch[]
}

export interface ComposePreset {
  id: ComposePresetId
  label: string
  plainGoal: string
  defaultName: string
  needsLimit: boolean
  limitLabel?: string
  defaultLimit?: number
  defaultType: ScalarType
}

export interface ComposeInput {
  preset: ComposePresetId
  name?: string
  type?: ScalarType
  limit?: number
  sample?: number
}

export interface ComposedProgram {
  preset: ComposePresetId
  fnName: string
  type: ScalarType
  description: string
  code: string
  csvSample: string
  cliCommands: string[]
}

const commit = catalog.commit
const gh = (path: string) => `https://github.com/anthropics/rattle/blob/${commit}/${path}`

const TYPE_BOUNDS: Record<ScalarType, { min: number; max: number }> = {
  u8: { min: 0, max: 255 },
  u16: { min: 0, max: 65535 },
  u32: { min: 0, max: 4294967295 },
}

export const COMPOSE_PRESETS: ComposePreset[] = [
  {
    id: 'clamp',
    label: 'Cap / clamp a value',
    plainGoal: 'Keep a number at or below a safe maximum limit (e.g. 100% or a threshold).',
    defaultName: 'clamp_limit',
    needsLimit: true,
    limitLabel: 'Maximum allowed value',
    defaultLimit: 100,
    defaultType: 'u16',
  },
  {
    id: 'batches',
    label: 'Pack jobs into batches',
    plainGoal: 'Round a count up into fixed-size groups without wasting an extra batch.',
    defaultName: 'count_batches',
    needsLimit: true,
    limitLabel: 'Items per batch',
    defaultLimit: 8,
    defaultType: 'u16',
  },
  {
    id: 'divide',
    label: 'Divide safely',
    plainGoal: 'Split a total across nodes or groups while ruling out division by zero.',
    defaultName: 'share_evenly',
    needsLimit: false,
    defaultType: 'u16',
  },
  {
    id: 'add',
    label: 'Add without overflow',
    plainGoal: 'Sum two numbers with a caller contract proving the total fits the type.',
    defaultName: 'safe_sum',
    needsLimit: false,
    defaultType: 'u16',
  },
  {
    id: 'subtract',
    label: 'Keep a safety reserve',
    plainGoal: 'Subtract a reserve when enough capacity exists; otherwise return 0.',
    defaultName: 'spendable',
    needsLimit: false,
    defaultType: 'u16',
  },
  {
    id: 'min',
    label: 'Pick the smaller limit',
    plainGoal: 'Respect two independent caps (like queued jobs vs available workers).',
    defaultName: 'dispatch',
    needsLimit: false,
    defaultType: 'u16',
  },
  {
    id: 'max',
    label: 'Pick the larger value',
    plainGoal: 'Return the greater of two readings while guaranteeing it covers both.',
    defaultName: 'larger',
    needsLimit: false,
    defaultType: 'u16',
  },
  {
    id: 'within',
    label: 'Check a budget / threshold',
    plainGoal: 'Return true or false depending on whether a value stays within a limit.',
    defaultName: 'within_budget',
    needsLimit: true,
    limitLabel: 'Budget limit',
    defaultLimit: 6000,
    defaultType: 'u16',
  },
]

const RESERVED = new Set([
  'fn',
  'pub',
  'let',
  'mut',
  'return',
  'if',
  'else',
  'requires',
  'ensures',
  'true',
  'false',
  'as',
  'use',
  'struct',
  'mod',
  'trait',
  'impl',
  'while',
  'loop',
  'match',
  'for',
  'in',
  'unsafe',
  'const',
  'static',
  'enum',
  'main',
  'result',
])

function safeIdent(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!cleaned || !/^[a-z_]/.test(cleaned) || RESERVED.has(cleaned)) return fallback
  return cleaned.slice(0, 32)
}

/** Synthesize a complete, preview-runnable, contract-bearing Rattle program without writing syntax. */
export function composeRattle(input: ComposeInput): ComposedProgram {
  const presetMeta = COMPOSE_PRESETS.find((p) => p.id === input.preset)
  if (!presetMeta) {
    throw new Error('Unknown preset. Choose: ' + COMPOSE_PRESETS.map((p) => p.id).join(', '))
  }
  if (input.type && !TYPE_BOUNDS[input.type]) {
    throw new Error('Choose an unsigned preview type (u8, u16 or u32). Signed contracts use AnTT integer operators natively.')
  }
  const type: ScalarType = input.type ?? presetMeta.defaultType
  const bounds = TYPE_BOUNDS[type]
  const fnName = safeIdent(input.name, presetMeta.defaultName)
  const rawLimit = input.limit ?? presetMeta.defaultLimit ?? 100
  if (!Number.isInteger(rawLimit)) throw new Error('Limit must be a whole number.')

  const clampLimit = (v: number) => Math.max(bounds.min, Math.min(bounds.max, v))

  if (input.preset === 'clamp') {
    if (rawLimit < bounds.min || rawLimit > bounds.max)
      throw new Error(`Limit must fit in ${type} (${bounds.min}..${bounds.max}).`)
    const sample =
      input.sample !== undefined && Number.isInteger(input.sample)
        ? clampLimit(input.sample)
        : clampLimit(rawLimit + 25)
    const below = clampLimit(Math.max(bounds.min, rawLimit - 1))
    const above = clampLimit(rawLimit + 1)
    const code = [
      `// Generated by Unrattle Compose · Cap any ${type} value at ${rawLimit}.`,
      `#[total]`,
      `pub fn ${fnName}(value: ${type}) -> ${type}`,
      `    ensures { result ≤ ${rawLimit} }`,
      `    ensures { result ≤ value }`,
      `    ensures { (result ≡ value) ⊎ (result ≡ ${rawLimit}) }`,
      `{`,
      `    if value > ${rawLimit} { ${rawLimit} } else { value }`,
      `}`,
      ``,
      `#[unconfined]`,
      `fn main() {`,
      `    let input: ${type} = ${sample};`,
      `    println!("{} capped at ${rawLimit} is {}", input, ${fnName}(input));`,
      `}`,
      ``,
      `#[test]`,
      `fn ${fnName}_boundaries() {`,
      `    assert_eq!(${fnName}(${bounds.min}), ${Math.min(bounds.min, rawLimit)});`,
      `    assert_eq!(${fnName}(${below}), ${Math.min(below, rawLimit)});`,
      `    assert_eq!(${fnName}(${rawLimit}), ${rawLimit});`,
      `    assert_eq!(${fnName}(${above}), ${rawLimit});`,
      `}`,
      ``,
    ].join('\n')
    return {
      preset: 'clamp',
      fnName,
      type,
      description: `Caps any ${type} reading at ${rawLimit} with exact upper-bound and choice postconditions.`,
      code,
      csvSample: `value\n${bounds.min}\n${below}\n${rawLimit}\n${above}\n`,
      cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
    }
  }

  if (input.preset === 'batches') {
    const batch = rawLimit
    if (batch < 2 || batch > Math.floor(bounds.max / 2))
      throw new Error(`Batch size for ${type} must be between 2 and ${Math.floor(bounds.max / 2)}.`)
    const maxJobs = bounds.max - (batch - 1)
    const sample =
      input.sample !== undefined && Number.isInteger(input.sample)
        ? Math.max(0, Math.min(maxJobs, input.sample))
        : Math.min(maxJobs, batch * 2 + Math.max(1, Math.floor(batch / 2)))
    const expectedSample = Math.floor((sample + batch - 1) / batch)
    const code = [
      `// Generated by Unrattle Compose · Round jobs up into batches of ${batch}.`,
      `#[total]`,
      `pub fn ${fnName}(jobs: ${type}) -> ${type}`,
      `    requires { jobs ≤ ${maxJobs} }`,
      `    ensures { (jobs ≤ result * ${batch}) × (result * ${batch} < jobs + ${batch}) }`,
      `{`,
      `    (jobs + ${batch - 1}) / ${batch}`,
      `}`,
      ``,
      `#[unconfined]`,
      `fn main() {`,
      `    let jobs: ${type} = ${sample};`,
      `    println!("{} jobs need {} batches (size ${batch})", jobs, ${fnName}(jobs));`,
      `}`,
      ``,
      `#[test]`,
      `fn ${fnName}_boundaries() {`,
      `    assert_eq!(${fnName}(0), 0);`,
      `    assert_eq!(${fnName}(1), 1);`,
      `    assert_eq!(${fnName}(${batch}), 1);`,
      `    assert_eq!(${fnName}(${batch + 1}), 2);`,
      `    assert_eq!(${fnName}(${sample}), ${expectedSample});`,
      `}`,
      ``,
    ].join('\n')
    return {
      preset: 'batches',
      fnName,
      type,
      description: `Computes ceiling(jobs / ${batch}) with overflow-safe precondition jobs ≤ ${maxJobs}.`,
      code,
      csvSample: `jobs\n0\n1\n${batch}\n${batch + 1}\n${sample}\n`,
      cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
    }
  }

  if (input.preset === 'divide') {
    const sample =
      input.sample !== undefined && Number.isInteger(input.sample)
        ? Math.max(0, Math.min(bounds.max, input.sample))
        : Math.min(bounds.max, 25)
    const code = [
      `// Generated by Unrattle Compose · Divide without risking division by zero.`,
      `#[total]`,
      `pub fn ${fnName}(total: ${type}, groups: ${type}) -> ${type}`,
      `    requires { groups > 0 }`,
      `    ensures { result * groups ≤ total }`,
      `    ensures { total - result * groups < groups }`,
      `{`,
      `    total / groups`,
      `}`,
      ``,
      `#[unconfined]`,
      `fn main() {`,
      `    let total: ${type} = ${sample};`,
      `    let groups: ${type} = 4;`,
      `    println!("{} split across {} = {} each", total, groups, ${fnName}(total, groups));`,
      `}`,
      ``,
      `#[test]`,
      `fn ${fnName}_boundaries() {`,
      `    assert_eq!(${fnName}(0, 4), 0);`,
      `    assert_eq!(${fnName}(4, 4), 1);`,
      `    assert_eq!(${fnName}(${sample}, 4), ${Math.floor(sample / 4)});`,
      `    assert_eq!(${fnName}(${bounds.max}, 1), ${bounds.max});`,
      `}`,
      ``,
    ].join('\n')
    return {
      preset: 'divide',
      fnName,
      type,
      description: `Divides ${type} values safely by making groups > 0 a caller proof obligation.`,
      code,
      csvSample: `total,groups\n0,4\n4,4\n${sample},4\n${bounds.max},1\n`,
      cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
    }
  }

  if (input.preset === 'add') {
    const sample =
      input.sample !== undefined && Number.isInteger(input.sample)
        ? Math.max(0, Math.min(bounds.max - 10, input.sample))
        : Math.min(100, Math.floor(bounds.max / 2) - 10)
    const code = [
      `// Generated by Unrattle Compose · Add two ${type} numbers without overflow.`,
      `#[total]`,
      `pub fn ${fnName}(a: ${type}, b: ${type}) -> ${type}`,
      `    requires { a + b ≤ ${bounds.max} }`,
      `    ensures { result ≡ a + b }`,
      `{`,
      `    a + b`,
      `}`,
      ``,
      `#[unconfined]`,
      `fn main() {`,
      `    let answer: ${type} = ${fnName}(${sample}, 10);`,
      `    println!("{} + 10 = {}", ${sample}, answer);`,
      `}`,
      ``,
      `#[test]`,
      `fn ${fnName}_boundaries() {`,
      `    assert_eq!(${fnName}(0, 0), 0);`,
      `    assert_eq!(${fnName}(${sample}, 10), ${sample + 10});`,
      `    assert_eq!(${fnName}(${bounds.max - 1}, 1), ${bounds.max});`,
      `}`,
      ``,
    ].join('\n')
    return {
      preset: 'add',
      fnName,
      type,
      description: `Adds two ${type} values after the caller establishes a + b ≤ ${bounds.max}.`,
      code,
      csvSample: `a,b\n0,0\n${sample},10\n${bounds.max - 1},1\n`,
      cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
    }
  }

  if (input.preset === 'subtract') {
    const sample =
      input.sample !== undefined && Number.isInteger(input.sample)
        ? Math.max(0, Math.min(bounds.max, input.sample))
        : Math.min(bounds.max, 200)
    const res = Math.min(sample, Math.floor(sample / 3))
    const code = [
      `// Generated by Unrattle Compose · Subtract a reserve without underflow.`,
      `#[total]`,
      `pub fn ${fnName}(available: ${type}, reserve: ${type}) -> ${type}`,
      `    ensures { result ≤ available }`,
      `    ensures { (available ≤ reserve) ⊎ (result + reserve ≡ available) }`,
      `{`,
      `    if available > reserve { available - reserve } else { 0 }`,
      `}`,
      ``,
      `#[unconfined]`,
      `fn main() {`,
      `    println!("Spendable: {}", ${fnName}(${sample}, ${res}));`,
      `}`,
      ``,
      `#[test]`,
      `fn ${fnName}_boundaries() {`,
      `    assert_eq!(${fnName}(${sample}, ${res}), ${sample - res});`,
      `    assert_eq!(${fnName}(${res}, ${res}), 0);`,
      `    assert_eq!(${fnName}(0, ${Math.max(1, res)}), 0);`,
      `    assert_eq!(${fnName}(${bounds.max}, 1), ${bounds.max - 1});`,
      `}`,
      ``,
    ].join('\n')
    return {
      preset: 'subtract',
      fnName,
      type,
      description: `Computes available - reserve when sufficient, or 0 otherwise—never underflows.`,
      code,
      csvSample: `available,reserve\n${sample},${res}\n${res},${res}\n0,${Math.max(1, res)}\n`,
      cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
    }
  }

  if (input.preset === 'min' || input.preset === 'max') {
    const isMin = input.preset === 'min'
    const a =
      input.sample !== undefined && Number.isInteger(input.sample)
        ? clampLimit(input.sample)
        : Math.min(bounds.max, 19)
    const b = Math.min(bounds.max, 8)
    const cmp = isMin ? '<' : '>'
    const boundOp = isMin ? '≤' : '≥'
    const expected = isMin ? Math.min(a, b) : Math.max(a, b)
    const code = [
      `// Generated by Unrattle Compose · Return the ${isMin ? 'smaller' : 'larger'} of two ${type} values.`,
      `#[total]`,
      `pub fn ${fnName}(a: ${type}, b: ${type}) -> ${type}`,
      `    ensures { result ${boundOp} a }`,
      `    ensures { result ${boundOp} b }`,
      `    ensures { (result ≡ a) ⊎ (result ≡ b) }`,
      `{`,
      `    if a ${cmp} b { a } else { b }`,
      `}`,
      ``,
      `#[unconfined]`,
      `fn main() {`,
      `    println!("${isMin ? 'Smaller' : 'Larger'} of (${a}, ${b}) is {}", ${fnName}(${a}, ${b}));`,
      `}`,
      ``,
      `#[test]`,
      `fn ${fnName}_boundaries() {`,
      `    assert_eq!(${fnName}(${a}, ${b}), ${expected});`,
      `    assert_eq!(${fnName}(${b}, ${a}), ${expected});`,
      `    assert_eq!(${fnName}(${b}, ${b}), ${b});`,
      `    assert_eq!(${fnName}(${bounds.min}, ${bounds.max}), ${isMin ? bounds.min : bounds.max});`,
      `}`,
      ``,
    ].join('\n')
    return {
      preset: input.preset,
      fnName,
      type,
      description: `Returns the ${isMin ? 'minimum' : 'maximum'} of two ${type} inputs with complete ordering postconditions.`,
      code,
      csvSample: `a,b\n${a},${b}\n${b},${a}\n${b},${b}\n${bounds.min},${bounds.max}\n`,
      cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
    }
  }

  // 'within'
  if (rawLimit < bounds.min || rawLimit > bounds.max)
    throw new Error(`Limit must fit in ${type} (${bounds.min}..${bounds.max}).`)
  const over = clampLimit(rawLimit + 1)
  const sample =
    input.sample !== undefined && Number.isInteger(input.sample)
      ? clampLimit(input.sample)
      : clampLimit(Math.max(bounds.min, rawLimit - 10))
  const code = [
    `// Generated by Unrattle Compose · Check whether a ${type} value fits within ${rawLimit}.`,
    `#[total]`,
    `pub fn ${fnName}(reading: ${type}) -> bool`,
    `    ensures { result ≡ (reading ≤ ${rawLimit}) }`,
    `{`,
    `    reading <= ${rawLimit}`,
    `}`,
    ``,
    `#[unconfined]`,
    `fn main() {`,
    `    let reading: ${type} = ${sample};`,
    `    println!("{} within ${rawLimit}? {}", reading, ${fnName}(reading));`,
    `}`,
    ``,
    `#[test]`,
    `fn ${fnName}_boundaries() {`,
    `    assert_eq!(${fnName}(${bounds.min}), ${bounds.min <= rawLimit});`,
    `    assert_eq!(${fnName}(${rawLimit}), true);`,
    ...(over > rawLimit ? [`    assert_eq!(${fnName}(${over}), false);`] : []),
    `}`,
    ``,
  ].join('\n')
  return {
    preset: 'within',
    fnName,
    type,
    description: `Returns true iff a ${type} reading does not exceed ${rawLimit}.`,
    code,
    csvSample: `reading\n${bounds.min}\n${sample}\n${rawLimit}\n${over}\n`,
    cliCommands: ['unrattle run --preview', 'unrattle trace --check'],
  }
}

interface IntentEntry {
  id: string
  title: string
  summary: string
  phrases: string[]
  keywords: string[]
  constructs: string[]
  whenToUse: string
  why: string
  proofNote: string
  claudeTip: string
  code: string
  previewable: boolean
  cliCommand: string
  composePreset?: ComposePresetId
  referencePath: string
}

const INTENT_CATALOG: IntentEntry[] = [
  {
    id: 'clamp',
    title: 'Cap or clamp a number to a safe maximum',
    summary: 'Guarantee a value never exceeds a limit like 100% or a buffer quota.',
    phrases: ['never go above', 'never exceed', 'cap a', 'clamp a', 'at most', 'upper limit', 'keep below', 'saturat'],
    keywords: ['clamp', 'cap', 'limit', 'ceiling', 'max', 'percent', 'percentage', 'bound', 'saturate', 'restrict', 'threshold', '100'],
    constructs: ['#[total]', 'if / else', 'ensures { result ≤ N }', 'ensures { (result ≡ x) ⊎ (result ≡ N) }'],
    whenToUse: 'Use when out-of-range inputs should be safely capped instead of rejected.',
    why: 'Callers can trust the returned value is always bounded—no follow-up runtime check needed.',
    proofNote: 'Combine upper-bound clauses with a disjunction showing the result is either unchanged or equal to the cap.',
    claudeTip: 'Specify the exact boundary inputs (limit - 1, limit, limit + 1, type max) so Claude does not miss an off-by-one bug.',
    code: composeRattle({ preset: 'clamp', name: 'clamp_percent', type: 'u16', limit: 100, sample: 135 }).code,
    previewable: true,
    cliCommand: 'unrattle compose clamp --name clamp_percent --type u16 --max 100 --demo',
    composePreset: 'clamp',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'safe-divide',
    title: 'Divide or split work without risking divide-by-zero',
    summary: 'Force callers to establish a nonzero divisor at compile time.',
    phrases: ['divide by', 'division by zero', 'split work', 'share evenly', 'without crashing', 'average', 'per node', 'per worker'],
    keywords: ['divide', 'division', 'divisor', 'zero', 'split', 'share', 'average', 'quotient', 'ratio', 'nodes', 'workers', 'modulo', 'remainder'],
    constructs: ['requires { divisor > 0 }', 'ensures { result * divisor ≤ total }', 'ensures { total - result * divisor < divisor }'],
    whenToUse: 'Use for any integer division, shard calculation, or average across a dynamic count.',
    why: 'Plain Rattle refuses to compile division unless the divisor is proven nonzero (nonzero_div obligation).',
    proofNote: 'Write total - result * divisor < divisor instead of (result + 1) * divisor to avoid intermediate overflow at the type max.',
    claudeTip: 'In Claude Code, lock requires { divisor > 0 } first so the agent fixes callers instead of silently returning 0.',
    code: composeRattle({ preset: 'divide', name: 'share_load', type: 'u16', sample: 25 }).code,
    previewable: true,
    cliCommand: 'unrattle compose divide --name share_load --type u16 --demo',
    composePreset: 'divide',
    referencePath: 'skills/rattle/references/errors.md',
  },
  {
    id: 'batch-ceil',
    title: 'Round up into fixed-size batches',
    summary: 'Compute ceiling division (e.g. jobs into 8-job batches) with zero wasted slots.',
    phrases: ['round up', 'pack jobs', 'group into', 'batch size', 'how many batches', 'chunks of', 'pages of', 'ceiling division'],
    keywords: ['batch', 'batches', 'queue', 'pack', 'group', 'round', 'ceiling', 'ceil', 'chunk', 'page', 'pages', 'pagination', 'worker'],
    constructs: ['requires { jobs ≤ MAX - (B - 1) }', '(jobs + (B - 1)) / B', 'ensures { (jobs ≤ result * B) × (result * B < jobs + B) }'],
    whenToUse: 'Use for pagination, job queues, memory page rounding, or shard sizing.',
    why: 'Ordinary integer division drops the remainder; adding B - 1 rounds up only when a partial group exists.',
    proofNote: 'Remember the precondition leaves room for adding B - 1 without overflowing the integer type.',
    claudeTip: 'Ask for tests on 0, 1, B, B + 1, and MAX - (B - 1) to catch both rounding and overflow edge cases.',
    code: composeRattle({ preset: 'batches', name: 'batches', type: 'u16', limit: 8, sample: 19 }).code,
    previewable: true,
    cliCommand: 'unrattle compose batches --name batches --type u16 --limit 8 --demo',
    composePreset: 'batches',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'safe-add',
    title: 'Add or increment numbers without overflow',
    summary: 'Establish headroom with requires and prove! before returning the sum.',
    phrases: ['without overflow', 'add two', 'sum two', 'increment safely', 'prevent overflow', 'fit in u8', 'fit in a byte'],
    keywords: ['add', 'addition', 'sum', 'plus', 'increment', 'overflow', 'u8', 'u16', 'u32', 'byte', 'double', 'multiply', 'product', 'prove'],
    constructs: ['requires { a + b ≤ MAX }', 'ensures { result ≡ a + b }', 'prove! { ... };'],
    whenToUse: 'Use whenever arithmetic in plain Rattle could exceed the integer type width.',
    why: 'Unlike C or unchecked Rust release builds, plain Rattle requires proving every arithmetic operation fits its type.',
    proofNote: 'Use prove! { ... }; as a checkpoint for intermediate bounds, or widen the return type if all inputs must be valid.',
    claudeTip: 'Export default_tactic in proofs/Lib.antt so omega closes linear bounds automatically with zero manual proof scripts.',
    code: composeRattle({ preset: 'add', name: 'safe_sum', type: 'u16', sample: 100 }).code,
    previewable: true,
    cliCommand: 'unrattle compose add --name safe_sum --type u16 --demo',
    composePreset: 'add',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'safe-subtract',
    title: 'Subtract a reserve or balance without underflow',
    summary: 'Prevent unsigned integers from dipping below zero.',
    phrases: ['below zero', 'without underflow', 'safety reserve', 'subtract safely', 'remaining balance', 'deduct from', 'left over'],
    keywords: ['subtract', 'subtraction', 'minus', 'underflow', 'negative', 'reserve', 'balance', 'deduct', 'remaining', 'left', 'spend', 'withdraw'],
    constructs: ['if available > reserve { available - reserve } else { 0 }', 'ensures { (available ≤ reserve) ⊎ (result + reserve ≡ available) }'],
    whenToUse: 'Use for quotas, token buckets, budgets, free slots, or bank balances.',
    why: 'Unsigned integers cannot represent negative values; guarding the subtraction eliminates underflow obligations.',
    proofNote: 'State the recovery identity (result + reserve ≡ available) rather than repeating the if-branch in ensures.',
    claudeTip: 'Always include an exact-tie test case (available == reserve) in your prompt specification.',
    code: composeRattle({ preset: 'subtract', name: 'spendable', type: 'u16', sample: 500 }).code,
    previewable: true,
    cliCommand: 'unrattle compose subtract --name spendable --type u16 --demo',
    composePreset: 'subtract',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'min-max',
    title: 'Pick the smaller or larger of two limits',
    summary: 'Enforce both ordering bounds and guarantee the result equals one of the inputs.',
    phrases: ['smaller of', 'larger of', 'minimum of', 'maximum of', 'two limits', 'whichever is', 'dispatch jobs', 'at most both'],
    keywords: ['min', 'max', 'minimum', 'maximum', 'smaller', 'larger', 'greater', 'dispatch', 'compare', 'tie', 'choose', 'either'],
    constructs: ['if a < b { a } else { b }', 'ensures { (result ≡ a) ⊎ (result ≡ b) }'],
    whenToUse: 'Use when scheduling work under two constraints (e.g. queued items and available workers).',
    why: 'Listing both bounds plus the equality disjunction uniquely pins the return value for every input pair.',
    proofNote: 'Three short ensures clauses verify cleanly with default_tactic / grind and are easy for callers to reuse.',
    claudeTip: 'Ask for symmetric tests: (a < b), (a > b), (a == b), (0, max), (max, 0).',
    code: composeRattle({ preset: 'min', name: 'dispatch', type: 'u16', sample: 19 }).code,
    previewable: true,
    cliCommand: 'unrattle compose min --name dispatch --type u16 --demo',
    composePreset: 'min',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'range-check',
    title: 'Check if a reading fits within a budget or threshold',
    summary: 'Return a verified boolean tied directly to the mathematical inequality.',
    phrases: ['within budget', 'within limit', 'check if', 'inside range', 'above threshold', 'is valid', 'fits in'],
    keywords: ['budget', 'threshold', 'within', 'validate', 'check', 'bool', 'boolean', 'predicate', 'flag', 'limit', 'allow', 'policy'],
    constructs: ['-> bool', 'ensures { result ≡ (reading ≤ LIMIT) }'],
    whenToUse: 'Use for policy gates, SLA checks, power budgets, and input validation helpers.',
    why: 'Callers that branch on the returned bool immediately gain the arithmetic fact inside the true branch.',
    proofNote: 'Keep the predicate pure (#[total]) so callers and CSV batch runners can reuse it freely.',
    claudeTip: 'Pairing a boolean guard with an unchecked caller lets Rattle discharge downstream bounds automatically.',
    code: composeRattle({ preset: 'within', name: 'within_budget', type: 'u16', limit: 6000, sample: 5400 }).code,
    previewable: true,
    cliCommand: 'unrattle compose within --name within_budget --type u16 --max 6000 --demo',
    composePreset: 'within',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'ghost-invariant',
    title: 'Enforce a rule across every instance of a data structure',
    summary: 'Attach a ghost invariant and a mathematical Model to a struct.',
    phrases: ['data structure', 'struct invariant', 'always valid', 'every instance', 'custom type', 'make sure a struct', 'type invariant', 'model of'],
    keywords: ['ghost', 'invariant', 'struct', 'model', 'percentage', 'newtype', 'constructor', 'encapsulate', 'domain', 'valid', 'object'],
    constructs: ['ghost field', 'impl Model for T', '#[derive(Drop)]', 'constructor requires'],
    whenToUse: 'Use when a value (like a Percentage 0–100, non-empty buffer, or sorted list) must stay valid forever.',
    why: 'Every constructor must establish the invariant and every mutating method must preserve it.',
    proofNote: 'Requires native Rattle (not the scalar preview). Use self.now for shared borrows inside accessor postconditions.',
    claudeTip: 'Have Claude define the Model implementation in specs/ before writing methods so contracts stay crisp.',
    code: [
      '// Native Rattle pattern (see Example 05):',
      '#[derive(Drop)]',
      'pub struct Percentage {',
      '    value: u8,',
      '    ghost ok: { value < 101 },',
      '}',
      '// Construct with requires { v < 101 } and read via &self with self.now.',
    ].join('\n'),
    previewable: false,
    cliCommand: 'unrattle example 05 pct',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'borrow-share',
    title: 'Share or edit data without copying it',
    summary: 'Use shared borrows (&T), exclusive borrows (&mut T), and explicit Drop / Copy.',
    phrases: ['without copying', 'share data', 'pass by reference', 'modify in place', 'avoid clone', 'linear value', 'left over'],
    keywords: ['borrow', 'ownership', 'reference', 'mutable', 'linear', 'copy', 'drop', 'move', 'lifetime', 'loan', 'mut', 'now', 'old', 'new'],
    constructs: ['&T (x.now)', '&mut T (x.old / x.new)', '#[derive(Drop)]', 'T: Drop'],
    whenToUse: 'Use when passing large structs/slices efficiently or updating a value in place.',
    why: 'Single ownership plus exclusive &mut prevents data races and use-after-free bugs at compile time.',
    proofNote: 'Plain Rattle types are linear by default—consume them once or implement Drop. Contracts read x.now, x.old, and x.new.',
    claudeTip: 'When a borrow conflict appears, ask the agent to shorten the reader scope before introducing cloning.',
    code: [
      '// Native Rattle borrow contract pattern:',
      '// &T     -> shared read; contract refers to x.now',
      '// &mut T -> exclusive write; x.old = entry, x.new = end of borrow',
      '// Add #[derive(Drop)] when a struct may leave scope unused.',
    ].join('\n'),
    previewable: false,
    cliCommand: 'unrattle docs borrow',
    referencePath: 'rattle/compiler/borrowck/README.md',
  },
  {
    id: 'io-cli',
    title: 'Print output, read input, or build a CLI app',
    summary: 'Isolate I/O inside #[unconfined] main and keep logic pure in #[total] helpers.',
    phrases: ['print to', 'read a file', 'command line', 'cli app', 'user input', 'write output', 'console', 'terminal app'],
    keywords: ['print', 'println', 'io', 'cli', 'stdout', 'stderr', 'file', 'read', 'write', 'unconfined', 'main', 'args', 'flag', 'terminal'],
    constructs: ['#[unconfined] fn main()', '#[total] helper', 'println!("{}", x);'],
    whenToUse: 'Use for every binary application that interacts with the terminal, files, or arguments.',
    why: '#[unconfined] grants I/O effects but cannot carry ensures or #[total]; splitting logic keeps contracts provable.',
    proofNote: 'Test the pure helper with unrattle trace --check and unrattle table before wrapping it in main().',
    claudeTip: 'Explicitly forbid printing inside helpers so Claude produces clean, testable, proof-friendly code.',
    code: [
      '#[total]',
      'pub fn greet_count(n: u8) -> u8',
      '    requires { n < 255 }',
      '    ensures { result ≡ n + 1 }',
      '{',
      '    n + 1',
      '}',
      '',
      '#[unconfined]',
      'fn main() {',
      '    println!("Next visitor: {}", greet_count(41));',
      '}',
      '',
    ].join('\n'),
    previewable: true,
    cliCommand: 'unrattle init mycli --template cli-app',
    referencePath: 'rattle/docs/GUIDE.md',
  },
  {
    id: 'stream-io',
    title: 'Process a stream or service that may never end',
    summary: 'Constrain observable I/O history with always io instead of demanding termination.',
    phrases: ['never end', 'infinite loop', 'stream copy', 'long running', 'server loop', 'partial write', 'keep running'],
    keywords: ['stream', 'pipe', 'buffer', 'forever', 'service', 'daemon', 'always', 'cat', 'socket', 'network', 'blocking', 'partial'],
    constructs: ['always io clause', '#[never_panics]', 'buffer suffix invariant'],
    whenToUse: 'Use for stream copiers, proxies, event loops, or servers handling unbounded input.',
    why: 'Termination (#[total]) is impossible for blocking streams; history invariants still prove no dropped or corrupted bytes.',
    proofNote: 'See upstream rattle/tests/programs/cat/src/main.rt and specs/Lib.antt for the full partial-write specification.',
    claudeTip: 'Ask for #[never_panics] + always io instead of #[total] whenever blocking I/O is involved.',
    code: [
      '// Native Rattle pattern (upstream cat example):',
      '// Use `always io` to constrain observable read/write prefixes',
      '// even if the input stream stays open forever.',
      '// Keep at most one buffer in flight and track the unwritten suffix.',
    ].join('\n'),
    previewable: false,
    cliCommand: 'unrattle guide 8',
    referencePath: 'rattle/tests/programs/cat/src/main.rt',
  },
  {
    id: 'concurrency',
    title: 'Run threads safely without data races or deadlocks',
    summary: 'Use leveled locks and atomics under fair scheduling assumptions.',
    phrases: ['two threads', 'multiple threads', 'multi thread', 'run in parallel', 'avoid deadlock', 'shared state', 'race condition'],
    keywords: ['thread', 'threads', 'parallel', 'concurrent', 'concurrency', 'lock', 'mutex', 'atomic', 'deadlock', 'race', 'fair', 'sync'],
    constructs: ['leveled locks', 'atomic counters', 'fair scheduling model', 'const_eval = True'],
    whenToUse: 'Use when multiple threads share mutable counters, queues, or resources.',
    why: 'Lock levels prevent circular wait (deadlocks), and Rattle’s MIR semantics explicitly reason about thread interleavings.',
    proofNote: 'If a crate initializes static atomics (e.g. AtomicUsize::new(0)), set const_eval = True in BUILD.bazel.',
    claudeTip: 'Tell Claude the lock acquisition order upfront; never let it invent ad-hoc nested locks.',
    code: [
      '// Native Rattle pattern (upstream counter example):',
      '// Assign strict levels to locks to rule out deadlocks.',
      '// Combine leveled locks with atomic updates; see BUILD.bazel const_eval = True.',
    ].join('\n'),
    previewable: false,
    cliCommand: 'unrattle docs counter',
    referencePath: 'rattle/tests/programs/counter/src/main.rt',
  },
  {
    id: 'rust-dialect',
    title: 'Migrate existing Rust code gradually',
    summary: 'Use .rs files or #![dialect(Rust)] to retain Rust semantics while adding contracts.',
    phrases: ['existing rust', 'already have rust', 'migrate rust', 'port from rust', 'panic on overflow', 'use rust syntax', 'difference from rust'],
    keywords: ['rust', 'dialect', 'migrate', 'port', 'rs', 'compatibility', 'convert', 'gradual', 'panic', 'unwind', 'cast', 'truncate'],
    constructs: ['#![dialect(Rust)]', '.rs files', 'move to .rt for contracts'],
    whenToUse: 'Use when adopting Rattle incrementally inside an existing Rust-style codebase.',
    why: 'In the Rust dialect, overflow/indexing can panic and drops are implicit—letting you verify one module at a time.',
    proofNote: 'Audit narrowing casts, indexing, and panic-as-abort behavior (no unwinding) before switching a module to plain .rt.',
    claudeTip: 'Migrate one pure leaf function at a time from .rs into a #[total] function in .rt with contracts.',
    code: [
      '// Gradual migration strategy:',
      '// 1. Keep legacy logic in .rs or add #![dialect(Rust)] at top of .rt.',
      '// 2. Extract pure leaf functions into plain .rt with requires/ensures.',
      '// 3. Audit casts, indexing, and linear Drop behavior.',
    ].join('\n'),
    previewable: false,
    cliCommand: 'unrattle docs dialect',
    referencePath: 'rattle/tests/dialect/README.md',
  },
  {
    id: 'tactics-claude',
    title: 'Solve stubborn proofs and work faster with Claude Code',
    summary: 'Pick the right AnTT tactic term (omega, grind, rw, simp, cc) and use strict agent loops.',
    phrases: ['claude code', 'proof fail', 'stubborn proof', 'how to prove', 'ai agent', 'better prompt', 'save tokens', 'use llm', 'which tactic', 'loop invariant'],
    keywords: ['claude', 'agent', 'ai', 'llm', 'inference', 'token', 'prompt', 'tactic', 'tactics', 'omega', 'grind', 'simp', 'rw', 'cc', 'antt', 'hole', 'mcp', 'skill', 'loop'],
    constructs: ['default_tactic', 'omega', 'grind', 'rw / simp / cc', 'prove!', 'unrattle mcp'],
    whenToUse: 'Use when a contract is right but the prover needs help, or when pairing with Claude Code or other coding agents.',
    why: 'AnTT tactics are terms, not imperative scripts. Automated solvers close most arithmetic once contracts and loop invariants are clear.',
    proofNote: 'Export auto as default_tactic in proofs/Lib.antt, put loop invariants in proofs/Invariants.antt, and never weaken ensures.',
    claudeTip: 'Connect `unrattle mcp` and add a no-cheating rule to CLAUDE.md/AGENTS.md forbidding --unproved and weakened contracts.',
    code: [
      '// In proofs/Lib.antt:',
      '// pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic',
      '//',
      '// In src/main.rt, add a checkpoint when arithmetic needs a nudge:',
      '#[total]',
      'pub fn double(n: u8) -> u8',
      '    requires { n < 128 }',
      '    ensures { result ≡ n + n }',
      '{',
      '    prove! { n + n < 256 };',
      '    n + n',
      '}',
      '',
      '#[unconfined]',
      'fn main() {',
      '    println!("{}", double(64));',
      '}',
      '',
    ].join('\n'),
    previewable: true,
    cliCommand: 'unrattle guide 10',
    referencePath: 'antt/docs/primer-tactics.md',
  },
  {
    id: 'csv-batch',
    title: 'Test a function against many CSV rows or automate checks',
    summary: 'Run up to 256 typed input rows locally and export regression tests in CI.',
    phrases: ['csv file', 'many inputs', 'batch test', 'spreadsheet', 'automate check', 'run in ci', 'regression test', 'test table'],
    keywords: ['csv', 'table', 'rows', 'data', 'batch', 'automate', 'automation', 'ci', 'pipeline', 'script', 'excel', 'spreadsheet', 'trace', 'json'],
    constructs: ['unrattle table <fn> <file.csv>', 'unrattle trace --json --check', '#[test]'],
    whenToUse: 'Use when verifying boundary cases, running data tables, or wiring checks into shell scripts.',
    why: 'Diagnostics stay on stderr while clean CSV or JSON goes to stdout, stopping on the first failing row or precondition.',
    proofNote: 'Remember CSV runs sample concrete inputs only; pair with native `unrattle check` on x86-64 Linux for universal proofs.',
    claudeTip: 'Have agents run `unrattle trace --json --check` to inspect exact failing line numbers before editing code.',
    code: composeRattle({ preset: 'batches', name: 'batches', type: 'u16', limit: 8, sample: 19 }).code,
    previewable: true,
    cliCommand: 'unrattle table batches jobs.csv',
    composePreset: 'batches',
    referencePath: 'rattle/tests/runner/README.md',
  },
]

const SYNONYMS: Record<string, string[]> = {
  cap: ['clamp', 'limit'],
  clamp: ['cap', 'limit'],
  limit: ['bound', 'cap'],
  pct: ['percent', 'percentage'],
  percentage: ['percent', 'clamp', 'invariant'],
  crash: ['panic', 'divide'],
  crashes: ['panic', 'divide'],
  zero: ['divide', 'divisor'],
  split: ['divide', 'share'],
  even: ['divide', 'share'],
  evenly: ['divide', 'share'],
  huge: ['overflow', 'add'],
  big: ['overflow', 'add'],
  wrap: ['overflow'],
  neg: ['negative', 'underflow'],
  negative: ['underflow', 'subtract'],
  minus: ['subtract', 'underflow'],
  deduct: ['subtract', 'reserve'],
  round: ['ceiling', 'batch'],
  ceil: ['ceiling', 'batch'],
  ceiling: ['batch'],
  chunk: ['batch'],
  paginate: ['batch', 'pages'],
  pagination: ['batch', 'pages'],
  smaller: ['min', 'dispatch'],
  larger: ['max'],
  biggest: ['max'],
  smallest: ['min'],
  clone: ['copy', 'borrow'],
  sharing: ['borrow', 'share'],
  mutate: ['mutable', 'borrow'],
  edit: ['mutable', 'borrow'],
  print: ['println', 'io', 'unconfined'],
  output: ['println', 'io'],
  terminal: ['cli', 'io'],
  console: ['io', 'println'],
  forever: ['stream', 'always'],
  infinite: ['stream', 'always'],
  parallel: ['thread', 'concurrency'],
  mutex: ['lock', 'concurrency'],
  threads: ['thread', 'concurrency'],
  llm: ['claude', 'agent', 'prompt'],
  ai: ['claude', 'agent', 'prompt'],
  prompt: ['claude', 'agent'],
  prompts: ['claude', 'agent'],
  slow: ['tactic', 'claude', 'inference'],
  tokens: ['inference', 'claude'],
  cost: ['inference', 'claude'],
  spreadsheet: ['csv', 'table'],
  excel: ['csv', 'table'],
  rows: ['csv', 'table'],
  port: ['migrate', 'rust', 'dialect'],
  legacy: ['migrate', 'rust', 'dialect'],
  struct: ['invariant', 'ghost'],
  object: ['invariant', 'ghost', 'struct'],
  type: ['invariant', 'struct'],
  budget: ['within', 'limit', 'reserve'],
  quota: ['limit', 'reserve', 'divide'],
}

const STOP = new Set(
  'i me my we our you your the a an and or to of for in on with by if is are be do does want wanna would should could can use need make build write code rattle please what which how will that this it from into as at'.split(
    ' ',
  ),
)

function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}

/** Deterministic offline NLP intent matcher: maps plain-English goals to Rattle constructs & runnable code. */
export function adviseIntent(question: string, limit = 3): IntentReport {
  const clean = question.slice(0, 2048).trim()
  const lower = clean.toLowerCase()
  const rawTokens = (lower.match(/[a-z0-9]+/g) ?? []).filter((t) => !STOP.has(t))
  const expanded = new Set<string>()
  for (const tok of rawTokens) {
    expanded.add(tok)
    const st = stem(tok)
    expanded.add(st)
    for (const s of SYNONYMS[tok] ?? []) expanded.add(s)
    for (const s of SYNONYMS[st] ?? []) expanded.add(s)
  }

  const scored = INTENT_CATALOG.map((entry) => {
    let score = 0
    for (const phrase of entry.phrases) {
      if (lower.includes(phrase)) score += 12
    }
    const kwSet = new Set(entry.keywords.flatMap((k) => [k, stem(k)]))
    const titleSet = new Set(
      (entry.title.toLowerCase().match(/[a-z0-9]+/g) ?? [])
        .filter((t) => !STOP.has(t))
        .flatMap((t) => [t, stem(t)]),
    )
    for (const tok of expanded) {
      if (kwSet.has(tok)) score += 5
      if (titleSet.has(tok)) score += 3
    }
    if (entry.summary.toLowerCase().split(/\W+/).some((w) => w.length > 3 && expanded.has(w))) score += 2
    return { entry, score }
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(limit, 6)))

  const matches: IntentMatch[] = scored.map(({ entry, score }) => ({
    id: entry.id,
    score,
    title: entry.title,
    summary: entry.summary,
    constructs: entry.constructs,
    whenToUse: entry.whenToUse,
    why: entry.why,
    proofNote: entry.proofNote,
    claudeTip: entry.claudeTip,
    code: entry.code,
    previewable: entry.previewable,
    cliCommand: entry.cliCommand,
    composePreset: entry.composePreset,
    referencePath: entry.referencePath,
    referenceUrl: gh(entry.referencePath),
  }))

  return {
    query: clean,
    interpretedGoals: matches.map((m) => m.title),
    matches,
  }
}

export function formatIntentReport(report: IntentReport): string {
  if (!report.matches.length) {
    return [
      'No direct Rattle pattern matched that phrasing.',
      'Try describing the goal plainly, for example:',
      '  • "I want to cap a percentage at 100"',
      '  • "I want to divide tasks across workers without crashing"',
      '  • "I want to share data without copying it"',
      '  • "I want to use Claude Code better with Rattle proofs"',
    ].join('\n')
  }
  return report.matches
    .map((m, i) =>
      [
        `${i + 1}. ${m.title}`,
        `   ${m.summary}`,
        `   Use: ${m.constructs.join('  ·  ')}`,
        `   Why: ${m.why}`,
        `   Proof tip: ${m.proofNote}`,
        `   Claude Code tip: ${m.claudeTip}`,
        `   Try: ${m.cliCommand}`,
        `   Reference: ${m.referenceUrl}`,
      ].join('\n'),
    )
    .join('\n\n')
}
