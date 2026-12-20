# Build and test with native Rattle

Use a trusted x86-64 Linux machine with AVX2. On an Apple Silicon Mac, keep the playground local and use a compatible Linux host for the following steps. Rattle is a research preview. Work with trusted sources, build files and private caches in an isolated development environment.

## Prepare the compiler

Install Git, GCC, rustup, Bash 4.4 or later, GNU coreutils 8.31 or later and Bazelisk under the name `bazel`. Have network access and the Unrattle CLI on this machine. Upstream lists about 10 GB of disk for getting started. Budget 32 GiB of RAM and four to six hours on 12 cores for the bootstrap.

Start in a fresh working directory and run these commands in the same shell. Stop at the first error. The full checkout keeps the sibling AnTT and processor model sources available.

```sh
git clone https://github.com/anthropics/rattle rattle-src
git -C rattle-src checkout --detach 3237c1496bb7566637d2bacf51c67d8c984d4e56
export RATTLE_ROOT="$PWD/rattle-src/rattle"
(cd "$RATTLE_ROOT/../antt" && rustup target add x86_64-unknown-linux-musl)
(cd "$RATTLE_ROOT" && ./bootstrap.sh)
test -x "$RATTLE_ROOT/build/rattle"
unrattle doctor
```

The bootstrap may stay quiet for an hour. In a new shell, export the same absolute path to the inner `rattle` directory again.

## Separate setup errors from project errors

Run an upstream test first. The initial build also checks the logic and standard library. If it fails, fix that environment before changing your program.

```sh
(cd "$RATTLE_ROOT" && bazel test //tests/runner/stack:stack_test)
unrattle init first-native
cd first-native
unrattle check
unrattle test
unrattle run
```

Look for `Hello, Rattle!` on standard output. Inspect `BUILD.bazel` to find the binary and its test target. A proof-enabled build checks obligations in test functions. Executing the tests also evaluates assertions that may panic.

Try changing the expected value in `preserves_zero` to 1. Which command detects the failed assertion? Restore 0, rerun both checks and inspect the exit statuses. Keep proofs enabled. Passing a build that skips proofs establishes no Rattle guarantee.

## Official references

- [Compiler prerequisites and bootstrap](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md)
- [External Bazel module configuration](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/outside/MODULE.bazel)
- [Rattle test execution and proof behavior](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/runner/README.md)
- [Trust assumptions and known limitations](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md)
