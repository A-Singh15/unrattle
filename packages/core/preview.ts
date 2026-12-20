/**
 * Bounded interpreter for the scalar lessons. Sample clauses on actual calls.
 * Native Rattle proves these obligations with AnTT and erases them at runtime.
 * Only the instructions in this parser can run. Neither JS nor host I/O is exposed.
 */
export interface Diagnostic {
  line: number
  column: number
  message: string
  hint: string
}
export interface PreviewResult {
  ok: boolean
  output: string
  diagnostics: Diagnostic[]
  checks: number
}

type Token = { text: string; line: number; column: number }
const origin = { text: '', line: 1, column: 1 }
const native = 'Use the native Rattle toolchain for the full language.'
class Issue extends Error {
  diagnostic: Diagnostic
  constructor(at: Token, message: string, hint: string) {
    super(message)
    this.diagnostic = { line: at.line, column: at.column, message, hint }
  }
}
function fail(at: Token, message: string, hint = native): never {
  throw new Issue(at, message, hint)
}
const namePattern = /^[A-Za-z_][A-Za-z0-9_]*$/
const reserved = new Set(
  'fn pub let mut return if else requires ensures true false as use struct mod trait impl while loop match for in unsafe const static enum'.split(
    ' ',
  ),
)
function lex(source: string): Token[] {
  if (source.length > 32768) fail(origin, 'Preview input exceeds 32,768 characters.')
  const pattern =
    /\s+|\/\/[^\n]*|"(?:\\[^\n]|[^"\\\n])*"|[a-zA-Z_]\w*|\d+|->|<=|>=|==|!=|&&|\|\||[{}()#\[\]!,;:=+*/%<>≡≤≥×⊎-]/y
  const result: Token[] = []
  let line = 1,
    start = 0
  while (pattern.lastIndex < source.length) {
    const offset = pattern.lastIndex
    const text = pattern.exec(source)?.[0]
    const pos = { line, column: offset - start + 1 }
    if (!text) {
      if (source[offset] === '"')
        fail({ ...pos, text: '' }, 'Unclosed string.', 'End the string with a double quote (").')
      fail({ ...pos, text: '' }, 'Unsupported character ‘' + source[offset] + '’ in preview.')
    }
    if (!/^\s|^\/\//.test(text)) result.push({ ...pos, text })
    if (result.length > 8000) fail(origin, 'Preview token limit reached.')
    for (let i = 0; i < text.length; i++)
      if (text[i] === '\n') {
        line++
        start = offset + i + 1
      }
  }
  result.push({ text: '', line, column: source.length - start + 1 })
  return result
}

const bounds = new Map<string, [number, number]>([
  ['u8', [0, 255]],
  ['u16', [0, 65535]],
  ['u32', [0, 4294967295]],
  ['usize', [0, 4294967295]],
  ['i32', [-2147483648, 2147483647]],
])
type Expr = {
  kind: 'number' | 'bool' | 'name' | 'call' | 'binary' | 'if' | 'unary'
  at: Token
  args: Expr[]
  type?: string
}
type Statement = { at: Token; args: Expr[]; name?: Token; type?: string; format?: string }
type Definition = {
  name: Token
  attrs: Set<string>
  params: { name: Token; type: string }[]
  result: string
  clauses: Statement[]
  body: Statement[]
  tail?: Expr
}
const precedence = new Map<string, number>([
  ['||', 1],
  ['⊎', 1],
  ['&&', 2],
  ['×', 2],
  ...['==', '!=', '≡', '<', '>', '<=', '>=', '≤', '≥'].map((op) => [op, 3] as const),
  ['+', 4],
  ['-', 4],
  ['*', 5],
  ['/', 5],
  ['%', 5],
])

function parse(source: string): Map<string, Definition> {
  const tokens = lex(source)
  const defs = new Map<string, Definition>()
  let cursor = 0
  const peek = () => tokens[cursor]!
  function take(expected?: string): Token {
    const at = peek()
    if (!at.text || (expected && at.text !== expected)) {
      const found = at.text ? '‘' + at.text + '’' : 'end of input'
      let hint = 'Check the preceding expression and its closing delimiters.'
      if (expected === ';') hint = 'End this statement with a semicolon.'
      if (expected === ')' && at.text === ';')
        hint = 'Close the call with a right parenthesis before the semicolon.'
      fail(
        at,
        'Expected ' + (expected ? '‘' + expected + '’' : 'an expression') + ', found ' + found + '.',
        hint,
      )
    }
    cursor++
    return at
  }
  function eat(text: string) {
    if (peek().text !== text) return false
    cursor++
    return true
  }
  function name(): Token {
    const token = take()
    if (!namePattern.test(token.text) || reserved.has(token.text))
      fail(token, 'Expected a name.', 'Use a non-keyword identifier such as count.')
    return token
  }
  function type(): string {
    const t = take()
    if (t.text !== 'bool' && !bounds.has(t.text))
      fail(
        t,
        'Unsupported type ‘' + t.text + '’.',
        'The preview accepts u8, u16, u32, usize, i32 and bool.',
      )
    return t.text
  }
  function list<T>(item: () => T): T[] {
    const items: T[] = []
    while (!eat(')')) {
      items.push(item())
      if (!eat(',')) {
        take(')')
        break
      }
    }
    return items
  }
  function braced(depth = 0) {
    take('{')
    const expr = expression(1, depth)
    take('}')
    return expr
  }
  function expression(min = 1, depth = 0): Expr {
    const at = take()
    if (depth > 80) fail(at, 'Preview expression is too deeply nested.')
    let left: Expr
    if (at.text === '(') {
      left = expression(1, depth + 1)
      take(')')
    } else if (at.text === 'if') {
      const condition = expression(1, depth + 1),
        yes = braced(depth + 1)
      take('else')
      left = { kind: 'if', at, args: [condition, yes, braced(depth + 1)] }
    } else if (at.text === '!' || at.text === '-')
      left = { kind: 'unary', at, args: [expression(6, depth + 1)] }
    else if (/^\d+$/.test(at.text)) left = { kind: 'number', at, args: [] }
    else if (['true', 'false'].includes(at.text)) left = { kind: 'bool', at, args: [] }
    else if (namePattern.test(at.text) && !reserved.has(at.text))
      left = eat('(')
        ? { kind: 'call', at, args: list(() => expression(1, depth + 1)) }
        : { kind: 'name', at, args: [] }
    else
      fail(
        at,
        'Expected a scalar expression, found ‘' + at.text + '’.',
        'Use a number, bool, name or function call.',
      )
    while ((precedence.get(peek().text) ?? 0) >= min) {
      const op = take()
      left = { kind: 'binary', at: op, args: [left, expression(precedence.get(op.text)! + 1, depth + 1)] }
    }
    return left
  }
  function statement(): Statement {
    const at = take()
    let stmt: Statement
    if (at.text === 'let') {
      const id = name(),
        annotation = eat(':') ? type() : undefined
      take('=')
      stmt = { at, name: id, type: annotation, args: [expression()] }
    } else {
      take('!')
      if (at.text === 'prove') stmt = { at, args: [braced()] }
      else {
        take('(')
        if (at.text === 'println' || at.text === 'print') {
          let format = ''
          if (peek().text !== ')') {
            const literal = take()
            if (!literal.text.startsWith('"'))
              fail(literal, 'Expected a format string.', 'Use println!("{}", value);')
            try {
              format = JSON.parse(literal.text)
            } catch {
              fail(literal, 'Unsupported string escape in preview.')
            }
          }
          const args: Expr[] = []
          if (eat(',')) args.push(...list(() => expression()))
          else take(')')
          stmt = { at, format, args }
        } else if (at.text === 'assert_eq' || at.text === 'assert') {
          stmt = { at, args: list(() => expression()) }
          if (stmt.args.length !== (at.text === 'assert' ? 1 : 2))
            fail(
              at,
              'Incorrect number of assertion arguments.',
              'Use assert!(condition) or assert_eq!(left, right).',
            )
        } else fail(at, 'Unsupported macro ‘' + at.text + '!’.')
      }
    }
    take(';')
    return stmt
  }
  while (peek().text) {
    const attrs = new Set<string>()
    while (eat('#')) {
      take('[')
      const attr = take()
      if (!['unconfined', 'total', 'never_panics', 'test'].includes(attr.text))
        fail(attr, 'Unsupported preview attribute.')
      attrs.add(attr.text)
      take(']')
    }
    eat('pub')
    if (peek().text !== 'fn')
      fail(
        peek(),
        'Preview expects a function declaration.',
        'Start with fn main() { } or use native Rattle for other items.',
      )
    take('fn')
    const id = name()
    if (defs.has(id.text))
      fail(id, 'Duplicate function ' + id.text + '.', 'Give each function a distinct name.')
    take('(')
    const params = list(() => {
      const id = name()
      take(':')
      return { name: id, type: type() }
    })
    const result = eat('->') ? type() : 'unit'
    const clauses: Statement[] = []
    while (['requires', 'ensures'].includes(peek().text)) clauses.push({ at: take(), args: [braced()] })
    const fn: Definition = { name: id, attrs, params, result, clauses, body: [] }
    take('{')
    while (!eat('}')) {
      if (!peek().text)
        fail(
          peek(),
          'Missing ‘}’ at the end of ' + id.text + '.',
          'Close this function body with a right brace.',
        )
      if (peek().text === 'let' || tokens[cursor + 1]?.text === '!') fn.body.push(statement())
      else {
        const expr = expression()
        if (eat(';')) fn.body.push({ at: { ...expr.at, text: 'discard' }, args: [expr] })
        else {
          fn.tail = expr
          take('}')
          break
        }
      }
    }
    defs.set(id.text, fn)
  }
  if (!defs.size) fail(origin, 'No functions found.', 'Add fn main() { } or load a lesson.')
  return defs
}

/** Check both branches and uncalled functions, even when no sample reaches them. */
function validate(defs: Map<string, Definition>) {
  for (const fn of defs.values()) {
    const env = new Map<string, string>()
    const io = fn.attrs.has('unconfined')
    if ((fn.attrs.has('test') || fn.name.text === 'main') && (fn.params.length || fn.result !== 'unit'))
      fail(
        fn.name,
        'A preview entry point takes no arguments and returns unit.',
        'Use fn ' + fn.name.text + '() { ... }.',
      )
    if (io && (fn.attrs.has('total') || fn.clauses.some((c) => c.at.text === 'ensures')))
      fail(
        fn.name,
        'An unconfined function cannot be total or have an ensures clause.',
        'Separate printing from the function carrying the contract.',
      )
    for (const p of fn.params) {
      if (env.has(p.name.text)) fail(p.name, 'Duplicate parameter.', 'Choose a different parameter name.')
      env.set(p.name.text, p.type)
    }
    function infer(e: Expr, ghost = false): string {
      const [a, b, c] = e.args,
        op = e.at.text
      switch (e.kind) {
        case 'number':
          return (e.type = ghost ? 'natural' : 'integer')
        case 'bool':
          return (e.type = 'bool')
        case 'name': {
          const t = env.get(op)
          if (!t)
            fail(
              e.at,
              'Unknown name ‘' + op + '’.',
              'Bind the name with let before using it. Check its spelling.',
            )
          if (ghost && t === 'i32')
            fail(
              e.at,
              'Preview contracts support unsigned numbers. Signed arithmetic needs AnTT’s integer operators.',
            )
          return (e.type = ghost && bounds.has(t) ? 'natural' : t)
        }
        case 'call': {
          if (ghost)
            fail(
              e.at,
              'Contracts cannot call Rattle functions.',
              'Express the relation using parameters, constants and arithmetic.',
            )
          const target = defs.get(op)
          if (!target)
            fail(
              e.at,
              'Unknown function ‘' + op + '’.',
              'Declare this function or check the call’s spelling.',
            )
          if (target.attrs.has('unconfined') && !io)
            fail(
              e.at,
              'Unconfined call in a confined function.',
              'Move the call into #[unconfined] fn main().',
            )
          if (e.args.length !== target.params.length)
            fail(
              e.at,
              op + ' expects ' + target.params.length + ' argument(s).',
              'Match the function signature.',
            )
          e.args.forEach((arg, i) => {
            infer(arg)
            narrow(arg, target.params[i].type)
          })
          return (e.type = target.result)
        }
        case 'if':
          if (ghost) fail(e.at, 'Rattle if expressions are unsupported in this preview of AnTT.')
          infer(a)
          narrow(a, 'bool')
          infer(b)
          infer(c)
          return (e.type = match(b, c))
        case 'unary':
          infer(a, ghost)
          if (op === '!') {
            narrow(a, 'bool')
            return (e.type = 'bool')
          }
          narrow(a, 'i32')
          return (e.type = 'i32')
        case 'binary': {
          if (ghost && ['==', '!=', '<=', '>=', '&&', '||'].includes(op))
            fail(
              e.at,
              'Expected an AnTT operator in this clause.',
              'Use ≡ for equality, ≤ or ≥ for bounds, × for and, ⊎ for or.',
            )
          if (!ghost && ['≡', '≤', '≥', '×', '⊎'].includes(op))
            fail(
              e.at,
              'AnTT operator in a Rattle expression.',
              'Use == for runtime equality. Keep ≡ inside clauses or prove!.',
            )
          infer(a, ghost)
          infer(b, ghost)
          const p = precedence.get(op)!
          if (p < 3) {
            narrow(a, 'bool')
            narrow(b, 'bool')
            return (e.type = 'bool')
          }
          const common = match(a, b)
          if (common === 'unit' || (common === 'bool' && !['==', '!=', '≡'].includes(op)))
            fail(e.at, 'Operator ‘' + op + '’ expects numbers.', 'Use two values of the same integer type.')
          if (p === 3) {
            narrow(a)
            narrow(b)
            return (e.type = 'bool')
          }
          return (e.type = common)
        }
      }
    }
    const resultParam = env.get('result')
    for (const clause of fn.clauses) {
      if (clause.at.text === 'ensures') env.set('result', fn.result)
      infer(clause.args[0], true)
      narrow(clause.args[0], 'bool')
      if (resultParam) env.set('result', resultParam)
      else env.delete('result')
    }
    for (const stmt of fn.body) {
      const op = stmt.at.text
      const [a, b] = stmt.args
      for (const arg of stmt.args) infer(arg, op === 'prove')
      if (stmt.name) env.set(stmt.name.text, narrow(a, stmt.type))
      else if (op === 'assert' || op === 'prove') narrow(a, 'bool')
      else if (op === 'assert_eq') {
        match(a, b)
        narrow(a)
        narrow(b)
      } else {
        for (const arg of stmt.args) narrow(arg)
        if (stmt.format !== undefined) {
          if (!io)
            fail(
              stmt.at,
              'Printing needs #[unconfined].',
              'Add #[unconfined] immediately above fn ' + fn.name.text + '().',
            )
          if (stmt.args.some((arg) => arg.type === 'unit'))
            fail(stmt.at, 'Cannot print a unit value.', 'Pass a number or a boolean.')
          format(
            stmt,
            (name) => env.has(name) && env.get(name) !== 'unit',
            () => '',
          )
        }
      }
    }
    if (fn.tail) {
      infer(fn.tail)
      narrow(fn.tail, fn.result)
    } else if (fn.result !== 'unit')
      fail(
        fn.name,
        'Missing ' + fn.result + ' return value.',
        'Leave the final expression without a semicolon.',
      )
  }
}

// Unsuffixed literals take their type from the surrounding expression.
function narrow(e: Expr, expected?: string): string {
  if (e.type === 'integer') {
    const type = expected ?? 'i32'
    if (!bounds.has(type))
      fail(
        e.at,
        'Expected ' + type + ', found an integer.',
        'Check this expression against the declared type.',
      )
    e.type = type
    if (e.kind === 'number') checked(e, Number(e.at.text))
    else for (const arg of e.args) if (arg.type === 'integer') narrow(arg, type)
  }
  if (expected && e.type !== expected)
    fail(
      e.at,
      'Expected ' + expected + ', found ' + e.type + '.',
      'Check argument, annotation and return types.',
    )
  return e.type!
}
function match(a: Expr, b: Expr): string {
  if (a.type === 'integer' && b.type === 'integer') return 'integer'
  return a.type === 'integer' ? narrow(a, b.type) : narrow(b, a.type)
}
function checked(e: Expr, value: number): number {
  if (!Number.isSafeInteger(value)) fail(e.at, 'Number exceeds preview precision.')
  const range = bounds.get(e.type!)
  if (range && (value < range[0] || value > range[1]))
    fail(
      e.at,
      value + ' is outside the ' + e.type + ' range.',
      'Use a value from ' + range[0] + ' to ' + range[1] + ' or choose a wider type.',
    )
  return value
}
function format(
  stmt: Statement,
  known: (name: string) => boolean,
  render: (index: number, name?: string) => string,
) {
  let index = 0
  const text = stmt.format!.replace(
    /\{\{|\}\}|\{(\w*)\}|[{}]/g,
    (placeholder, name: string | undefined) => {
      if (placeholder === '{{' || placeholder === '}}') return placeholder[0]
      if (name === undefined)
        fail(stmt.at, 'Invalid format string.', 'Use {} or {name}. Escape literal braces with {{ and }}.')
      if (name) {
        if (!known(name))
          fail(stmt.at, 'Unknown format name ‘' + name + '’.', 'Bind it with let or pass a value for {}.')
        return render(-1, name)
      }
      return render(index++)
    },
  )
  if (index !== stmt.args.length)
    fail(
      stmt.at,
      'Format placeholder count differs from argument count.',
      'Use one {} per positional argument.',
    )
  return text
}

type Value = number | boolean | undefined
export function preview(source: string, mode: 'check' | 'run' = 'run'): PreviewResult {
  let checks = 0,
    steps = 0,
    output = ''
  const deadline = Date.now() + 1000
  function step(at: Token) {
    if (++steps > 20000 || Date.now() > deadline)
      fail(
        at,
        'Preview execution limit reached.',
        'Reduce the number of calls or use the native toolchain.',
      )
  }
  function sample(at: Token, ok: boolean, hint: string) {
    if (!ok) fail(at, at.text + ' failed for this sample.', hint)
    checks++
  }
  try {
    const defs = parse(source)
    validate(defs)
    function call(fn: Definition, inputs: Value[], depth: number, site: Token): Value {
      step(site)
      if (depth > 40) fail(site, 'Preview call depth exceeded.', 'Check for recursion without a base case.')
      const env = new Map(fn.params.map((p, i) => [p.name.text, inputs[i]]))
      function evaluate(e: Expr): Value {
        step(e.at)
        const op = e.at.text
        switch (e.kind) {
          case 'name':
            return env.get(op)
          case 'number':
            return checked(e, Number(op))
          case 'bool':
            return op === 'true'
          case 'if':
            return evaluate(e.args[evaluate(e.args[0]) ? 1 : 2])
          case 'call':
            return call(defs.get(op)!, e.args.map(evaluate), depth + 1, e.at)
          case 'unary':
            return op === '!' ? !evaluate(e.args[0]) : checked(e, -Number(evaluate(e.args[0])))
          case 'binary': {
            const left = evaluate(e.args[0])
            if (op === '&&' || op === '×') return left && evaluate(e.args[1])
            if (op === '||' || op === '⊎') return left || evaluate(e.args[1])
            const right = evaluate(e.args[1])
            const a = Number(left),
              b = Number(right)
            if ((op === '/' || op === '%') && b === 0)
              fail(e.at, 'Division by zero.', 'Use a nonzero divisor and state that condition in requires.')
            if ((op === '/' || op === '%') && a === -2147483648 && b === -1)
              fail(
                e.at,
                'The quotient is too large for i32.',
                'Exclude the minimum i32 value before dividing by -1.',
              )
            switch (op) {
              case '≡':
              case '==':
                return left === right
              case '!=':
                return left !== right
              case '<':
                return a < b
              case '>':
                return a > b
              case '<=':
              case '≤':
                return a <= b
              case '>=':
              case '≥':
                return a >= b
              case '+':
                return checked(e, a + b)
              case '-':
                return checked(e, e.type === 'natural' ? Math.max(0, a - b) : a - b)
              case '*':
                return checked(e, a * b)
              case '/':
                return checked(e, Math.trunc(a / b))
              case '%':
                return checked(e, a % b)
              default:
                fail(e.at, 'Unsupported operator.')
            }
          }
        }
      }
      const args = fn.name.text + '(' + inputs.join(', ') + ')'
      for (const clause of fn.clauses)
        if (clause.at.text === 'requires') {
          if (!evaluate(clause.args[0]))
            fail(
              site,
              'requires failed for ' + args + '.',
              'Choose arguments that satisfy the precondition on line ' + clause.at.line + '.',
            )
          checks++
        }
      for (const stmt of fn.body) {
        const values = stmt.args.map(evaluate)
        if (stmt.name) env.set(stmt.name.text, values[0])
        else if (stmt.format !== undefined) {
          step(stmt.at)
          const text = format(
            stmt,
            (name) => env.has(name),
            (i, name) => String(name ? env.get(name) : values[i]),
          )
          output += text + (stmt.at.text === 'println' ? '\n' : '')
          if (output.length > 16384) fail(stmt.at, 'Preview output exceeds 16,384 characters.')
        } else if (stmt.at.text === 'assert_eq')
          sample(
            stmt.at,
            values[0] === values[1],
            'Compared ' + values[0] + ' with ' + values[1] + '. Check both operands.',
          )
        else if (stmt.at.text !== 'discard')
          sample(stmt.at, values[0] === true, 'Check the condition for ' + args + '.')
      }
      const result = fn.tail ? evaluate(fn.tail) : undefined
      // Contract names refer to arguments, even if a local shadows a parameter.
      fn.params.forEach((p, i) => env.set(p.name.text, inputs[i]))
      env.set('result', result)
      for (const clause of fn.clauses)
        if (clause.at.text === 'ensures') {
          sample(
            clause.at,
            evaluate(clause.args[0]) === true,
            args + ' returned ' + result + '. Compare the final expression with the postcondition.',
          )
        }
      return result
    }
    const main = defs.get('main')
    const tests = Array.from(defs.values()).filter((fn) => fn.attrs.has('test') && fn !== main)
    if (main) call(main, [], 0, main.name)
    if (mode === 'check' || !main) for (const test of tests) call(test, [], 0, test.name)
    if (mode === 'run' && !main && !tests.length)
      fail(origin, 'No preview entry point.', 'Add fn main() or a #[test] function to exercise your code.')
    return { ok: true, output: mode === 'check' ? '' : output, checks, diagnostics: [] }
  } catch (error) {
    const issue =
      error instanceof Issue
        ? error
        : new Issue(
            origin,
            'Preview limit reached.',
            'Simplify the expression or use the native toolchain.',
          )
    return { ok: false, output: '', checks, diagnostics: [issue.diagnostic] }
  }
}
