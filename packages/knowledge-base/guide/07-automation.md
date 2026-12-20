# Script a repeatable check

Build a small shell script that answers two questions. Does the sample print the right number? Can native Rattle check the contracts and run the library tests?

## Create the projects once

Start in a new directory. Review the available examples and create two sibling projects.

```sh
unrattle examples
unrattle example 04 demo
unrattle init counter --template verified-lib
```

Read `demo/src/main.rt` and `counter/src/lib.rt`. The binary calls `double(127)`. The library exercises `next` at zero and just below the byte limit. Leave your edits in these projects between runs.

## Turn failures into exit codes

Save this as `check.sh` next to both directories. Run it from their parent directory.

```sh
#!/bin/sh
set -eu

(cd demo && unrattle check --preview)
actual=$(cd demo && unrattle run --preview)
if [ "$actual" != "254" ]; then
    printf 'Expected 254, got %s\n' "$actual" >&2
    exit 1
fi
(cd counter && unrattle check --preview)
printf 'Sample checks passed.\n'

if [ "$#" -eq 0 ]; then
    exit 0
fi
if [ "$#" -ne 1 ] || [ "$1" != "--native" ]; then
    printf 'Usage: sh check.sh [--native]\n' >&2
    exit 2
fi
(cd demo && unrattle check)
(cd counter && unrattle check && unrattle test)
printf 'Native builds and library tests passed.\n'
```

Run `sh check.sh` for practice. The parentheses keep each directory change local. Command substitution captures standard output and removes trailing newlines. Diagnostics on standard error remain visible.

With chapter 06 complete, run `sh check.sh --native` on your trusted Linux host. Keep the two invocations distinct in automation so a sample run can never be mistaken for proof verification. Never send unreviewed pull requests to a trusted native runner.

## Test the test

Change the call to `double(126)`. The contract still permits the input, but the output comparison should report 252 and exit with status 1. Check the status immediately with `echo $?`. Restore 127 and rerun. Why would a proof of `double` alone miss this regression?

## Trace a failing run

From the demo directory, replay the sample with these commands.

```sh
unrattle trace
unrattle trace --check --json > trace.json
```

Read a trace from top to bottom. Each call gets its own set of names. A branch shows which side the sample used. A binding records a local value. A check records an assertion or a sampled contract. The return line sends a value back to the caller. Parentheses in `()` stand for the unit value.

Use `--check` to include test functions. JSON includes the output or diagnostics, an array of frames, eligible helper signatures and a truncation flag. The teaching runner records up to 200 steps and displays up to 12 local values per step. It preserves a final failure even when earlier steps have filled the trace.

Try exercise 6 with `unrattle learn 6`. Find out why the original subtraction fails. Type `t` to follow the call, then fix it. In the browser, select Trace to move backward or forward through the same events.

## Export the repaired program

In the editor, select the filename or the download icon. Save a single .rt file or use Download ZIP to create a project. Exercises 4–9 add a boundary test and an input table to the program export. An export preserves a broken draft too. Unzip it and run `unrattle check --preview` before relying on its output. The file menu also lets you open one local source file in a separate scratchpad.

## Official references

- [How Bazel invokes the Rattle compiler](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md)
- [Declaring a crate and its test target](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/runner/stack/BUILD.bazel)
- [A native library with boundary tests and contracts](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/runner/halves/src/lib.rt)
