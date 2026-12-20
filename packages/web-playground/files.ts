import { $, button, dialog, esc, icon, modal } from './ui.ts'
import { projectArchive } from './archive.ts'
import type { Lesson } from '../knowledge-base/index.ts'

export function download(filename: string, blob: Blob) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

export function fileDialog(
  source: string,
  lesson: Lesson | undefined,
  load: (code: string) => void,
  hasScratch: boolean,
  reopen: () => void,
) {
  const library = !/\bfn\s+main\s*\(/.test(source.replace(/\/\/[^\n]*/g, ''))
  const name = lesson?.challenge?.name || 'my-rattle-project'
  modal(
    'Project files',
    `
    <p>Save this draft on its own or take it into a full project with build rules and proof settings.</p>
    <form id="export" class="fields">
      <label>Project name<input id="project-name" value="${esc(name)}" required maxlength="64" autocomplete="off"></label>
      <label>Project type<select id="project-type"><option value="binary">Program · src/main.rt</option><option value="library" ${library ? 'selected' : ''}>Library · src/lib.rt</option></select></label>
      ${lesson?.challenge ? '<small>Program exports include the exercise’s input CSV and boundary tests.</small>' : ''}
      <p id="file-error" role="alert" hidden></p>
      <div class="actions"><button type="button" class="secondary" id="save-source">Save .rt file</button>
      <button class="primary" id="save-project">${icon('download')}Download ZIP</button></div>
    </form>
    <h3>Open local code</h3>
    <p>Open a single .rt file in a separate scratchpad. Your lessons stay saved.</p>
    <input id="file-input" type="file" accept=".rt" hidden>
    <button class="secondary" id="import-file">Open .rt file</button>
    ${hasScratch ? '<button class="secondary" id="reopen">Resume scratchpad</button>' : ''}
    <p role="alert" id="import-error"></p>`,
  )
  const type = () => $<HTMLSelectElement>('#project-type').value === 'library'
  $('#export').onsubmit = (e) => {
    e.preventDefault()
    try {
      const name = $<HTMLInputElement>('#project-name').value.trim()
      const bytes = projectArchive(name, source, type(), lesson)
      download(name + '.zip', new Blob([bytes], { type: 'application/zip' }))
      dialog.close()
    } catch (error) {
      $('#file-error').hidden = false
      $('#file-error').textContent = (error as Error).message
    }
  }
  button('save-source').onclick = () =>
    download(type() ? 'lib.rt' : 'main.rt', new Blob([source], { type: 'text/plain;charset=utf-8' }))
  if (hasScratch)
    button('reopen').onclick = () => {
      dialog.close()
      reopen()
    }
  const input = $<HTMLInputElement>('#file-input')
  button('import-file').onclick = () => input.click()
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    input.value = ''
    const fail = (s: string) => {
      if (input.isConnected) $('#import-error').textContent = s
    }
    if (!/\.rt$/i.test(file.name) || file.size > 131072) return fail('Choose a small .rt file.')
    try {
      const code = new TextDecoder('utf-8', { fatal: true })
        .decode(await file.arrayBuffer())
        .replace(/\r\n?/g, '\n')
      if (!dialog.open || !input.isConnected) return
      if (code.includes('\0') || !code.trim() || code.length > 32768)
        return fail('Choose a text file with 1–32,768 characters.')
      const open = () => {
        dialog.close()
        load(code)
      }
      if (hasScratch) {
        modal(
          'Replace scratchpad?',
          '<p>Opening ' +
            esc(file.name) +
            ' replaces the previous scratchpad draft. Other drafts and progress will stay saved.</p><div class="actions"><button class="secondary" id="cancel-import">Cancel</button><button class="primary" id="confirm-import">Replace draft</button></div>',
        )
        button('confirm-import').onclick = open
        button('cancel-import').onclick = () => dialog.close()
      } else open()
    } catch {
      fail('Open a UTF-8 text file ending in .rt.')
    }
  }
}
