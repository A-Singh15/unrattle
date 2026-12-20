# From a local proof to a data invariant

Can a byte hold twice its own value? Start with the largest possible answer, 255. The largest even answer is 254, so the largest allowed input is 127.

## Make the bound visible

Create a fresh copy of `04_local_proof.rt` and try the boundary.

```sh
unrattle example 04 doubles
cd doubles
unrattle run --preview
```

Expect `254`. Open `src/main.rt` and compare the last two lines of `double`.

```rattle
prove! { n + n < 256 };
n + n
```

The first line asks for an AnTT proof about natural numbers. The second adds machine bytes. The assumption `n < 128` gives the prover enough information to bound the sum. Later goals can use that fact. A native executable spends no time testing the proposition.

Change only `requires` to allow `n < 129`. With the original call, the preview still prints `254`. Which new input disproves the bound? Call `double(128)` to see it. Restore both edits. After chapter 06, repeat the first edit and run `unrattle check` while keeping the call at 127. The proof must cover 128 too.

## Carry a fact inside a type

From the parent directory, use `unrattle example 05 levels`. Read `levels/src/main.rt`, copied from `05_percentage.rt`. This example needs native Rattle. A `ghost` field records `value < 101`. Every construction must establish the invariant. The `Model` implementation lets contracts describe a percentage by its number, hiding its storage.

Trace `Percentage::new(90)` to `read()`. The constructor promises `result ≡ value`. The accessor promises `result ≡ self.now`. Combining them explains why the caller can prove `reading ≡ 90`. What fails first if the constructor receives 101? Its caller owes the missing bound.

The generated `proofs/Lib.antt` selects a default tactic. If a goal stays open, read its assumptions before adding a lemma. A tactic cannot make a false bound true.

## Official references

- [AnTT primer and proof notation](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/primer.md)
- [Rattle contracts, models and proofs](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [How the prover finds answers](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/proving/derivation/README.md)
- [A library with handwritten proof terms](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/separate/a/proofs/Lib.antt)
