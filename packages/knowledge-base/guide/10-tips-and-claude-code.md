# Tips, tactics, and Claude Code

Writing verified software is faster when you separate **what a function promises** from **how you prove it**, and when you use AI coding agents with clear guardrails.

## Start with automated tactics

In AnTT, tactics are terms placed directly where a proof is needed—not imperative scripts. Export `default_tactic` once in `proofs/Lib.antt` so routine arithmetic goals close automatically. Reach for `omega` on linear arithmetic (`ℕ` and `ℤ`), `grind` when equalities mix with `×`, `⊎`, or `→`, and `rw` / `simp` / `cc` for targeted rewrites.

## Prompt Claude Code safely

Anthropic includes agent instructions directly in the upstream repository (`AGENTS.md`, `skills/rattle/SKILL.md`, and `skills/antt/SKILL.md`). Follow the same discipline in your own sessions:

1. Agree on `requires`, `ensures`, and boundary test cases *before* generating the body.
2. Add a rule forbidding weakened `ensures`, extra `requires`, `--unproved`, or added axioms.
3. Supply explicit loop invariants and `prove!` checkpoints for non-trivial arithmetic.
4. Connect `unrattle mcp` so the agent fetches small, accurate snippets instead of guessing syntax.

## Keep inference fast and honest

Check scalar helpers locally with `unrattle trace --check` and `unrattle table` before running a full Linux Bazel proof build. Always label whether a passing result came from sample inputs (`--preview`) or a proof-enabled native build (`unrattle check`).

## Upstream references

- [Rattle agent skill](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/SKILL.md)
- [AnTT tactics primer](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/primer-tactics.md)
- [Diagnosing slow tactic checks](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/antt/docs/slow-checks/9-tactics.md)
