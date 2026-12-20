# Unrattle · Move the project to Google Antigravity

**Start with the ZIP.** `Unrattle-Antigravity-0.2.0.zip` contains the editable project, its Git history, a working web app, the npm installer and the learning guide. This README is also inside the ZIP. The application is version 0.2.0, based on code commit `a509439`.

Unrattle is a free toolkit for learning [Anthropic’s Rattle](https://github.com/anthropics/rattle) and building small projects. In Rattle, a contract states which inputs are allowed and what the function promises to return. Unrattle lets a learner follow a particular call, fix a bug, try many inputs and take the result into a project with build rules and tests.

## 1. Open the project on your Mac

1. Extract the ZIP in Finder. Move the entire **unrattle-antigravity** folder to a permanent location, for example `~/Developer/unrattle-antigravity`. Keep any older checkout separate.
2. In the [Antigravity desktop app](https://antigravity.google/docs/getting-started/), choose **New Project → Add Folder**. Select the folder containing `package.json`, `packages/`, `scripts/` and this README. Choose **Create**. If prompted for a mode, **Local** uses the folder you just selected.
3. To see the app immediately, open **Unrattle.html** in a browser. Choose **Playground → Trace**. Advance until you reach `double(21)` and watch the return value become 42. This works offline.
4. To continue developing, open a terminal in the project root. If you used the suggested location, run `cd ~/Developer/unrattle-antigravity`.

The original ChatGPT conversation, personal credentials, global editor settings and browser storage are separate from the project. The included prompt below gives the next coding agent the context it needs.

### Check the copy before editing

Use Git, npm and Node.js **22.18.0 or newer**. The examples use a Mac terminal.

```sh
git status --short --branch
git log -3 --oneline
node --version
npm --version
node dist/cli.mjs --version
npm start
```

Expect branch `main`, a documentation commit above `a509439`, and CLI version `0.2.0`. Open the URL printed by the server, normally [http://127.0.0.1:4173](http://127.0.0.1:4173). Stop it with **Control+C**. If the port is busy, run `npm start -- --port 0`.

**If Git says the folder is missing a repository**, your extractor may have dropped the hidden `.git` directory. From the extracted root, recover the committed source in a fresh sibling folder with the following commands. Open that sibling in Antigravity and use the development build below. Keep the original folder for its prebuilt files and any edits made after extraction.

```sh
git clone --branch main ./unrattle.bundle ../unrattle-restored
cd ../unrattle-restored
git remote remove origin
git status --short --branch
```

## 2. Build and test the source

Run these commands from the root. The initial build needs internet access for npm packages and two pinned React Bits components. The build checks the component file hashes. Dependencies and caches are intentionally excluded from the ZIP.

```sh
npm ci
npm run typecheck
npm test
npm start
```

At handoff, **37 automated tests** passed. `npm test` builds the app and runs the Node tests. The optional desktop and mobile browser checks run separately. See [development instructions](README.md#development) for Playwright setup.

**After editing**, stop the server and run `npm run dev` to rebuild and restart it. This command builds once. Refresh the page after restarting. Edit files in `packages/` and `scripts/`. Builds replace `dist/`. The standalone HTML at the top of the ZIP stays frozen at the handoff version. Run `npm run release` to produce fresh downloads in `release/`.

### Check a real workflow

This example creates a temporary queue project outside the repository, calculates the number of eight-job batches and checks the supplied tests. It uses the CLI from this checkout, so no global npm installation is needed.

```sh
(
  set -eu
  cli="$PWD/dist/cli.mjs"
  work="$(mktemp -d)"
  cd "$work"
  node "$cli" example 07 queue
  cd queue
  node "$cli" run --preview
  node "$cli" check --preview
  printf 'jobs\n0\n8\n9\n19\n' > jobs.csv
  node "$cli" table batches jobs.csv
  node "$cli" trace --check
  printf 'Practice project saved in %s\n' "$PWD"
)
```

Expect `19 jobs need 3 batches`. The four input counts should give **0, 1, 2 and 3** batches. To install the packaged CLI for use anywhere, run `npm install -g ./unrattle-0.2.0.tgz` from the extracted root. During development, use `node dist/cli.mjs` to pick up your latest build.

## 3. Give this prompt to Antigravity

Copy the following into the first project conversation.

> Continue the existing Unrattle project. Read README-ANTIGRAVITY.md, README.md and DESIGN.md. Inspect Git status and preserve existing edits. Use the root npm workspace. Run the baseline typecheck and tests, then show me which features run locally and which require extra tools. Keep the CLI, lessons and playground free and usable offline. Preserve the ivory design, keyboard access, mobile layout, saved drafts and progress format. Keep sample checks clearly separate from formal proofs. Use the pinned Rattle sources for language claims. For the first improvement, add a lesson about testing a boundary value, with a failing starter, an explanation, a hint and regression tests in both the CLI and browser. Check hard-coded counts and navigation. Report files changed, tests run and anything still unverified. Keep the repository private. Leave publishing, external model calls and credential configuration to a separate request.

The suggested first improvement is optional. Replace that sentence with your preferred task.

## 4. Where to work

| Goal | Start here | What already works |
| --- | --- | --- |
| Teach a concept | [Lessons](packages/knowledge-base/lessons.json), [guide](packages/knowledge-base/guide/), [manifest](packages/knowledge-base/manifest.json) | Nine exercises, nine chapters with quizzes, seven examples and an index of 379 upstream Markdown documents |
| Change the editor or UI | [App](packages/web-playground/app.ts), [reader](packages/web-playground/library.ts), [styles](packages/web-playground/style.css), [design brief](DESIGN.md) | CodeMirror editor, browser worker, trace, CSV tables, file import, project export and backups |
| Change execution | [Preview](packages/core/preview.ts), [grading](packages/core/lessons.ts), [tables](packages/core/table.ts), [native adapter](packages/core/native.ts) | Shared interpreter and grading for CLI and browser, separate Bazel adapter |
| Add a CLI command | [CLI entry](packages/cli/index.ts), [tutor](packages/cli/learn.ts), [templates](packages/core/templates.ts) | Project creation, practice, checks, tracing, examples, local web server and three templates |
| Improve the coding guide | [Agent setup](packages/agent/README.md), [guide](packages/agent/guide.ts), [MCP](packages/agent/mcp.ts) | Local explanations, searchable references, five MCP tools and optional generation with up to three verification attempts |
| Test and package | [Tests](tests/), [build](scripts/build.mjs), [release](scripts/release.mjs) | Unit and integration tests, browser workflow, npm archive and offline HTML |

### Move your own work

- **Browser** — In the old v0.2.0 app, open **Playground → Lessons → Back up**. In the new copy, use **Lessons → Restore** and review the counts. The backup includes saved code, quiz results and exercise progress. The file version and localhost version can have separate storage.
- **Terminal** — Copy the hidden `.unrattle/exercises/` folder from the directory where you ran `unrattle learn`. Keep any personal Rattle projects, including their `src/`, `proofs/` and build files, in their own folders. Check for a directory with the same name before copying.
- **Privacy** — Keep backups and credentials outside version control. The package includes no API keys or authenticated GitHub remote.

## 5. Optional agent connection

The learning guide works without a model. To let Antigravity query the local Unrattle MCP server, run this command from the project root after building. It prints JSON using the actual Node and CLI paths on your Mac. It leaves your settings unchanged.

```sh
node -e 'console.log(JSON.stringify({mcpServers:{unrattle:{command:process.execPath,args:[require("node:path").resolve("dist/cli.mjs"),"mcp"]}}},null,2))'
```

Use [Google’s MCP configuration guide](https://antigravity.google/docs/mcp/) for your Antigravity interface. Merge the generated `unrattle` entry under `mcpServers` in the configuration you use. Preserve existing servers. Regenerate the paths if you move the folder. Try asking the agent to use `rattle_search` for `requires`, then `rattle_trace` on a small program. The other tools are `rattle_references`, `rattle_preview` and `rattle_verify`.

## 6. What still needs verification

| Area | Status and next check |
| --- | --- |
| Native proofs | The Mac preview checks a limited subset on concrete inputs. Use [chapter 6](packages/knowledge-base/guide/06-native.md) on a compatible x86-64 Linux host with AVX2. Test a valid crate and a deliberately failing contract with proofs enabled. |
| AI generation | Model and verifier integration tests use stand-ins. Before using `ask "generate: …"`, configure a model endpoint and validate the [isolated verifier](scripts/VERIFIER.md). A remote model receives the prompt and project context and may incur charges. |
| Private GitHub | The history is local. For a new private repository, first check the account with `gh auth status`. From a clean `main` checkout, `sh scripts/publish-private.sh` creates a private repository, checks visibility and pushes committed source. It stops if the repository already exists. No publication is needed to use Antigravity. |

**Keep the distinction visible.** A passing preview demonstrates the inputs tried. A formal claim depends on the written contract, a proof-enabled build and its assumptions. The [pinned upstream source](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56) and the [technical walkthrough](packages/knowledge-base/rattle-in-depth.md) are starting points for checking language behavior.
