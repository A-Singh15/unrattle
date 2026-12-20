# Unrattle Guide

Use the guide in a project to interpret a diagnostic or look up a language rule.

```sh
unrattle ask "What does requires mean here?"
unrattle ask "Why did this exercise fail?"
```

Ordinary questions stay local. The CLI reads one entry point, preferring `src/main.rt` over `src/lib.rt`, and supplies sample diagnostics. The browser uses the same deterministic guide with the editor text. It recognizes common lesson mistakes and retrieves passages from the bundled notes. A local answer carries a reference or explains that the notes are insufficient.

## Opt in to code generation

Only a question beginning with `generate:` invokes a model. Use a trusted chat-completions endpoint and a separate sandboxed verifier. This example assumes you have already configured a server and verifier.

```sh
export UNRATTLE_MODEL_URL=http://127.0.0.1:8080/v1/chat/completions
export UNRATTLE_MODEL=your-model-id
export UNRATTLE_VERIFY=/absolute/path/to/isolated-verifier
unrattle ask "generate: Write a total u8 identity function with an equality postcondition and an empty main."
```

The endpoint receives a JSON chat-completions request. Use HTTPS or loopback HTTP. Optionally provide a bearer token through `UNRATTLE_API_KEY`. Before using a remote endpoint, check that you can share your prompt and source. Each request can include the first 32,768 characters of the current entry file, local diagnostics, documentation, two retrieved examples, earlier drafts and verifier feedback. Each model call has a 60-second deadline. Requests never follow redirects.

The agent asks for a single plain Rattle program including `fn main()`. It submits each draft to the configured verifier and includes failure diagnostics in the next attempt. It returns source only after a successful exit. The loop stops after three attempts. The agent never writes or executes the returned program. Review the resulting contracts against your intent. A proof applies to the stated obligations under the verifier's assumptions.

## Verifier boundary

Set `UNRATTLE_VERIFY` to an absolute executable path. The process receives source on standard input and no command-line arguments. The agent forwards just `PATH`, `HOME` and `UNRATTLE_VERIFY_IMAGE`. Send useful diagnostics to standard error or output. Only exit zero after the exact input passes a fresh proof-enabled build. The default deadline is 120,000 milliseconds. Set `UNRATTLE_VERIFY_TIMEOUT_MS` to an integer from 1 to 900,000 to adjust it. Output above 131,072 characters stops the verifier.

The included `scripts/verify-container.sh` is a starting point for a prewarmed, trusted image. Follow the [image setup and positive and negative controls](../../scripts/VERIFIER.md) before enabling it. Keep build rules, compiler and proof settings under the wrapper's control. Isolate untrusted drafts from host files, networks, credentials and shared build caches. Enforce resource limits inside the sandbox. Upstream [Rattle](https://github.com/anthropics/rattle#security-considerations) is a research preview with known gaps. The local text filter rejects common proof overrides, foreign declarations and dialect switches, including matching words inside comments. The wrapper is responsible for enforcing verification and isolation.

## MCP over stdio

Use the installed command in an MCP client. Supply an absolute path if the client does not inherit your shell’s PATH. Configure the verifier environment separately in the client if you want native checks.

```json
{
  "mcpServers": {
    "unrattle": {
      "command": "unrattle",
      "args": ["mcp"]
    }
  }
}
```

| Tool | Arguments | Result |
| --- | --- | --- |
| `rattle_search` | `{"query":"requires"}` | Up to three matching entries with content and source URLs |
| `rattle_references` | `{"query":"borrow"}` | Up to eight matching upstream paths, headings and links |
| `rattle_preview` | `{"code":"fn main() {}"}` | Sample output, checks and diagnostics |
| `rattle_trace` | `{"code":"fn main() {}"}` | Up to 200 sample steps with line numbers, function names and local values |
| `rattle_verify` | `{"code":"fn main() {}"}` | Configured native build verdict and diagnostics, or a configuration error |

The server uses [newline-delimited JSON-RPC](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) on stdio. Send `initialize`, then `notifications/initialized` before `tools/list` or `tools/call`. The maximum request length is 262,144 characters. Searches accept 2,048 characters and programs accept 32,768. Tool results contain JSON in a text block. Give failure diagnostics to the client model as data when asking for a correction.
