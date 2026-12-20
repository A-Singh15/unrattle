# Working through a Rattle goal

Start with the first failed obligation. Identify who owes the fact, which assumptions are in scope and which expression produced the value. A passing example illustrates one call. To establish the contract for all legal calls, use the native prover.

## Keep output at the edge

An `#[unconfined]` `main` can call a pure helper and print the result. Put bounds and return guarantees on the helper. A function that performs I/O cannot make the termination promise of `#[total]`. To format one byte use `println!("{}", count);`. Check the quote, closing parenthesis and semicolon separately when repairing a statement.

## Find the right bound

For a `u8` increment, subtract one from the largest representable result. The caller may pass 254 and must exclude 255. The helper can then promise `result ≡ n + 1`. Doubling needs a tighter bound. The largest legal input is 127 because 128 doubled would be 256. The local lemma in example 04 makes the range requirement explicit.

If all 256 inputs must be legal, reconsider the result type or model the failure case. A wrapping operation changes the promised result at the boundary. Do not weaken a contract simply to suppress a diagnostic.

## Connect a data structure to its model

In example 05, `Percentage::new` requires a value below 101. The constructor must establish the ghost invariant and show that the model of its result equals the input. The accessor borrows the object and promises to return `self.now`. Consequently a caller can prove `reading ≡ 90` using just the two contracts. As an experiment, change the constructor argument to 101 and find the obligation that fails.

## Configure a native proof

Use a trusted x86-64 Linux checkout with a built Rattle compiler, Bazel and the upstream standard library. The examples are complete binary sources. Copy one into `src/main.rt` in a fresh binary project that depends on `@rattle//library/std`. The local module override must point to the checkout's inner `rattle/` directory.

For the arithmetic and data-structure examples, ensure `proofs/Lib.antt` exports the standard tactic once. Preserve any existing manual proofs.

```antt
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

Run `bazel build //:program` and then `bazel run //:program` for a root binary named `program`. Substitute the name declared in `BUILD.bazel` if different. A build can only count as verification when the relevant proofs are enabled. Inspect declared axioms and skipped modules. The `--unproved` compiler option skips proofs.

If a goal stays open, read the generated declaration. A function's obligations appear under `Rattle.CRATE.crate.needs` with the actual crate name substituted. In a draft proof, a `?` lets AnTT report the missing term. Replace the hole and rebuild. An automated tactic cannot supply a missing loop invariant.

## Diagnose common failures

| Symptom or goal | What to inspect | Repair |
| --- | --- | --- |
| A literal will not fit | Annotation on the binding or argument | Choose a legal value or widen the intended type. |
| `overflow_add` | Maximum sum over every allowed input | Derive the tight input bound or widen before adding. |
| `nonzero_div` | A possible zero divisor | Guard zero or document a required positive unsigned divisor. |
| `in_bounds` | Index equal to the length | Prove a strict upper bound before indexing. |
| A call's `requires` | Actual arguments and facts at the call | Establish the missing fact before making the call. |
| `returns` | The last expression on each branch | Compare it with `ensures` and discharge each case. |
| `invariant_of` | A constructor or recent field update | Restore the invariant before using the whole value. |
| A value is still borrowed | Last use of the earlier reference | Shorten the borrow or move the write past that use. |
| A linear value is left over | Ownership along every branch | Consume it exactly once or justify a `Drop` implementation. |
| An unresolved definition | Clause language and imports | Use AnTT definitions from `specs` and generated names from `types`. |

## Know the boundary

The preview evaluates a teaching subset on concrete values. It cannot check native ownership, a complete AnTT proof, MIR or machine code. Example 05 needs the native toolchain. These exercises are original teaching material and carry no upstream verification verdict. Use the research compiler only with trusted code, build files and caches.

## Upstream references

- [Proof goals and answer lookup](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/proving/derivation/README.md)
- [Contracts and models in a library](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/separate/a/src/lib.rt)
- [Handwritten answers for that library](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/separate/a/proofs/Lib.antt)
- [External Bazel module](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/outside)
- [Toolchain setup](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md)
