import { chapters, lessons } from '../knowledge-base/index.ts'
import { $, button, dialog, modal, notify } from './ui.ts'
import { download } from './files.ts'

export const storageKey = 'unrattle-practice-v1'
const format = 'unrattle.progress.v1'
export interface Progress {
  selected: number
  active: string
  completed: string[]
  quiz: string[]
  drafts: Record<string, string>
}
export function readProgress(sources: ReadonlyMap<string, string>, backup?: string): Progress {
  const state: Progress = { selected: 0, active: 'welcome', completed: [], quiz: [], drafts: {} }
  try {
    const raw = JSON.parse(backup ?? (localStorage.getItem(storageKey) || '{}'))
    if (backup !== undefined && raw?.format !== format) throw Error()
    const old = backup === undefined ? raw : raw.progress
    if (
      !Number.isInteger(old.selected) ||
      !lessons[old.selected] ||
      !sources.has(old.active) ||
      !Array.isArray(old.completed) ||
      !Array.isArray(old.quiz) ||
      !old.drafts ||
      typeof old.drafts !== 'object' ||
      Array.isArray(old.drafts)
    )
      throw Error()
    for (const [id, draft] of Object.entries(old.drafts)) {
      if (!sources.has(id) || typeof draft !== 'string' || draft.length > 32768) {
        if (backup !== undefined) throw Error()
        continue
      }
      state.drafts[id] = draft
    }
    state.selected = old.selected
    state.active = old.active
    state.completed = lessons.filter((l) => old.completed.includes(l.id)).map((l) => l.id)
    state.quiz = chapters.filter((c) => old.quiz.includes(c.id)).map((c) => c.id)
  } catch {
    if (backup !== undefined) throw Error('Choose an Unrattle progress backup with valid drafts.')
  }
  return state
}

export function attachments(state: Progress, sources: ReadonlyMap<string, string>, resume: () => void) {
  const save = () =>
    download(
      'unrattle-progress.json',
      new Blob([JSON.stringify({ format, progress: state })], { type: 'application/json' }),
    )
  button('save-progress').onclick = save
  const input = $<HTMLInputElement>('#backup')
  button('open-progress').onclick = () => input.click()
  input.onchange = async () => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > 4 * 1024 * 1024) throw Error('Choose a progress file up to 4 MiB.')
      const incoming = readProgress(sources, await file.text())
      if (!input.isConnected || !dialog.open) return
      modal(
        'Restore progress?',
        `<p>This backup has ${incoming.completed.length} completed exercises, ${incoming.quiz.length} quizzes and ${Object.keys(incoming.drafts).length} drafts.</p>
        <p>Restoring it will replace progress and drafts in this copy of Unrattle. You can save your current work first.</p>
        <button class="secondary" id="save-current">Back up current work</button>
        <div class="actions"><button class="secondary" id="keep-current">Cancel</button><button class="primary" id="restore-progress">Restore progress</button></div>`,
      )
      button('save-current').onclick = save
      button('keep-current').onclick = () => dialog.close()
      button('restore-progress').onclick = () => {
        // Keep array identities used by the curriculum.
        state.quiz.splice(0, state.quiz.length, ...incoming.quiz)
        state.completed = incoming.completed
        state.active = incoming.active
        state.selected = incoming.selected
        state.drafts = incoming.drafts
        dialog.close()
        resume()
        notify('Restored learning progress')
      }
    } catch (e) {
      if (input.isConnected)
        $('#backup-error').textContent = e instanceof Error ? e.message : 'Unable to read that backup.'
    }
  }
}
