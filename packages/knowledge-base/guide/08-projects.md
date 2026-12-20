# Build two small regression tests

Read two programs from the pinned checkout in chapter 06. Start with a prediction, run each program and compare the evidence with the promises in its source. Use the same trusted Linux environment throughout.

## Copy a stream without losing bytes

The upstream `cat` program reads into a 4,096-byte buffer. A successful write can consume only part of its input. Find `write_all` in `tests/programs/cat/src/main.rt`. If a write consumes three of five bytes, which two bytes must the next call receive?

Create an input that crosses the buffer boundary. Use a fresh temporary directory so each run preserves previous results. Stop if the build or run fails.

```sh
cd "$RATTLE_ROOT"
work=$(mktemp -d)
head -c 4096 /dev/zero > "$work/in"
printf 'Z' >> "$work/in"
bazel run //tests/programs/cat < "$work/in" > "$work/out"
cmp "$work/in" "$work/out"
wc -c "$work/out"
```

Expect `cmp` to stay silent and the byte count to be 4,097. Repeat with an empty file. Read `Copying` in the specification and the loop invariant for `write_all`. The bytes already written, followed by the bytes still waiting, reconstruct the input read so far. Why can a single successful run leave partial writes untested?

## Reconcile a ledger

Read `tests/first_programs/bank/src/main.rt`. Work in integer cents. Begin with 12,050 and 3,000. Move 2,525 from the first account to the second. Trace the rejected transfer of 90,000, the missing destination and the final transfer of five cents back.

```sh
bazel run //tests/first_programs/bank > "$work/ledger"
diff -u tests/first_programs/bank/expected.txt "$work/ledger"
bazel test //tests/first_programs/bank:bank_test
```

Expect balances of 9,530 and 5,520 cents. The total stays 15,050. Explain how checking the destination before debiting the source protects that total on the missing-account path. This Rust-dialect example checks one transaction sequence against expected output. A general conservation claim would need a specification covering every permitted transfer, including overflow and error cases.

## Official references

- [Stream copier implementation](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/cat/src/main.rt)
- [Byte-stream specification](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/cat/specs/Lib.antt)
- [Loop invariants for partial writes](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/cat/proofs/Invariants.antt)
- [Bank transfer implementation](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/first_programs/bank/src/main.rt)
- [Expected ledger output](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/first_programs/bank/expected.txt)
