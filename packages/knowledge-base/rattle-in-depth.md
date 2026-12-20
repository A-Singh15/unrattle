# Rattle from source to executable

Suppose a byte-doubling function accepts `127`, returns `254` and prints the answer. What have we learned? One execution established a particular output. A contract on the function could establish the same arithmetic relationship for every allowed input. A claim about the printed bytes would need to cover the code that formats and writes them as well.

Those distinctions matter when reviewing a Rattle change. Start by identifying the property you care about, the code responsible for it and the assumptions under which it must hold. Then follow that property through the build. This analysis covers Anthropic’s initial research preview at commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`.

## What the build has to establish

A Rattle crate keeps executable source and contracts in `src/`. Mathematical definitions in `specs/` supply vocabulary for those contracts. AnTT, the dependent type theory and proof assistant used by Rattle, checks the proof terms. `proofs/` contains tactics, invariants and handwritten answers. Bazel connects the crate to its dependencies and selects what gets built and checked.

| Layer | Question to ask in review |
| --- | --- |
| Source and contracts | Does the proposition describe what the user needs? |
| Front end | Did lowering preserve the intended operations and contracts? |
| Intermediate representation (MIR) | Which executions does the formal semantics allow? |
| Proof checking | Do the linked crates establish the entry point’s claim? |
| Backend | How do the executable’s observable behaviors relate to MIR? |
| Deployment environment | Which processor, kernel and resource assumptions hold? |

The proofs target MIR. The front end resolves names, interprets the source and produces the representation that the logic sees. A front-end mistake can select a different method from the one a reader expects. A proof of the resulting MIR can still succeed. Keep a regression test for behavior that depends on subtle source-language rules.

## How the compiler builds itself

Cargo first builds AnTT. AnTT runs a small compiler written in its own language to produce a first Rattle compiler without the prover. That compiler builds the full compiler. A subsequent development build can run the optimizing pipeline. The last two optimized builds must produce identical bytes.

Matching bytes demonstrate that this build sequence reached a stable result. A mistaken transformation could also reproduce itself. The compiler executable links AnTT and musl, and the normal bootstrap skips proofs of the compiler it builds. Upstream separately describes a path for rechecking eligible verdicts with AnTT and compiling their MIR with the smaller bootstrap backend. That path has restrictions, including on async, assembly and foreign code.

Plan for an x86-64 Linux host with AVX2. Upstream estimates four to six hours on 12 cores with 32 GiB of RAM for the bootstrap. Acquisition and initial compilation belong in a dedicated setup step. Routine edits should reuse a trusted toolchain.

## Where the Rust dialect changes behavior

Plain Rattle and its Rust dialect share the backend. Their differences arise earlier, as the front end translates the chosen dialect into common operations.

| Case | Plain Rattle | Rust dialect |
| --- | --- | --- |
| Ordinary integer addition | Prove that the result fits | Overflow can panic |
| Indexing | Establish a valid position | An invalid index can panic |
| Integer conversion | Justify that the result fits | The cast can truncate |
| User-defined types | Linear unless given suitable behavior | Dropping values is implicit |

A `.rs` file selects the Rust dialect and cannot declare its own contracts or ghost code. Move a function into a `.rt` file and use `#![dialect(Rust)]` to retain dialect behavior while introducing a contract. Audit conversions, indexing and panic behavior before switching to plain Rattle. A panic aborts the process, so a design that relies on unwinding to release an external resource needs reconsideration.

## Follow a proof obligation

Create a working copy with `unrattle example 04 double-lab`. In the generated `src/main.rt`, the caller must establish `n < 128` before calling `double`. Inside the helper the prover may assume that bound. For an unsigned byte the model is a natural number. The largest permitted sum is therefore 254.

The local statement `prove! { n + n < 256 };` introduces a fact that later proof steps can use. The machine addition must fit, and the postcondition `result ≡ n + n` must hold on return. The first obligation concerns representability. The second concerns the value computed. Returning zero would be representable and would violate the postcondition for every positive legal input.

A useful experiment is to relax the input bound to `n < 129` and leave the call at 127. Run `unrattle run --preview` in the project. Its concrete output remains 254. The native build now owes a proof that includes 128, for which the proposed sum is 256. This counterexample tells you to repair the bound or reconsider the result type.

The compiler uses borrow-checking information to construct a typing derivation, then generates proof terms and outstanding goals. AnTT checks the answers. The standard tactic in `proofs/Lib.antt` can discharge routine goals. For a stubborn loop, write the fact preserved from one iteration to the next in `proofs/Invariants.antt`. To justify termination, identify a decreasing measure. Handwritten separation logic proofs can also track which parts of memory a raw pointer operation may access.

## Borrowing, effects and scheduling

A shared borrow permits readers. A mutable borrow gives exclusive access. The borrow checker can follow a disputed loan separately along different control-flow paths. A branch returning a reference may keep that loan alive while another branch ends it. In contracts, `x.now` describes a shared referent. For mutable access, `x.old` and `x.new` relate the initial value to the value when the borrow ends. Returning a mutable reference can postpone that endpoint beyond the function’s return.

A postcondition applies when the function returns. `#[never_panics]` rules out a panic, while `#[total]` also promises termination under the scheduling assumptions. Fairness includes giving runnable threads opportunities to advance. A deadlock can persist under fair scheduling, so termination proofs must also account for waiting. The upstream counter example uses leveled locks and an atomic counter. Two threads each perform 50 updates to both counters, and the entry point promises a combined result of 200.

Blocking I/O complicates progress. In the upstream stream copier, the input may never end. Its `always io` clause constrains the history even during an unfinished run. At most one buffer separates input from output. After a partial write, the outstanding suffix is precisely what remains to be sent. An exit claim then describes successful completion or failure. This is a useful pattern for specifying long-running software without promising that an input source will eventually close.

## How far the theorem reaches

MIR models local values, byte-addressed storage, pointer provenance and interleaving threads. A fault represents undefined behavior. A defined abort is a separate outcome. At the program level, `IsVerified` combines MIR type checking with the linked program’s obligation to uphold the claim on `main`.

For eligible programs without foreign code, the backend’s `IsCompiledFrom` theorem relates fair executions on a model of x86-64 Linux to fair MIR executions. The relationship accounts for runtime operations such as memory management and preserves observable system-call ordering under the theorem’s conditions. An I/O contract can constrain the sequence of write requests. A claim that data reached durable storage would require additional assumptions about the environment.

The trusted base includes AnTT, source lowering, the semantic definitions, the driver, build rules, caches and machine model. The threat model documents known front-end bugs and proof-checking risks. Foreign function contracts become assumptions and the executable-level guarantee no longer applies. Inspect the recorded axioms. Resource exhaustion can still end a verified program, and there is no bound on elapsed time. Treat this release as a research tool.

## What to automate and what to review

The upstream expression compiler describes expected output with a small interpreter. The zlib project relates three implementations to one reference decoder. Both illustrate a practical review strategy. Keep the reference small enough to inspect independently, then require optimized implementations to preserve its behavior. A shared error in the reference can propagate across every variant.

For a development workflow, give each check a separate result.

| Stage | Evidence to retain |
| --- | --- |
| Local preview | Inputs, observed output and any teaching diagnostics |
| Native `unrattle check` | Exact source revision, build target, proof settings, toolchain revision and reported axioms |
| `unrattle test` | Executed cases, ignored tests, failures and timeouts |
| Integration run | Exit status, expected output and resource observations on the intended host |

A test function can be safe to execute yet contain an assertion that panics. Running it catches that failure. A library can also build before whole-program checks have run. Include the final binary in the proof-enabled build.

For generated edits, preserve the original contract separately and compare revisions before accepting a repair. Reject a candidate that silently weakens a postcondition or narrows the permitted inputs. Run native builds only with trusted code and private caches. Keep incomplete runs, missing toolchains and timeouts visible. A green result is useful only when a reviewer can tell exactly which claim was checked.

## Sources on implementation and bootstrapping

- [Repository overview and release status](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/README.md)
- [Building the Rattle compiler](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md)
- [Bootstrap stages](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/bootstrap/README.md)
- [Rechecking a verdict using AnTT](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/bootstrap/recheck/README.md)
- [Bazel rules for compilation and testing](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/bazel/rules.bzl)

## Sources on language and proof construction

- [Guide to Rattle and AnTT contracts](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [Rust dialect and file-level behavior](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/dialect/README.md)
- [How the borrow checker tracks loans](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/borrowck/README.md)
- [Typing derivations and generated goals](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/proving/derivation/README.md)
- [Handwritten separation logic proofs](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/BY_HAND.md)

## Sources on semantics and trust

- [MIR execution and scheduling](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/logic/semantics/README.md)
- [Definition of the program guarantee](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/logic/guarantees/README.md)
- [Backend refinement theorem and assumptions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/compiler/backend/refinement/README.md)
- [Threat model and documented gaps](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md)

## Sources on examples and testing

- [Two-thread counter and lock levels](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/counter/src/main.rt)
- [Copying a stream with partial writes](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/cat/src/main.rt)
- [Stream copier specification](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/programs/cat/specs/Lib.antt)
- [Compiler for integer expressions](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/examples/exprc/README.md)
- [One zlib specification for three implementations](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/examples/zlib/README.md)
- [How test proofs and test execution differ](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/tests/runner/README.md)

## What the release contains

A static inventory of Anthropic’s pinned archive found 57,870 regular files and 1,281 symbolic links. The 7,643 regular Rattle source files contain 1,306,571 physical lines. Another 40,533 AnTT files contain 9,562,783 lines. These counts include tests, generated content and dependencies. The documentation catalog indexes 379 Markdown paths across the repository.

| Directory | Regular Rattle files | What to study |
| --- | --- | --- |
| Compiler | 4,751 | Lowering, type rules and proof generation |
| Tests | 1,245 | Example programs and expected diagnostics |
| Library | 1,045 | Real contracts and data structures |
| Reference | 249 | The bootstrap implementation |
| Third-party code | 166 | The dependency boundary |
| Examples | 118 | Larger applications with specifications |
| Tools and Bazel | 69 | How builds and developer tools work |

A text scan found 26,729 occurrences resembling requires clauses and 44,274 resembling ensures clauses. It skips line comments. Strings, block comments and unusual syntax can affect these estimates. A source count cannot establish how many functions have valid proofs. The stronger evidence comes from the build rules, checked obligations and explicit assumptions for each target.
