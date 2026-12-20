import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preview } from '../packages/core/preview.ts'

function main(body: string) {
  return '#[unconfined]\nfn main() {\n    ' + body + '\n}'
}

function failure(source: string, pattern: RegExp) {
  const result = preview(source)
  assert.equal(result.ok, false)
  assert.equal(result.output, '')
  const [diagnostic] = result.diagnostics
  assert.match(diagnostic.message, pattern)
  assert.ok(diagnostic.hint && diagnostic.line > 0 && diagnostic.column > 0)
  return diagnostic
}

test('the interpreter formats values and preserves comment markers in strings', () => {
  const result = preview(
    main('let n: u8 = 2; // comment\n    print!("{{{n}}}"); println!(" // {}", n * 4 + 1);'),
  )
  assert.equal(result.output, '{2} // 9\n')
  assert.equal(result.ok, true)
  failure(main('println!("{}");'), /placeholder/)
  failure(main('println!("{missing}");'), /Unknown format name/)
  failure('fn main() { println!("x"); }', /unconfined/)
})

test('syntax diagnostics include the line and column of the first failure', () => {
  const diagnostic = failure(main('println!("oops";'), /Expected.*\)/)
  assert.equal(diagnostic.line, 3)
  assert.equal(diagnostic.column, 20)
  failure(main('let x: u8 = 3'), /Expected.*;/)
  failure(main('println!("oops);'), /Unclosed string/)
})

test('type checking catches bad literals, intermediate overflow and unused invalid functions', () => {
  const diagnostic = failure(main('let n: u8 = 256;'), /u8/)
  assert.match(diagnostic.hint, /255/)
  failure(main('let n: u8 = (255 + 1) - 1;'), /u8/)
  failure(main('let n = 3 % 0;'), /zero/)
  failure(main('let n: u16 = true;'), /bool/)
  failure(main('let n = if true { 1 } else { false };'), /bool/)
  failure(main('') + '\nfn unused(n: u8) -> u16 { n }', /Expected u16/)
  failure(main('let b: bool = 1 ≡ 1;'), /AnTT/)
  failure(main('prove! { 1 == 1 };'), /AnTT/)
})

test('requires, ensures and prove! sample concrete calls in separate scopes', () => {
  const next = [
    '#[total] pub fn next(n: u8) -> u8',
    '    requires { n < 255 }',
    '    ensures { result ≡ n + 1 }',
    '{',
    '    prove! { n + 1 < 256 };',
    '    let n: u8 = n + 1;',
    '    n',
    '}',
    '',
  ].join('\n')
  const good = next + main('println!("{}", next(254));')
  assert.deepEqual(preview(good), { ok: true, checks: 3, output: '255\n', diagnostics: [] })
  assert.equal(failure(good.replace('next(254)', 'next(255)'), /requires/).line, 11)
  failure(good.replace('result ≡ n + 1', 'result ≡ n'), /ensures/)
  failure(good.replace('< 256', '< 255'), /prove/)
  failure(good.replace('n < 255', 'next(n) < 255'), /cannot call/)
})

test('run executes main, check also exercises tests without printing, and libraries can supply tests', () => {
  const lib =
    'fn largest(x: u8, y: u8) -> u8 { if x > y { x } else { y } }\n' +
    '#[test] fn compare() { assert_eq!(largest(9, 4), 9); assert!(largest(1, 2) == 2); }'
  assert.equal(preview(lib).checks, 2)
  const app = main('println!("ok");') + '\n' + lib
  assert.equal(preview(app).output, 'ok\n')
  assert.deepEqual(preview(app, 'check'), { ok: true, output: '', checks: 2, diagnostics: [] })
  const broken = app.replace('== 2', '== 1')
  assert.equal(preview(broken).ok, true)
  assert.equal(preview(broken, 'check').ok, false)
  assert.equal(preview('fn f() {}', 'check').ok, true)
  failure('fn f() {}', /entry point/)
})

test('unsupported language features and hostile input fail closed', () => {
  failure('use std::env;\nfn main() {}', /Preview/)
  failure(main('unknown!();'), /Unsupported macro/)
  failure(main('globalThis.process.exit();'), /Unsupported/)
  failure(main('function_not_declared();'), /Unknown function/)
  failure(main('let x: u8 = void();') + '\nfn void() {}', /unit/)
  failure(main('main();'), /depth/)
  failure(main('println!("' + 'x'.repeat(16384) + '");'), /output/)
  failure(' '.repeat(32769), /input/)
  failure(main('let n = ' + '('.repeat(1000) + '1' + ')'.repeat(1000) + ';'), /deeply nested/)
  failure(
    'fn tree(n: u8) { if n > 0 { tree(n - 1) } else { leaf() }; if n > 0 { tree(n - 1) } else { leaf() }; } fn leaf() {} fn main() { tree(20); }',
    /execution limit/,
  )
})
