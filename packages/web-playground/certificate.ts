import { chapters, lessons } from '../knowledge-base/index.ts'
import { logo } from './art.ts'
import { download } from './files.ts'
import { $, button, esc, icon, modal, notify } from './ui.ts'

const nameKey = 'unrattle-learner-name'
const DEMO_NAME = 'Dario Amodei'

function readName(): string {
  try {
    return (localStorage.getItem(nameKey) ?? '').slice(0, 80)
  } catch {
    return ''
  }
}

function saveName(name: string) {
  try {
    localStorage.setItem(nameKey, name.slice(0, 80))
  } catch {
    /* Session only. */
  }
}

function certId(name: string, exCount: number, quizCount: number, dateStr: string): string {
  const input = `${name.trim().toLowerCase()}|${exCount}|${quizCount}|${dateStr}|unrattle-0.3.0`
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0
  }
  return `UNR-${h1.toString(16).toUpperCase().padStart(8, '0').slice(0, 4)}-${h2
    .toString(16)
    .toUpperCase()
    .padStart(8, '0')
    .slice(0, 4)}`
}

function renderCanvasPng(
  learner: string,
  exDone: number,
  exTotal: number,
  quizDone: number,
  quizTotal: number,
  dateLabel: string,
  id: string,
): Promise<Blob> {
  const W = 1800
  const H = 1260
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // Ivory paper background
  ctx.fillStyle = '#faf9f5'
  ctx.fillRect(0, 0, W, H)

  // Subtle oat inner mat
  ctx.fillStyle = '#f5f4ed'
  ctx.fillRect(54, 54, W - 108, H - 108)

  // Double hairline border
  ctx.strokeStyle = '#141413'
  ctx.lineWidth = 3
  ctx.strokeRect(54, 54, W - 108, H - 108)
  ctx.strokeStyle = '#c2c0b6'
  ctx.lineWidth = 1.5
  ctx.strokeRect(72, 72, W - 144, H - 144)

  // Corner ticks
  ctx.strokeStyle = '#141413'
  ctx.lineWidth = 2
  const ticks = [
    [54, 54],
    [W - 54, 54],
    [54, H - 54],
    [W - 54, H - 54],
  ]
  for (const [x, y] of ticks) {
    ctx.beginPath()
    ctx.moveTo(x - 14, y)
    ctx.lineTo(x + 14, y)
    ctx.moveTo(x, y - 14)
    ctx.lineTo(x, y + 14)
    ctx.stroke()
  }

  // Brand mark (scaled ribbon path)
  ctx.save()
  ctx.translate(W / 2 - 42, 138)
  ctx.scale(2.35, 2.35)
  ctx.strokeStyle = '#141413'
  ctx.lineWidth = 2.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(4, 6)
  ctx.lineTo(4, 15)
  ctx.arc(10, 15, 6, Math.PI, 0, true)
  ctx.lineTo(16, 11)
  ctx.arc(20, 11, 4, Math.PI, 0, false)
  ctx.lineTo(24, 15)
  ctx.arc(30, 15, 6, Math.PI, Math.PI * 0.42, true)
  ctx.stroke()
  ctx.fillStyle = '#141413'
  ctx.beginPath()
  ctx.arc(32, 7.5, 2.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#5e5d59'
  ctx.font = '500 22px "JetBrains Mono", monospace'
  ctx.fillText('UNRATTLE  ·  CERTIFICATE OF COMPLETION', W / 2, 262)

  ctx.fillStyle = '#141413'
  ctx.font = '500 66px "Source Serif 4", Georgia, serif'
  ctx.fillText('Congratulations!', W / 2, 360)

  ctx.fillStyle = '#5e5d59'
  ctx.font = '400 28px Inter, -apple-system, sans-serif'
  ctx.fillText('This certifies that', W / 2, 442)

  // Learner name
  ctx.fillStyle = '#141413'
  ctx.font = '600 84px "Source Serif 4", Georgia, serif'
  ctx.fillText(learner.slice(0, 42), W / 2, 560)

  // Underline rule under name
  ctx.strokeStyle = '#c2c0b6'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(W / 2 - 390, 594)
  ctx.lineTo(W / 2 + 390, 594)
  ctx.stroke()

  ctx.fillStyle = '#30302e'
  ctx.font = '400 30px "Source Serif 4", Georgia, serif'
  ctx.fillText('has completed the Unrattle self-paced course for', W / 2, 668)
  ctx.font = '600 30px Inter, -apple-system, sans-serif'
  ctx.fillText('Anthropic’s Rattle Programming Language & Contracts', W / 2, 718)

  // Stats row
  ctx.fillStyle = '#e8e6dc'
  ctx.fillRect(W / 2 - 470, 774, 940, 86)
  ctx.strokeStyle = '#dedcd1'
  ctx.lineWidth = 1.5
  ctx.strokeRect(W / 2 - 470, 774, 940, 86)
  ctx.fillStyle = '#141413'
  ctx.font = '500 21px "JetBrains Mono", monospace'
  ctx.fillText(
    `${exDone}/${exTotal} EXERCISES   ·   ${quizDone}/${quizTotal} QUIZZES   ·   NO-CODE BUILDER & CLI`,
    W / 2,
    825,
  )

  // Footer signatures — consistent Unrattle branding only
  ctx.strokeStyle = '#c2c0b6'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(220, 1020)
  ctx.lineTo(660, 1020)
  ctx.moveTo(W - 660, 1020)
  ctx.lineTo(W - 220, 1020)
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#141413'
  ctx.font = '600 28px "Source Serif 4", Georgia, serif'
  ctx.fillText('Unrattle', 440, 1000)
  ctx.fillStyle = '#5e5d59'
  ctx.font = '500 18px "JetBrains Mono", monospace'
  ctx.fillText('SELF-PACED RATTLE COURSE', 440, 1054)

  ctx.fillStyle = '#141413'
  ctx.font = '600 28px "Source Serif 4", Georgia, serif'
  ctx.fillText(dateLabel, W - 440, 1000)
  ctx.fillStyle = '#5e5d59'
  ctx.font = '500 18px "JetBrains Mono", monospace'
  ctx.fillText(`ID: ${id}`, W - 440, 1054)

  // Honest disclaimer
  ctx.fillStyle = '#87867f'
  ctx.font = '400 18px Inter, -apple-system, sans-serif'
  ctx.fillText(
    'Unrattle v0.3.0 · Self-paced learning record · Not an official Anthropic credential or formal proof verdict.',
    W / 2,
    1146,
  )

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not export certificate PNG.'))), 'image/png'),
  )
}

export function openCertificate(completedIds: string[], quizIds: string[]) {
  const exDone = completedIds.length
  const exTotal = lessons.length
  const quizDone = quizIds.length
  const quizTotal = chapters.length
  const exLeft = Math.max(0, exTotal - exDone)
  const quizLeft = Math.max(0, quizTotal - quizDone)
  const allDone = exDone >= exTotal && quizDone >= quizTotal
  let learner = readName()
  let showDemo = false

  const dateStr = new Date().toISOString().slice(0, 10)
  const dateLabel = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  function render() {
    if (!allDone) {
      const demoId = 'UNR-DEMO-LOCK'
      const body =
        `<div class="notice cert-locked-note">` +
        `<strong>Locked until you finish every exercise and quiz.</strong><br>` +
        `Progress: <strong>${exDone} / ${exTotal} exercises</strong> (${exLeft} left) · <strong>${quizDone} / ${quizTotal} quizzes</strong> (${quizLeft} left).<br>` +
        `<span class="cert-motivate">Skip the AI shortcuts — work through each problem yourself. You got this!</span>` +
        `</div>` +
        `<div class="actions cert-locked-actions">` +
        `<button type="button" class="secondary" id="cert-demo-toggle">${showDemo ? 'Hide sample' : 'View sample certificate'}</button>` +
        `</div>` +
        (showDemo
          ? `<div class="certificate-sheet cert-sample" id="certificate-sheet" aria-label="Locked sample certificate">` +
            `<div class="cert-watermark" aria-hidden="true"><span>SAMPLE ONLY · COMPLETE ALL LESSONS &amp; QUIZZES</span></div>` +
            `<div class="cert-inner">` +
            `<div class="cert-mark">${logo()}</div>` +
            `<div class="cert-kicker">Unrattle · Sample Preview</div>` +
            `<h3 class="cert-heading">Congratulations!</h3>` +
            `<p class="cert-lead">This certifies that</p>` +
            `<div class="cert-recipient">${esc(DEMO_NAME)}</div>` +
            `<p class="cert-body">has completed the Unrattle self-paced course for <strong>Anthropic’s Rattle</strong> programming language, contracts, AnTT tactics, and CLI workflow.</p>` +
            `<div class="cert-stats">${exTotal} / ${exTotal} exercises · ${quizTotal} / ${quizTotal} quizzes · No-code builder &amp; CLI</div>` +
            `<div class="cert-meta">` +
            `<div><strong>Unrattle</strong><span>Self-paced Rattle course</span></div>` +
            `<div><strong>${esc(dateLabel)}</strong><span>ID: ${demoId}</span></div>` +
            `</div>` +
            `<p class="cert-disclaimer">Sample preview only · Downloads, printing, and copying unlock once all ${exTotal} exercises and ${quizTotal} quizzes are complete.</p>` +
            `</div></div>`
          : '')

      modal('Course Certificate · Locked', body, true)
      const sheet = document.querySelector<HTMLElement>('#certificate-sheet')
      if (sheet) {
        sheet.oncontextmenu = (e) => e.preventDefault()
        sheet.oncopy = (e) => e.preventDefault()
        sheet.oncut = (e) => e.preventDefault()
        sheet.ondragstart = (e) => e.preventDefault()
      }
      button('cert-demo-toggle').onclick = () => {
        showDemo = !showDemo
        render()
      }
      return
    }

    const displayName = learner.trim() || DEMO_NAME
    const id = certId(displayName, exDone, quizDone, dateStr)
    modal(
      'Certificate of Completion',
      `<p class="notice cert-congrats"><strong>Congratulations!</strong> You finished all ${exTotal} exercises and all ${quizTotal} chapter quizzes on your own. Enter your name below to personalize, download, or print your Unrattle certificate.</p>` +
        `<div class="cert-controls">` +
        `<label>Your name on certificate<input id="cert-name" type="text" placeholder="e.g. ${DEMO_NAME}" value="${esc(learner)}" maxlength="80"></label>` +
        `</div>` +
        `<div class="certificate-sheet" id="certificate-sheet">` +
        `<div class="cert-inner">` +
        `<div class="cert-mark">${logo()}</div>` +
        `<div class="cert-kicker">Unrattle · Certificate of Completion</div>` +
        `<h3 class="cert-heading">Congratulations!</h3>` +
        `<p class="cert-lead">This certifies that</p>` +
        `<div class="cert-recipient" id="cert-recipient">${esc(displayName)}</div>` +
        `<p class="cert-body">has completed the Unrattle self-paced course for <strong>Anthropic’s Rattle</strong> programming language, contracts, AnTT tactics, and CLI workflow.</p>` +
        `<div class="cert-stats">${exDone} / ${exTotal} exercises · ${quizDone} / ${quizTotal} quizzes · No-code builder &amp; CLI</div>` +
        `<div class="cert-meta">` +
        `<div><strong>Unrattle</strong><span>Self-paced Rattle course</span></div>` +
        `<div><strong>${esc(dateLabel)}</strong><span id="cert-id">ID: ${esc(id)}</span></div>` +
        `</div>` +
        `<p class="cert-disclaimer">Unrattle v0.3.0 · Self-paced learning record · Not an official Anthropic credential or formal proof verdict.</p>` +
        `</div></div>` +
        `<div class="actions cert-actions">` +
        `<button type="button" class="secondary" id="cert-copy">${icon('copy')}Copy congrats post</button>` +
        `<button type="button" class="secondary" id="cert-print">Print / PDF</button>` +
        `<button type="button" class="primary" id="cert-download">${icon('download')}Download PNG</button>` +
        `</div>`,
      true,
    )

    const input = $<HTMLInputElement>('#cert-name')
    input.oninput = () => {
      learner = input.value
      saveName(learner)
      const shown = learner.trim() || DEMO_NAME
      const rec = document.querySelector('#cert-recipient')
      if (rec) rec.textContent = shown
      const cid = document.querySelector('#cert-id')
      if (cid) cid.textContent = 'ID: ' + certId(shown, exDone, quizDone, dateStr)
    }

    button('cert-download').onclick = async () => {
      if (completedIds.length < exTotal || quizIds.length < quizTotal) return
      const nameToUse = learner.trim()
      if (!nameToUse) {
        input.focus()
        return notify('Enter your name first to download your certificate')
      }
      const finalId = certId(nameToUse, exDone, quizDone, dateStr)
      try {
        const blob = await renderCanvasPng(nameToUse, exDone, exTotal, quizDone, quizTotal, dateLabel, finalId)
        download(`unrattle-certificate-${finalId.toLowerCase()}.png`, blob)
        notify('Downloaded certificate PNG')
      } catch {
        notify('Could not export PNG. Try Print / PDF instead.')
      }
    }

    button('cert-print').onclick = () => {
      if (completedIds.length < exTotal || quizIds.length < quizTotal) return
      if (!learner.trim()) {
        input.focus()
        return notify('Enter your name first to print your certificate')
      }
      document.body.classList.add('printing-cert')
      const cleanup = () => {
        document.body.classList.remove('printing-cert')
        window.removeEventListener('afterprint', cleanup)
      }
      window.addEventListener('afterprint', cleanup)
      window.print()
    }

    button('cert-copy').onclick = async () => {
      if (completedIds.length < exTotal || quizIds.length < quizTotal) return
      const nameToUse = learner.trim()
      const text = nameToUse
        ? `${nameToUse} completed all ${exTotal} exercises and ${quizTotal} quizzes in Unrattle for Anthropic’s Rattle language!`
        : `I just completed all ${exTotal} exercises and ${quizTotal} quizzes in Unrattle for Anthropic’s Rattle language!`
      try {
        await navigator.clipboard.writeText(text)
        notify('Copied congrats post')
      } catch {
        notify('Could not copy automatically')
      }
    }
  }

  render()
}
