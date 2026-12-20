# Unrattle

Unrattle is a free, independent learning platform, interactive playground, no-code builder, and CLI toolkit for **[Anthropic’s Rattle](https://github.com/anthropics/rattle)** programming language—maintained by **AaronS (`A-Singh15`)**.

> **Attribution:** Rattle, AnTT, the compiler, and all linked upstream reference documentation are created by **Anthropic** (pinned at commit `3237c1496bb7566637d2bacf51c67d8c984d4e56`). Unrattle is an independent project by **AaronS (`A-Singh15`)** focused on hands-on learning, plain-English tooling, Claude Code workflows, and project scaffolding.

Learn the language, ask what construct fits your goal in plain English, compose contract-bearing `.rt` programs without memorizing syntax, edit code in a browser, scaffold a crate, and automate checks from your terminal. The editor, lessons, intent advisor, composer, documentation index, local tutor, and command-line tools work offline after installation. No account is required.

## Start in the browser

Open the standalone release HTML in a modern browser, or open `dist/index.html` from the release ZIP. Select **Start learning** for nine chapters with quizzes. Choose **Playground** for the three-pane editor. **Load into editor** opens the broken exercise, separate from the editable demo. Fix it and press **Run** to earn progress. Drafts are saved per exercise and example in browser storage when available. Use the file menu to download code or an entire project. Choose **Lessons → Back up** to carry saved drafts and progress between browsers. Restore asks before replacing the current session. The editor does not send your code to a server.

Try the introduction, arithmetic and contracts before advancing to a percentage invariant, server rack estimate or job batching. The web guide reads the editor and sample diagnostics. **Reference** searches 379 upstream Markdown documents by title, path or heading. Follow a result to read its complete source on GitHub.

## Install from the release

Use Node.js 22.18 or later and npm. From the folder containing the npm archive, run the following.

```sh
npm install -g ./unrattle-0.3.0.tgz
unrattle --help
unrattle intent "I want to cap a percentage at 100" --demo
unrattle compose clamp --name clamp_percent --type u16 --max 100 --demo
unrattle guide 1
unrattle learn
unrattle web
```

The local web server serves only the app on loopback. Open the printed URL and use Ctrl+C to stop. If port 4173 is occupied, use `unrattle web --port 0` to choose a free port. The installed CLI has no runtime npm dependencies. The package is distributed as a local archive. Registry publication is disabled.

The release ZIP also includes the compiled CLI. You can run `node dist/cli.mjs --help` without installing anything besides Node.

## Make your first project

```sh
unrattle init hello
cd hello
unrattle run --preview
unrattle ask "Why is main unconfined?"
unrattle check --preview
```

Expect `Hello, Rattle!`. Now change an assertion in `src/main.rt` and check again. The preview check exercises the tests and reports the source position and a suggested repair. Restore your edit before the next step.

| Command | Purpose |
| --- | --- |
| `unrattle init demo --template basic` | Start a binary with a greeting, a small contract and a test. |
| `unrattle init counter --template verified-lib` | Create a library, increment contract, boundary tests and default AnTT tactic. |
| `unrattle init greet --template cli-app` | Build a native command-line greeting. Use `unrattle run -- Ada` inside its directory. |
| `unrattle intent "<goal>" [--demo] [--json]` | Map a plain-English goal ("I want to...") to Rattle constructs, proof tips, Claude Code advice, and runnable code. |
| `unrattle compose [preset] [--demo] [--write]` | Generate contract-bearing `.rt` code without memorizing syntax (clamp, batches, divide, add, subtract, min, max, within). |
| `unrattle guide` or `unrattle guide 10` | Browse the 11-chapter course (including AnTT tactics, Claude Code workflows, and no-code building). |
| `unrattle learn 2` | Resume an exercise in `.unrattle/exercises`. Edit the file and press Enter, or type a line number and replacement text. Type h for a hint, t for a trace and q to quit. |
| `unrattle learn --check` | Return a failing exit code until all 12 exercises pass. |
| `unrattle learn --list` | Prepare the 12 exercise files and show your progress. |
| `unrattle trace` | Follow sample calls, branches, bindings and checks. Add `--check` for tests or `--json` for structured results. |
| `unrattle table batches jobs.csv` | Evaluate a scalar helper on 1–256 CSV rows, keeping diagnostics separate from standard output. |
| `unrattle examples` | List nine working examples with the runtime each one needs. |
| `unrattle example 06 rack` | Create a new binary project from the rack power example. Existing directories are preserved. |
| `unrattle docs borrow` | Find pinned Anthropic references matching your keywords. |
| `unrattle doctor` | Check the runtime, host and toolchain paths. |
| `unrattle check`, `unrattle test`, `unrattle run` | Invoke a trusted native Bazel build, test or program. |
| `unrattle ask "Explain the contract"` | Ask a local question about the current entry file and practice diagnostics. |
| `unrattle mcp` | Serve documentation, preview runs, execution traces and an optional isolated verifier over stdio. |

## Try a complete workflow

1. Open **Lessons → Dispatch the next run**. The demo prints eight. A second input catches a mistake when there are fewer jobs than workers.
2. Choose **Trace** to inspect the failing call. Follow the highlighted source line and local values. Fix the helper and press **Run** to check all seven input cases.
3. Choose **Data** and run the sample rows. Try your own counts, then save the results as CSV. This tool accepts integers and booleans, with unquoted parameter names in the header.
4. Choose **main.rt → Download ZIP**. Unzip the project, open its folder and run `unrattle check --preview`, `unrattle trace --check` and `unrattle table dispatch inputs.csv`. You can open edited .rt files back in the scratchpad.

The browser and CLI use the same teaching interpreter. The first three exercises focus on a single local repair. The next six accept different implementations that preserve the given declaration, contracts, proof steps and driver and pass the supplied cases. Exercises and quizzes record learning milestones. Check your current code again after editing.

## Practice and native verification

The practice runner parses a scalar subset, checks types, and evaluates calls with sample data. It supports integer and Boolean expressions, conditionals, typed bindings, simple functions, printing, tests and selected AnTT clauses. The teaching interpreter samples conditions, while native Rattle proves contracts during the build. The preview cannot establish a universal proof or cover ownership, I/O, memory safety or all language features. It rejects unsupported syntax. Example 05 and the cli-app template require native Rattle. The preview limits source to 32,768 UTF-16 code units, 8,000 tokens, 20,000 steps, 16,384 output units and a 40-level call depth. The browser also terminates a worker after two seconds.

Use a trusted x86-64 Linux host with AVX2, Bazelisk as `bazel`, and the bootstrapped Rattle compiler. Follow [chapter 6](packages/knowledge-base/guide/06-native.md) or [upstream setup](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md). The compiler, Bazel, model weights and Docker image are separate prerequisites. The official research release has known limitations. Avoid deployment and untrusted builds. Inspect proof settings and axioms before interpreting a successful build.

```sh
export RATTLE_ROOT=/absolute/path/to/checkout/rattle
unrattle doctor
unrattle check
unrattle test
unrattle run
```

The adapter reads the targets from `unrattle.json`. It uses `RATTLE_ROOT` as a module override, otherwise the path in `MODULE.bazel` applies. New projects default to `../rattle/rattle` when no override is configured. Set `UNRATTLE_BAZEL` to change the executable and `UNRATTLE_TIMEOUT_MS` to adjust the 15-minute native timeout. Captured output is limited to 2 MiB. Failures return a nonzero exit status. See [chapter 7](packages/knowledge-base/guide/07-automation.md) for a repeatable check script.

## Agent and MCP

The local guide is deterministic and does not require an API key. It retrieves examples and explains common diagnostics. For generative coding, the explicit `generate:` prefix requires a configured chat-completions endpoint and a separate, isolated native verifier. A remote endpoint receives the question and entry-file context and may charge separately. Use a local endpoint to keep that data local. The three-attempt loop withholds rejected drafts. Review the accepted program against your requirements. A proof can only establish its written specification.

See the [agent guide](packages/agent/README.md) for model settings, MCP client JSON, and the [verifier setup](scripts/VERIFIER.md) for a Docker adapter and controls. The wrapper requires a prewarmed image. Standard CLI checks are for trusted projects only.

## Source layout

| Workspace | Responsibility |
| --- | --- |
| `packages/core` | Parser, expression evaluator, lesson assessment, native adapter, project templates. |
| `packages/knowledge-base` | [Syntax](packages/knowledge-base/syntax-and-semantics.md), [idioms](packages/knowledge-base/idioms-and-patterns.md), examples, lessons, guide, searchable manifest and release inventory. |
| `packages/cli` | Local command line, file creation, tutor, diagnostics and loopback web server. |
| `packages/agent` | Context selection, guide, optional generation, verifier interface and MCP tools. |
| `packages/web-playground` | CodeMirror, worker, interactive guide and React title animation. |

### Development

From a fresh checkout install Node 22.18 or later, npm and curl. The first source build fetches two pinned React Bits components and verifies their file hashes. The installed npm package and release HTML already include the compiled app.

```sh
npm ci
npm run typecheck
npm test
npm start
```

Use `npm run release` to generate an installable npm package, a standalone web app with a CLI download, and the Markdown handbook in `release/`. The optional browser test uses Playwright. Install it in a development environment with `npm install --no-save --package-lock=false playwright`, run `npx playwright install chromium` and then `npm run test:browser`. Supply `CHROME_BIN` to select a compatible existing browser. The test uses only the local build.

The [technical analysis](packages/knowledge-base/rattle-in-depth.md) follows the software from source through MIR to the verified backend. To refresh the index, use `node scripts/index-upstream.mjs --checkout /path/to/anthropics/rattle`. To reproduce the corpus counts, use `python3 scripts/analyze-source.py /path/to/rattle.tar.gz` with the [pinned source archive](https://codeload.github.com/anthropics/rattle/tar.gz/3237c1496bb7566637d2bacf51c67d8c984d4e56). The indexed metadata and original learning material ship with Unrattle. Upstream source code remains in Anthropic’s repository.

### Deploy to Vercel

The repository includes a ready-to-use [`vercel.json`](vercel.json). Connect `A-Singh15/unrattle` in Vercel and deploy with default settings:

- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Node.js Version:** `22.x`

### Publishing privately

Use `sh scripts/source-release.sh` on a clean main checkout with Git, tar, zip and unzip to recreate the source ZIP with its offline app, npm archive, workbook and Git bundle.

From the extracted source release or a clean Git checkout, run `sh scripts/publish-private.sh` with Git and GitHub CLI installed. The script signs you in when needed, creates a new private repository named unrattle under your authenticated personal account, checks visibility before pushing and verifies the remote commit. It stops if creation fails. It never changes an existing repository. The bundled Git history contains source code, while built downloads are distributed separately.

### Validation scope

The test suite covers the practice runner, exercise grading, template generation, CLI behavior, lookup, stdio, and adapter errors. It uses substitutes for Bazel and the model/verifier pair. A native Rattle build, real isolation checks and model quality need the compatible external setup.

### About

Unrattle is built and maintained by **Aaron S**.

- **GitHub:** [A-Singh15](https://github.com/A-Singh15)
- **X:** [@itsaaronsi](https://x.com/itsaaronsi)
- **Language & upstream reference:** [Anthropic’s Rattle](https://github.com/anthropics/rattle) (pinned at `3237c1496bb7566637d2bacf51c67d8c984d4e56`)

### Credits

The app uses Inter, Source Serif 4, JetBrains Mono, CodeMirror, Lucide, React and the [React Bits](https://reactbits.dev/) GradientASCII and NeonLogo effects. The [React Bits license](REACT-BITS-LICENSE.md) applies to those components. Third-party notices are in the generated HTML and `dist/THIRD_PARTY.txt`. The original visual brief is in `DESIGN.md`. The landing page also draws layout inspiration from [Arclight](https://rbp-arclight-template.vercel.app/). This free toolkit is independent of Anthropic.
