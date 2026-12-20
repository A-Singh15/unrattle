import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

export interface Verdict {
  ok: boolean
  diagnostics: string
}

export function verifierPath() {
  const path = process.env.UNRATTLE_VERIFY
  if (!path || !isAbsolute(path)) {
    throw new Error(
      'Native verification is disabled. Set UNRATTLE_VERIFY to an absolute path to an isolated, proof-enabled verifier.',
    )
  }
  return path
}

/** The executable owns isolation. Never run generated code in the user's project. */
export async function verify(source: string): Promise<Verdict> {
  const path = verifierPath()
  if (
    !source.trim() ||
    source.length > 32768 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(source)
  ) {
    return { ok: false, diagnostics: 'Send a single plain UTF-8 .rt file of up to 32768 characters.' }
  }
  // Conservative early rejection. Only the wrapper's fixed build rules can enforce proof settings.
  if (/\b(?:unproved(?:_tests)?|axioms?|extern|dialect)\b|\bproved\s*=\s*false/i.test(source)) {
    return {
      ok: false,
      diagnostics: 'Use plain Rattle without foreign code, axioms, dialect switches or proof overrides.',
    }
  }

  const timeout = Number(process.env.UNRATTLE_VERIFY_TIMEOUT_MS ?? 120000)
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 900000) {
    throw new Error('UNRATTLE_VERIFY_TIMEOUT_MS must be 1–900000 milliseconds.')
  }

  return new Promise((resolve, reject) => {
    const { PATH, HOME, UNRATTLE_VERIFY_IMAGE } = process.env
    const child = spawn(path, [], {
      shell: false,
      env: { PATH, HOME, UNRATTLE_VERIFY_IMAGE },
      detached: process.platform !== 'win32',
    })
    let output = ''
    let failed = false
    const stop = (reason: string) => {
      if (failed) return
      failed = true
      clearTimeout(timer)
      if (child.pid) {
        try {
          if (process.platform === 'win32') child.kill('SIGKILL')
          else process.kill(-child.pid, 'SIGKILL')
        } catch {
          /* The process may already have exited. */
        }
      }
      child.stdin.destroy()
      child.stdout.destroy()
      child.stderr.destroy()
      reject(new Error(reason))
    }
    const timer = setTimeout(() => stop('Native verifier timed out.'), timeout)
    child.on('error', () => stop('Could not launch UNRATTLE_VERIFY. Check the path and permissions.'))
    child.stdin.on('error', () => stop('The verifier closed its input before receiving the source.'))
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8')
      stream.on('data', (data: string) => {
        output += data
        if (output.length > 131072) stop('Native verifier output limit exceeded.')
      })
      stream.on('error', () => stop('Could not read verifier diagnostics.'))
    }
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (failed) return
      if (signal) return reject(new Error('Native verifier stopped unexpectedly.'))
      const diagnostics = stripVTControlCharacters(output).trim().slice(-8192)
      resolve({
        ok: code === 0,
        diagnostics: diagnostics || (code === 0 ? 'Proof build passed.' : 'Proof build failed.'),
      })
    })
    child.stdin.end(source)
  })
}
