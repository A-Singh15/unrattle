import {
  adviseIntent,
  COMPOSE_PRESETS,
  composeRattle,
  type ComposePresetId,
  type ScalarType,
} from '../agent/advisor.ts'
import { $, button, dialog, esc, icon, modal, notify } from './ui.ts'

const sampleQueries = [
  'Cap a percentage at 100',
  'Divide work without crashing',
  'Share data without copying',
  'Use Claude Code and tactics',
]

export function openBuilder(
  loadCode: (code: string) => void,
  initialMode: 'intent' | 'compose' = 'intent',
  initialPreset: ComposePresetId = 'clamp',
  initialQuery = '',
) {
  let mode = initialMode
  let preset: ComposePresetId = initialPreset
  let query = initialQuery
  let fnName = COMPOSE_PRESETS.find((p) => p.id === preset)?.defaultName ?? 'clamp_limit'
  let scalar: ScalarType = 'u16'
  let limit = String(COMPOSE_PRESETS.find((p) => p.id === preset)?.defaultLimit ?? 100)
  let sample = ''

  function render() {
    const body =
      '<div class="builder-tabs" role="tablist" aria-label="Builder mode">' +
      `<button type="button" role="tab" id="tab-intent" class="pill${mode === 'intent' ? ' active' : ''}" aria-selected="${mode === 'intent'}">Ask in plain English</button>` +
      `<button type="button" role="tab" id="tab-compose" class="pill${mode === 'compose' ? ' active' : ''}" aria-selected="${mode === 'compose'}">Build without code</button>` +
      '</div>' +
      (mode === 'intent' ? intentHtml() : composeHtml())

    modal('Rattle Builder · No syntax required', body, true)
    button('tab-intent').onclick = () => {
      mode = 'intent'
      render()
    }
    button('tab-compose').onclick = () => {
      mode = 'compose'
      render()
    }
    if (mode === 'intent') bindIntent()
    else bindCompose()
  }

  function intentHtml() {
    return (
      '<p>Describe what you want your program to do. Unrattle matches your goal to Rattle language constructs, proof tips, and Claude Code advice—100% offline.</p>' +
      `<input id="intent-input" type="search" aria-label="Describe what you want to build" placeholder="e.g. I want to cap a percentage at 100" value="${esc(query)}" maxlength="300">` +
      '<div class="builder-chips">' +
      sampleQueries
        .map((q, i) => `<button type="button" class="pill" id="iq-${i}">${esc(q)}</button>`)
        .join('') +
      '</div>' +
      '<div id="intent-results"></div>'
    )
  }

  function renderIntentResults() {
    const container = $('#intent-results')
    const trimmed = query.trim()
    const report = adviseIntent(trimmed || 'cap divide borrow claude', trimmed ? 4 : 3)
    if (!report.matches.length) {
      container.innerHTML =
        '<p class="notice">No exact pattern matched yet. Try one of the prompts above or switch to <strong>Build without code</strong>.</p>'
      return
    }
    container.innerHTML = report.matches
      .map(
        (m, i) =>
          `<div class="intent-card">` +
          `<div class="kicker">${m.previewable ? 'Runnable preview + native' : 'Native Rattle pattern'}</div>` +
          `<h3>${esc(m.title)}</h3>` +
          `<p>${esc(m.summary)}</p>` +
          `<div class="construct-chips">${m.constructs.map((c) => `<code>${esc(c)}</code>`).join('')}</div>` +
          `<p><strong>Why:</strong> ${esc(m.why)}<br><strong>Proof tip:</strong> ${esc(m.proofNote)}<br><strong>Claude Code:</strong> ${esc(m.claudeTip)}</p>` +
          `<pre>${esc(m.code.trimEnd())}</pre>` +
          `<div class="actions">` +
          `<a class="secondary" href="${esc(m.referenceUrl)}" target="_blank" rel="noreferrer">Reference ${icon('out')}</a>` +
          (m.composePreset
            ? `<button type="button" class="secondary" id="ic-${i}">Customize ${icon('arrow')}</button>`
            : '') +
          (m.previewable
            ? `<button type="button" class="primary" id="il-${i}">Load &amp; run ${icon('play')}</button>`
            : '') +
          `</div></div>`,
      )
      .join('')
    report.matches.forEach((m, i) => {
      if (m.composePreset) {
        button('ic-' + i).onclick = () => {
          preset = m.composePreset!
          const meta = COMPOSE_PRESETS.find((p) => p.id === preset)!
          fnName = meta.defaultName
          limit = String(meta.defaultLimit ?? 100)
          scalar = meta.defaultType
          sample = ''
          mode = 'compose'
          render()
        }
      }
      if (m.previewable) {
        button('il-' + i).onclick = () => {
          dialog.close()
          loadCode(m.code)
        }
      }
    })
  }

  function bindIntent() {
    const input = $<HTMLInputElement>('#intent-input')
    renderIntentResults()
    input.oninput = () => {
      query = input.value
      renderIntentResults()
    }
    sampleQueries.forEach((q, i) => {
      button('iq-' + i).onclick = () => {
        query = q
        input.value = q
        renderIntentResults()
      }
    })
  }

  function composeHtml() {
    const meta = COMPOSE_PRESETS.find((p) => p.id === preset)!
    const typeOptions: ScalarType[] = ['u8', 'u16', 'u32']
    if (!typeOptions.includes(scalar)) scalar = 'u16'
    return (
      '<p>Pick a goal and customize the options below. Unrattle generates valid, contract-checked Rattle code with boundary tests ready to run and trace.</p>' +
      '<div class="builder-grid">' +
      `<label>Goal<select id="b-preset">${COMPOSE_PRESETS.map(
        (p) => `<option value="${p.id}"${p.id === preset ? ' selected' : ''}>${esc(p.label)}</option>`,
      ).join('')}</select></label>` +
      `<label>Function name<input id="b-name" value="${esc(fnName)}" maxlength="32" spellcheck="false"></label>` +
      `<label>Number type<select id="b-type">${typeOptions
        .map((t) => `<option value="${t}"${t === scalar ? ' selected' : ''}>${t}</option>`)
        .join('')}</select></label>` +
      (meta.needsLimit
        ? `<label>${esc(meta.limitLabel ?? 'Limit')}<input id="b-limit" type="number" value="${esc(limit)}"></label>`
        : `<label>Sample input (optional)<input id="b-sample" type="number" placeholder="Auto" value="${esc(sample)}"></label>`) +
      '</div>' +
      '<p id="b-desc" class="kicker"></p>' +
      '<p id="b-error" role="alert"></p>' +
      '<pre id="b-preview"></pre>' +
      '<div class="actions">' +
      `<button type="button" class="secondary" id="b-copy">${icon('copy')}Copy code</button>` +
      `<button type="button" class="primary" id="b-load">${icon('play')}Load into editor &amp; run</button>` +
      '</div>'
    )
  }

  function updateComposed() {
    const meta = COMPOSE_PRESETS.find((p) => p.id === preset)!
    try {
      const result = composeRattle({
        preset,
        name: fnName,
        type: scalar,
        limit: meta.needsLimit && limit.trim() !== '' ? Number(limit) : undefined,
        sample: !meta.needsLimit && sample.trim() !== '' ? Number(sample) : undefined,
      })
      $('#b-error').textContent = ''
      $('#b-desc').textContent = result.description
      $('#b-preview').textContent = result.code.trimEnd()
      button('b-load').disabled = false
      button('b-copy').disabled = false
      return result
    } catch (e) {
      $('#b-error').textContent = e instanceof Error ? e.message : 'Check the values above.'
      $('#b-preview').textContent = ''
      button('b-load').disabled = true
      button('b-copy').disabled = true
      return undefined
    }
  }

  function bindCompose() {
    const presetSel = $<HTMLSelectElement>('#b-preset')
    const nameIn = $<HTMLInputElement>('#b-name')
    const typeSel = $<HTMLSelectElement>('#b-type')
    const limitIn = document.querySelector<HTMLInputElement>('#b-limit')
    const sampleIn = document.querySelector<HTMLInputElement>('#b-sample')
    presetSel.onchange = () => {
      preset = presetSel.value as ComposePresetId
      const meta = COMPOSE_PRESETS.find((p) => p.id === preset)!
      fnName = meta.defaultName
      scalar = meta.defaultType
      limit = String(meta.defaultLimit ?? 100)
      sample = ''
      render()
    }
    nameIn.oninput = () => {
      fnName = nameIn.value
      updateComposed()
    }
    typeSel.onchange = () => {
      scalar = typeSel.value as ScalarType
      updateComposed()
    }
    if (limitIn)
      limitIn.oninput = () => {
        limit = limitIn.value
        updateComposed()
      }
    if (sampleIn)
      sampleIn.oninput = () => {
        sample = sampleIn.value
        updateComposed()
      }
    button('b-copy').onclick = async () => {
      const current = updateComposed()
      if (!current) return
      try {
        await navigator.clipboard.writeText(current.code)
        notify('Copied generated Rattle code')
      } catch {
        notify('Select the preview text to copy')
      }
    }
    button('b-load').onclick = () => {
      const current = updateComposed()
      if (!current) return
      dialog.close()
      loadCode(current.code)
    }
    updateComposed()
  }

  render()
}
