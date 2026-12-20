# Build in Rattle without writing syntax

You do not need to memorize Rattle punctuation or Unicode AnTT symbols to design a contract. Start by stating your goal in plain English and let Unrattle map it to the right language construct.

## Ask what construct fits your goal

From your terminal, run `unrattle intent` with any natural-language question:

```sh
unrattle intent "I want to cap a percentage at 100" --demo
unrattle intent "I want to divide jobs without crashing" --demo
unrattle intent "I want to share data without copying it"
```

The offline intent advisor ranks matching Rattle idioms, explains *why* the construct fits, warns about common proof pitfalls, prints a runnable example, and cites Anthropic's pinned reference docs. Add `--demo` to run scalar examples immediately in the local preview, or `--json` to integrate with scripts and agents.

## Generate a runnable starter with compose

Once you know the pattern, synthesize a clean `.rt` file with contracts and boundary tests:

```sh
unrattle compose clamp --name clamp_percent --type u16 --max 100 --demo
unrattle compose divide --name per_node --type u16 --demo
unrattle compose within --name check_budget --type u16 --max 6000 --demo
```

In the web playground, open **Build** in the header to type a plain-English goal, adjust parameters interactively, and send the generated program straight into the editor, step debugger, CSV runner, and ZIP exporter.

## From draft to verified project

Unrattle's generated code is a starting point for learning and previewing concrete inputs. When you are ready for formal verification over all permitted inputs, export the project ZIP, inspect the contracts against your real requirement, and run `unrattle check` on a trusted x86-64 Linux Rattle installation.

## Upstream references

- [Rattle language guide](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md)
- [Common Rattle errors](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/skills/rattle/references/errors.md)
