import { isAbsolute } from 'node:path'

export type Template = 'basic' | 'verified-lib' | 'cli-app'

export interface ProjectConfig {
  name: string
  template: Template
  entry: 'src/main.rt' | 'src/lib.rt'
  target: string
  testTarget: string
}

const sources: Record<Template, string> = {
  basic: `#[unconfined]
fn main() {
    println!("Hello, Rattle!");
}

#[total]
pub fn identity(n: u8) -> u8
    ensures { result ≡ n }
{
    n
}

#[test]
fn preserves_zero() {
    assert_eq!(identity(0), 0);
}
`,
  'verified-lib': `// The precondition rules out overflow, even at the upper boundary.
#[total]
pub fn next(n: u8) -> u8
    requires { n < 255 }
    ensures { result ≡ n + 1 }
{
    n + 1
}

#[test]
fn increments_zero() {
    assert_eq!(next(0), 1);
}

#[test]
fn reaches_the_maximum() {
    assert_eq!(next(254), 255);
}
`,
  'cli-app': `use std::env;

fn greeting(name: &str) -> String {
    format!("Hello, {}!", name)
}

#[unconfined]
fn main() {
    match env::args().nth(1) {
        Some(name) => println!("{}", greeting(name.as_str())),
        None => println!("{}", greeting("Rattle")),
    }
}

#[test]
fn greets_a_reader() {
    assert_eq!(greeting("Ada").as_str(), "Hello, Ada!");
}
`,
}

/** Files relative to a fresh directory. No filesystem writes or compiler dependency. */
export function projectFiles(
  name: string,
  template: Template,
  rattleRoot?: string,
): Record<string, string> {
  if (!Object.hasOwn(sources, template)) throw new Error('Unknown project template.')
  if (rattleRoot && (!isAbsolute(rattleRoot) || /[\x00-\x1f]/.test(rattleRoot))) {
    throw new Error('Set RATTLE_ROOT to the absolute path of the upstream rattle/ directory.')
  }

  const library = template === 'verified-lib'
  const rule = library ? 'rattle_library' : 'rattle_binary'
  const crate = library ? 'counter' : 'program'
  const config: ProjectConfig = {
    name,
    template,
    entry: library ? 'src/lib.rt' : 'src/main.rt',
    target: `//:${crate}`,
    testTarget: `//:${crate}_test`,
  }

  // External module and test patterns follow rattle/tests/{outside,runner/stack}.
  return {
    'unrattle.json': JSON.stringify(config, null, 2) + '\n',
    'MODULE.bazel': `bazel_dep(name = "rattle")
local_path_override(
    module_name = "rattle",
    path = ${JSON.stringify(rattleRoot || '../rattle/rattle')},
)
`,
    'BUILD.bazel': `load("@rattle//bazel:rules.bzl", "${rule}", "rattle_test")

${rule}(
    name = "${crate}",
    deps = ["@rattle//library/std"],
)

rattle_test(
    name = "${crate}_test",
    size = "small",
    crate = ":${crate}",
)
`,
    '.bazelversion': '9.3.1\n',
    '.bazelrc': 'test --test_output=errors\ntry-import %workspace%/user.bazelrc\n',
    '.gitignore': '/bazel-*\n/user.bazelrc\n/.unrattle/\n',
    [config.entry]: sources[template],
    'proofs/Lib.antt': 'pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic\n',
    'specs/README.md':
      'Add AnTT definitions in `Lib.antt` and refer to them as `specs.name` in contracts.\n',
    'README.md': `# ${name}

Edit \`${config.entry}\` to change the crate or its inline tests.
The default AnTT tactic in \`proofs/Lib.antt\` attempts the proof obligations.
${template === 'cli-app' ? 'This example uses native command-line arguments and needs the upstream toolchain.' : 'Use \`unrattle check --preview\` for a local teaching check. A preview cannot prove the crate.'}

## Native workflow

On x86-64 Linux with AVX2, install Bazelisk as \`bazel\` and
[bootstrap Rattle](https://github.com/anthropics/rattle/blob/main/rattle/README.md#building-from-source).
Set \`RATTLE_ROOT\` to the checkout subdirectory containing \`build/rattle\`
to override the path in \`MODULE.bazel\`. Use only trusted source, builds and caches.

\`\`\`sh
unrattle check
unrattle test${library ? '' : '\nunrattle run' + (template === 'cli-app' ? ' -- Ada' : '')}
\`\`\`

A build checks proofs, including those for the test functions. The test command
also executes the assertions. ${library ? 'This library has no executable entry point.' : ''}
`,
  }
}
