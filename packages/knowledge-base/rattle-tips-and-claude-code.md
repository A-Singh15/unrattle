# Rattle Tips, AnTT Tactics, and Claude Code Workflows

Rattle is a research programming language created by **Anthropic** that pairs a Rust-like systems language with **AnTT**, a custom dependent type theory and proof assistant. Unrattle is an independent learning platform and CLI maintained by **AaronS (`A-Singh15`)**. This guide collects practical idioms, subtle pitfalls, AnTT proof tactics, and concrete workflows for using **Claude Code** and other AI coding agents with Rattle—without weakening contracts or burning inference tokens.

All upstream citations point to Anthropic's pinned research preview at commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`. Remember that Rattle is an unmaintained, unaudited research preview: avoid production deployment and inspect proof settings and axioms before trusting any build verdict.

## Separate the four crate directories

Keep executable code, specifications, proofs, and reusable lemmas cleanly separated. Mixing them makes proofs harder for both humans and coding agents to iterate on.

| Directory | Contents | Why it matters |
| --- | --- | --- |
| `src/` | `.rt` implementation and inline `requires` / `ensures` contracts | Small, readable surface that callers and reviewers audit first |
| `specs/` | Mathematical definitions in AnTT | Pure vocabulary for contracts without executable clutter |
| `proofs/` | `Lib.antt` (`default_tactic`), `Invariants.antt`, manual answers | Keeps proof plumbing out of business logic |
| `lemmas/` | Exported theorems reusable across crates | Stops agents from re-proving the same algebra repeatedly |

## Know the AnTT tactics-as-terms model

Unlike Coq or Lean, AnTT has no imperative tactic script state machine. **Tactics in AnTT are terms** placed directly where a proof term is expected. Start with automated tactics before writing manual proof terms:

| Tactic | Best for | Watch out for |
| --- | --- | --- |
| `omega` | Natural-number (`ℕ`) and linear integer (`ℤ`) arithmetic bounds | Does not do general structural induction |
| `grind` | Combined equality, case splits, and logical connectives (`×`, `⊎`, `→`) | Can slow down checking if the local context is bloated |
| `rw` | Rewriting with a specific known equality | Supply the exact lemma direction |
| `simp` | Simplifying expressions with curated rule sets | Keep rewrite rules terminating and local |
| `cc` | Congruence closure across equalities | Needs arithmetic bounds handled separately by `omega` |

Export the default tactic once in `proofs/Lib.antt` for arithmetic and invariant crates:

```antt
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

## Five language gotchas that trip up Rust developers

1. **Ordinary arithmetic requires proofs in `.rt` files.** Plain Rattle treats `+`, `-`, `*`, `/`, array indexing, and narrowing casts as proof obligations (`overflow_add`, `nonzero_div`, `in_bounds`). If you are migrating existing Rust, a `.rs` file or `#![dialect(Rust)]` preserves panic-on-overflow semantics while you add contracts incrementally.
2. **Types are linear by default.** In plain Rattle, user-defined structs must be consumed exactly once unless they implement `Drop` (or `#[derive(Drop)]` when fields allow it). Generic functions that discard values often need a `T: Drop` bound.
3. **Borrow contracts refer to time points.** Use `x.now` for shared borrows (`&T`). For mutable borrows (`&mut T`), `x.old` is the entry value and `x.new` is the prophecy value when the borrow ends. Returning `&mut T` can extend that borrow past the function return.
4. **`#[unconfined]` cannot carry `ensures` or `#[total]`.** Keep printing, CLI parsing, and blocking I/O in `#[unconfined] fn main()`. Put every contract and proof obligation on pure `#[total]` helper functions. For long-running streams that may never close, constrain observable history with `always io` instead of promising termination.
5. **Bazel rules gate constant evaluation.** If a crate relies on constant calls, static values, or thread-locals, set `const_eval = True` in the Bazel rule. Always verify the proof-enabled target—never confuse a `--unproved` build or Unrattle's `--preview` interpreter with a formal proof.

## Write contracts before implementations

When working with Claude Code, Antigravity, or any LLM, **order matters more than prompt length**:

1. **Describe the goal in plain English first.** Use `unrattle intent "I want to..."` or `unrattle compose` to pick the right Rattle pattern before writing syntax.
2. **Lock the contract signature.** State `requires`, `ensures`, `#[total]` / `#[never_panics]`, and boundary cases *before* asking the model to write the body.
3. **Add `prove!` checkpoints for non-obvious arithmetic.** A single `prove! { n + n < 256 };` lets the solver split a multi-step obligation cleanly and dramatically reduces retries.
4. **Always state loop invariants explicitly.** Automated tactics cannot invent a loop invariant from scratch; write what stays true after every iteration in `proofs/Invariants.antt` along with a decreasing measure for termination.
5. **Test boundaries with `unrattle table` and `unrattle trace --check`.** Concrete edge inputs (0, exact limit, limit − 1, max value) catch spec mistakes instantly—even before a full Linux Bazel proof run.

## How to get the best results from Claude Code and inference

Anthropic ships dedicated agent guides right inside `anthropics/rattle` (`AGENTS.md`, `skills/rattle/SKILL.md`, and `skills/antt/SKILL.md`). Mirror those habits in your own workflow:

- **Point the agent at curated context, not the whole repo.** Connect `unrattle mcp` so the agent queries `rattle_intent`, `rattle_search`, `rattle_references`, `rattle_trace`, and `rattle_preview` on demand instead of pasting thousands of lines into context.
- **Enforce a strict no-cheating rule.** LLMs under pressure to make a build turn green will try to weaken `ensures`, tighten `requires`, pass `--unproved`, or add axioms. Add this rule to your `CLAUDE.md` or `AGENTS.md`:

```text
Never weaken an ensures clause, add extra requires restrictions, use --unproved,
or introduce axioms to make a Rattle build pass. Fix the code body, add a
prove! checkpoint, or write a lemma in proofs/ instead.
```

- **Keep helper functions small and pure.** Small `#[total]` scalar helpers verify faster, fit inside a compact prompt, cost fewer inference tokens, and work in both `unrattle table` (CSV batch testing) and native Bazel proof builds.
- **Cap retry loops and feed exact diagnostics.** Unrattle's `ask "generate: ..."` loop stops after 3 attempts and passes only the verifier's last diagnostic back to the model. In interactive Claude Code sessions, feed back the *first* failing obligation (not a 500-line log dump).
- **Separate sample checks from formal verdicts.** Ask the agent to report explicitly whether a result came from `unrattle run --preview` (concrete inputs), `unrattle check` (proof-enabled Bazel build), or `unrattle test` (executed assertions).

### Copy-paste prompt template for Claude Code

```text
Write a single pure #[total] Rattle function in src/lib.rt for: <describe goal>.
1. First propose the requires and ensures clauses and 5 boundary test cases.
2. Do not modify or weaken the contracts once agreed.
3. Keep I/O inside #[unconfined] fn main() only.
4. Use prove! checkpoints for intermediate bounds and default_tactic before manual proofs.
5. Check the scalar helper with `unrattle trace --check` and report whether native Bazel proofs were run.
```

### Inference efficiency and caching checklist

- **Cache Bazel outputs and AnTT modules** so iterative edits only re-check changed crates.
- **Extract reusable arithmetic lemmas** into `lemmas/` once instead of regenerating them in every session.
- **Check fast targets first** (`unrattle check --preview` on macOS/Linux, then `bazel run //PACKAGE:NAME.dev` on native x86-64 Linux) before running expensive full-optimization builds.
- **Use deterministic local tools first:** `unrattle intent`, `unrattle compose`, `unrattle trace`, and `unrattle table` cost zero tokens and run completely offline.

## You don't have to memorize syntax to build in Rattle

Unrattle v0.3.0 adds a natural-language **Intent Advisor** and a **No-Code Composer** shared between the CLI and the browser playground:

```sh
unrattle intent "I want to clamp a sensor reading between 0 and 100" --demo
unrattle compose clamp --name clamp_percent --type u16 --max 100 --demo
unrattle compose batches --name group_jobs --batch 8 --write src/main.rt
```

In the web app, open **Build without code** to describe your goal in plain English, compare recommended constructs, customize parameters visually, and load the generated contract-checked program directly into the live editor and step debugger.

## Upstream references

- [Agent instructions in Anthropic's repository](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/AGENTS.md)
- [Rattle agent skill](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/SKILL.md)
- [AnTT agent skill](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/antt/SKILL.md)
- [Common Rattle errors](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/references/errors.md)
- [Lemma organization reference](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/references/lemmas.md)
- [Managing large Rattle projects](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/references/large.md)
- [AnTT tactics primer](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/primer-tactics.md)
- [The omega arithmetic tactic](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/elaborator/codes/tactic-omega.md)
- [The grind tactic](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/elaborator/codes/tactic-grind.md)
- [The cc congruence-closure tactic](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/elaborator/codes/tactic-cc.md)
- [The rw rewrite tactic](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/elaborator/codes/tactic-rw.md)
- [The simp simplification tactic](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/elaborator/codes/tactic-simp.md)
- [Diagnosing slow tactic checks](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/slow-checks/9-tactics.md)
- [Threat model and trust boundaries](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md)
