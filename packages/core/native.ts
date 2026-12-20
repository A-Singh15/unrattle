import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import type { ProjectConfig } from './templates.ts'

export interface NativeResult {
  ok: boolean
  code: number
  stdout: string
  stderr: string
}

const limit = 2 * 1024 * 1024
const failure = (stderr: string, code = 2): NativeResult => ({ ok: false, code, stdout: '', stderr })

// Bazel targets must not be parsed as options, wildcard selectors, or repositories.
const label = /^\/\/(?:[\w-]+(?:\/[\w-]+)*)?:[\w][\w.-]*$/

type Targets = Pick<ProjectConfig, 'entry' | 'target' | 'testTarget'>

async function project(cwd: string): Promise<Targets> {
  const data = JSON.parse(await readFile(join(cwd, 'unrattle.json'), 'utf8'))
  if (
    !data ||
    !['src/main.rt', 'src/lib.rt'].includes(data.entry) ||
    typeof data.target !== 'string' ||
    !label.test(data.target) ||
    typeof data.testTarget !== 'string' ||
    !label.test(data.testTarget)
  ) {
    throw new Error('Expected an entry and local Bazel labels for target and testTarget.')
  }
  return data
}

/**
 * Only for a trusted workspace. Bazel evaluates project code. The process limits
 * below are operational safeguards and cannot isolate malicious input.
 */
export async function native(
  cwd: string,
  mode: 'check' | 'run' | 'test',
  args: string[] = [],
): Promise<NativeResult> {
  let config: Targets
  try {
    config = await project(cwd)
  } catch (error) {
    return failure(
      `Cannot read unrattle.json. Run from a project created by unrattle init. ${(error as Error).message}`,
    )
  }

  if (mode === 'run' && config.entry === 'src/lib.rt') {
    return failure('This is a library. Use unrattle test to run its tests.')
  }
  if (args.length && mode !== 'run') return failure('Only run accepts program arguments.')
  const { RATTLE_ROOT: root, UNRATTLE_BAZEL: executable, UNRATTLE_TIMEOUT_MS: timeout } = process.env
  if (!executable && (process.platform !== 'linux' || process.arch !== 'x64')) {
    return failure(
      'Native Rattle needs x86-64 Linux with AVX2. Try unrattle check --preview for teaching examples.',
    )
  }
  if (root && !isAbsolute(root)) {
    return failure(
      'Set RATTLE_ROOT to the absolute path of the upstream rattle/ directory containing build/rattle.',
    )
  }
  const ms = Number(timeout ?? 900_000)
  if (!Number.isInteger(ms) || ms < 1 || ms > 3_600_000) {
    return failure('UNRATTLE_TIMEOUT_MS must be an integer between 1 and 3600000.')
  }

  // Keep the Bazel server and its incremental state available between edits.
  const argv = [mode === 'check' ? 'build' : mode, '--noshow_progress']
  if (root) argv.push(`--override_module=rattle=${root}`)
  argv.push(mode === 'test' ? config.testTarget : config.target)
  if (args.length) argv.push('--', ...args)
  return execute(executable || 'bazel', argv, cwd, ms)
}

function execute(bin: string, argv: string[], cwd: string, ms: number): Promise<NativeResult> {
  return new Promise<NativeResult>((resolve) => {
    // Group the client and its program so cancelling a run also stops the program.
    const group = process.platform !== 'win32'
    const child = spawn(bin, argv, {
      cwd,
      shell: false,
      detached: group,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const out: Buffer[] = [],
      err: Buffer[] = []
    let bytes = 0
    let stopped: NativeResult | undefined

    function terminate(message: string, code: number) {
      if (stopped) return
      stopped = failure(message, code)
      child.stdout.destroy()
      child.stderr.destroy()
      if (child.pid && group) {
        try {
          process.kill(-child.pid, 'SIGKILL')
        } catch {
          child.kill('SIGKILL')
        }
      } else child.kill('SIGKILL')
    }

    const timer = setTimeout(
      () => terminate(`Bazel timed out after ${ms} ms. Adjust UNRATTLE_TIMEOUT_MS for a cold build.`, 124),
      ms,
    )
    const onInterrupt = () => terminate('Bazel interrupted.', 130)
    const onTerminate = () => terminate('Bazel terminated.', 143)
    process.once('SIGINT', onInterrupt)
    process.once('SIGTERM', onTerminate)
    function collect(stream: Buffer[], chunk: Buffer) {
      bytes += chunk.length
      if (bytes > limit)
        terminate('Bazel output exceeded 2 MiB. Run the target directly for the full log.', 125)
      else stream.push(chunk)
    }
    child.stdout.on('data', (chunk: Buffer) => collect(out, chunk))
    child.stderr.on('data', (chunk: Buffer) => collect(err, chunk))
    child.stdout.on('error', () => terminate('Cannot read program output.', 1))
    child.stderr.on('error', () => terminate('Cannot read compiler diagnostics.', 1))
    child.on('error', (error) => {
      stopped ??= failure(
        `Cannot start ${bin}. Install Bazelisk as bazel or set UNRATTLE_BAZEL. ${error.message}`,
        127,
      )
    })
    child.once('close', (code, signal) => {
      clearTimeout(timer)
      process.off('SIGINT', onInterrupt)
      process.off('SIGTERM', onTerminate)
      let stderr = Buffer.concat(err).toString()
      if (signal && !stopped) stderr += `\nBazel exited on ${signal}.`
      if (code !== 0 && /build\/rattle|module.*rattle|rattle.*MODULE\.bazel/i.test(stderr)) {
        stderr +=
          '\nCheck RATTLE_ROOT. It should point to the bootstrapped rattle/ directory containing build/rattle.'
      }
      resolve(stopped ?? { ok: code === 0, code: code ?? 1, stdout: Buffer.concat(out).toString(), stderr })
    })
  }).catch((error: Error) => failure(error.message, 127))
}
