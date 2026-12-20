# Reading Rattle

Rattle combines Rust-like executable code with contracts written in AnTT. In a plain Rattle file, read the signature for types, the clauses for obligations and the body for what actually executes. Unrattle's preview can evaluate selected inputs. A native proof addresses all inputs within the contract, subject to the toolchain's assumptions.

## Files and declarations

A binary starts in `src/main.rt`. A library starts in `src/lib.rt`. The corresponding Bazel rule is `rattle_binary` or `rattle_library`. Contracts live beside the executable code. Put reusable AnTT definitions in `specs/`, proof terms and tactic configuration in `proofs/`, and exported proof helpers in `lemmas/`.

A function starts with `fn`, optionally preceded by attributes and `pub`. Each parameter has a name and a type. A return type follows `->`. Inside the body, terminate a binding such as `let count: u8 = 42;` with a semicolon. Leave the final expression bare to return its value. Use `//` for a line comment.

```rattle
#[total]
pub fn next(n: u8) -> u8
    requires { n < 255 }
    ensures { result ≡ n + 1 }
{
    n + 1
}
```

## Types and arithmetic

A `u8` holds integers from 0 through 255. A `u16` can hold 0 through 65535. Signed types such as `i8` allow negative numbers. Use `bool` for truth values, `&str` for borrowed text and `&[T]` for a borrowed slice. The language also has tuples, arrays, structs, enums and generic types.

In plain Rattle, arithmetic and indexing can generate proof goals. For `next`, the largest legal argument is 254, so the largest sum is 255. Prove that a divisor is nonzero, an index is less than the length and a numeric cast fits its destination. A checked Rust-dialect program can behave differently. A `.rs` source or `#![dialect(Rust)]` selects the dialect, where ordinary overflow and invalid indexing can panic.

## Ownership and borrowing

Each value has an owner. A move transfers ownership. Multiple readers can share `&T`, while `&mut T` requires exclusive access. Finish using a shared borrow before taking a conflicting mutable borrow.

Plain Rattle starts with linear values, which must be consumed exactly once. A type implementing `Drop` may leave scope. When its fields permit this, `#[derive(Drop)]` opts a struct into that behavior. A generic function that discards a value may need a `T: Drop` bound. A `Copy` value may also be duplicated. A panic aborts the process without unwinding.

In a contract, `x.now` describes the referent of a shared borrow. For a mutable borrow, `x.old` describes the starting value and `x.new` the value when the borrow ends. A returned reference can keep a borrow alive after a call.

## Contracts and AnTT

A `requires` clause gives the caller a proof obligation and the function an assumption. An `ensures` clause states what the function must establish on return. Only the postcondition can refer to `result`. Neither clause executes in a native program. Changing the call to `next(255)` breaks the caller's obligation.

AnTT uses `≡` for equality, `×` for conjunction, `⊎` for alternatives and `→` for implication. An unsigned integer has a mathematical natural-number model. Signed arithmetic uses integer definitions such as `<ℤ`. AnTT function application uses spaces, as in `specs.larger x y`. Use an AnTT specification when describing computation inside a clause. An ordinary Rattle function cannot be called there.

## Effects and termination

In plain Rattle, a function with no explicit contract can panic or diverge. Its I/O is restricted. An `#[unconfined]` entry point can print with `println!` and exit. Keep any `ensures` clause on a separate helper since an unconfined entry point cannot carry one.

The attribute `#[never_panics]` rules out panics. The stronger `#[total]` also commits to termination under fair scheduling. Blocking I/O is incompatible with this promise. Stack exhaustion and some other resource failures remain outside these claims.

## Proofs and invariants

A local `prove! { n + n < 256 };` creates an intermediate goal. Later steps can use the established fact. A struct's `ghost` field can require an invariant at construction and after changes. A `Model` implementation associates a mathematical value with the representation. In example 05, a percentage is modeled by its byte and every valid value is below 101.

The verifier can discharge routine goals with a configured tactic. Harder goals need witnesses or lemmas in AnTT. A loop invariant describes what each iteration preserves. A decreasing measure explains why a total loop or recursion ends. The compiler can suggest the shape of entries in `proofs/Invariants.antt`.

## Upstream references

- [Language guide](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [Detailed syntax and semantics](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/REFERENCE.md)
- [Threat model and limitations](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md)
