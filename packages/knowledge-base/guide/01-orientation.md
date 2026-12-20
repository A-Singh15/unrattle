# What Rattle checks

Imagine a counter that fits in a single byte. Its display reads 254. Press the button once and it should read 255. Press again and the result no longer fits. A useful specification says what the button does at that boundary before anyone writes the code.

Rattle is Anthropic's research programming language for expressing decisions like this in a program. A function is a named piece of computation. Its contract describes which inputs it accepts and what it promises to return. Rattle uses a proof assistant called AnTT to check the reasoning behind those promises.

A test can demonstrate that pressing the button at 254 produces 255. A proof can establish that adding one succeeds for every starting value below 255. Both depend on choosing the right requirement. If the product should stop at 255, someone still has to specify that behavior.

## What Unrattle automates

Unrattle is a learning toolkit for Rattle. Its playground runs small examples locally, points to mistakes and lets you ask for a hint. Its command-line tool creates projects, prepares exercises and invokes the native tools when available. You can practice all nine exercises in the browser without installing a compiler.

If you installed the CLI, try these commands from a directory where you can create a project.

```sh
unrattle init counter
cd counter
unrattle run --preview
```

Expect `Hello, Rattle!`. Open `src/main.rt` to see the program. Unrattle also created a starter test, build rules and proof settings. The preview exercises specific inputs. A native build with proofs requires the separate Rattle toolchain on x86-64 Linux.

## Practice

Your counter works at 0, 10 and 200. Which input would you try next to expose the risk in adding one?

## A first session in five minutes

Open Playground, then choose Trace in Output. On a phone, use the Output & guide tab. Step forward until the call to `double(21)`. Watch the name change from `x` in the caller to `n` in the helper. Predict the return value before advancing again.

Close Trace and change 21 to 128. The argument still fits in a byte, yet the helper cannot safely double it. Trace the failed precondition. Change the input to 127, run again and explain why this time the result fits.

Open Lessons and choose a repair exercise. The first three ask for one precise edit. Exercises 4–6 introduce alternative implementations and boundary tests. Exercises 7–9 use those skills to plan a workload. Solving an exercise requires pressing Run. The chapter quizzes and exercise scores are tracked separately.

Choose Lessons, then Back up to take your saved work to another browser. Restore shows the incoming counts before you replace anything. A backup includes your saved code drafts, so keep it private. Working tables and guide conversations stay in the current session.

## Official references

- [Anthropic's Rattle overview](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/README.md)
- [Rattle toolchain and platform requirements](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md)
