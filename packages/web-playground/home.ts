import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import GradientASCII from '../../.cache/react-bits/GradientASCII.jsx'
import { $, button, icon } from './ui.ts'
import { plate, logo } from './art.ts'
import { catalog, chapters, examples, lessons } from '../knowledge-base/index.ts'
import inventory from '../knowledge-base/source-stats.json' with { type: 'json' }

function motion() {
  const stage = $('#screen')
  const player = createRoot($('#film'))
  const pause = button('pause')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let playing = !reduced.matches
  let visible = true
  let mounted = false
  const enabled = !!document.createElement('canvas').getContext('webgl2')
  function render() {
    const active =
      enabled && playing && visible && document.body.classList.contains('home') && !document.hidden
    pause.hidden = !enabled
    pause.innerHTML = playing
      ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : icon('play')
    pause.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation')
    if (active === mounted) return
    mounted = active
    stage.classList.remove('lit')
    if (!active) {
      player.render(null)
      return
    }
    player.render(
      createElement(
        'div',
        { className: 'projections' },
        createElement(GradientASCII, {
          shape: 'horizon',
          fontFamily: 'Jet',
          cellSize: 15,
          colors: ['#2b2824', '#6b5e4c', '#c8b38a', '#7c9082'],
          density: 0.72,
          scale: 1.04,
          gradientOpacity: 0.42,
          flow: 0.35,
          speed: 0.42,
          glow: 0.14,
          glyphOpacity: 0.52,
          dpr: 1.25,
          intro: false,
        }),
      ),
    )
    const check = () => {
      if (!mounted) return
      const canvas = stage.querySelector<HTMLCanvasElement>('.gradient-ascii-canvas')
      if (canvas?.hasAttribute('width')) stage.classList.add('lit')
      else requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  }
  pause.onclick = () => {
    playing = !playing
    render()
  }
  reduced.onchange = () => {
    playing = !reduced.matches
    render()
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    render()
  }).observe(stage)
  document.addEventListener('visibilitychange', render)
  render()
  return render
}

export function home(guide: () => void, technical: () => void, builder: () => void, tips: () => void) {
  const cards = [
    [
      '01',
      'Learn the language',
      `Read ${chapters.length} short chapters covering contracts, AnTT tactics, and Claude Code workflows.`,
      'Read the guide',
    ],
    [
      '02',
      'Try the playground',
      `Solve ${lessons.length} coding exercises. Step through each call and see exactly where a contract fails.`,
      'Open playground',
    ],
    [
      '03',
      'Build without syntax',
      `Describe a goal in plain English, generate contracts, or explore ${examples.length} worked examples.`,
      'Open Builder',
    ],
  ]
  $('#landing').innerHTML = `
    <div class="sheet">
      <section class="lead">
        <div><h1><strong>Learn Rattle</strong> by building with it.</h1>
        <p>Unrattle is a free learning platform, interactive studio and CLI for <strong>Anthropic’s Rattle</strong> language—maintained by AaronS (<code>A-Singh15</code>).</p></div>
        <div class="launch"><button id="begin" class="primary">Start learning ${icon('arrow')}</button><button id="open-builder" class="secondary">${icon('bulb')}No-code Builder</button><button id="open-cli" class="secondary">${icon('terminal')}Get the CLI</button></div>
      </section>
      <section id="screen" aria-label="Unrattle interactive title">
        <div class="still" aria-hidden="true"><div class="matrix"></div></div>
        <div id="film" aria-hidden="true"></div>
        <div class="hero-scrim" aria-hidden="true"></div>
        <div class="hero-wordmark" aria-hidden="true">
          <span class="hero-eyebrow">Anthropic’s Rattle · Interactive Studio &amp; CLI</span>
          <b class="hero-title">Unrattle</b>
          <span class="hero-rule"></span>
          <span class="hero-sub">Write contracts. Step through proofs. Build without memorizing syntax.</span>
        </div>
        <button id="pause" aria-label="Pause animation"></button>
      </section>
      <section class="path">
        <div class="section-label"><span>Get started</span><span>Free · No account required</span></div>
        <div class="tiles">${cards
          .map(
            ([id, title, desc, cta], i) => `<button class="tile" id="tile-${i}">
          <div class="plate" aria-hidden="true">${plate(i)
            .replaceAll('grid', 'tilegrid' + i)
            .replaceAll('grain', 'tilegrain' + i)}</div>
          <div class="tile-label">${id} / ${title}</div><p>${desc}</p>
          <span>${cta}${icon('arrow')}</span></button>`,
          )
          .join('')}</div>
      </section>
      <section class="inside">
        <div><h2><strong>Inside Rattle.</strong> Follow a program from source code to machine instructions.</h2>
          <div class="launch"><button id="technical" class="secondary">Read the analysis ${icon('arrow')}</button><button id="open-tips" class="secondary">Tips &amp; Claude Code ${icon('arrow')}</button></div></div>
        <div class="facts">
          <button id="find-docs"><span>Search Anthropic’s documentation</span><b>${catalog.documents.length} files</b>${icon('arrow')}</button>
          <a target="_blank" rel="noreferrer" href="${inventory.totals.source}/rattle"><span>Rattle source files</span><b>${inventory.totals.rtFiles.toLocaleString('en-US')}</b>${icon('out')}</a>
          <a target="_blank" rel="noreferrer" href="${inventory.totals.source}/antt"><span>AnTT files in the repository</span><b>${inventory.totals.anttFiles.toLocaleString('en-US')}</b>${icon('out')}</a>
          <small>Initial research release · ${catalog.commit.slice(0, 8)} · File counts exclude symlinks.</small>
        </div>
      </section>
    </div>
    <section class="end"><div class="sheet">
      <div class="brand"><span class="logo">${logo()}</span>Unrattle</div>
      <div>
        <details><summary>What is Rattle?</summary><p>Rattle is a research language from Anthropic. You write a program, state what it should do in contracts, then use the compiler and AnTT to prove those claims under stated assumptions.</p></details>
        <details><summary>What is free?</summary><p>The entire toolkit, CLI and learning material are free. The local guide works offline. If you connect an external model for generation, that provider’s own terms may apply.</p></details>
        <details><summary>Can I use it on my Mac?</summary><p>Yes. Learn, edit, scaffold projects and run supported examples on macOS. For native Rattle proofs, use the x86-64 Linux toolchain described in chapter 6.</p></details>
        <details><summary>Does the playground verify my code?</summary><p>The playground checks types and evaluates examples on specific inputs. Proving a contract for every permitted input requires a proof-enabled native build.</p></details>
        <details><summary>About &amp; maintainer</summary><p>Unrattle is maintained by <strong>Aaron S</strong> as a free learning platform, interactive studio, and CLI for Anthropic’s Rattle language.<br><br>GitHub: <a href="https://github.com/A-Singh15" target="_blank" rel="noreferrer">A-Singh15</a> · X: <a href="https://x.com/itsaaronsi" target="_blank" rel="noreferrer">@itsaaronsi</a></p></details>
        <details><summary>Is this an Anthropic product?</summary><p>No. Rattle, AnTT, and the linked upstream reference docs are created by Anthropic (<a href="https://github.com/anthropics/rattle" target="_blank" rel="noreferrer">anthropics/rattle</a>). Unrattle is an independent learning platform and CLI maintained by Aaron S (<a href="https://github.com/A-Singh15" target="_blank" rel="noreferrer">A-Singh15</a>).</p></details>
        <small>Unrattle v0.3.0 · Maintained by Aaron S (<a href="https://github.com/A-Singh15" target="_blank" rel="noreferrer">A-Singh15</a> · <a href="https://x.com/itsaaronsi" target="_blank" rel="noreferrer">@itsaaronsi</a>) · Reference language by Anthropic</small>
      </div>
    </div></section>`
  const matrix = $('.matrix')
  const symbols = '  .:+=%xX*@#'
  matrix.textContent = Array.from({ length: 58 }, (_, y) =>
    Array.from({ length: 240 }, (_, x) => symbols[Math.floor((Math.sin(x * 6.73 + y * 6.12) + 1) * 6)]).join(
      '',
    ),
  ).join('\n')
  const refresh = motion()
  function screen(home: boolean) {
    document.body.classList.toggle('home', home)
    if (home) button('playground').removeAttribute('aria-current')
    else button('playground').setAttribute('aria-current', 'page')
    refresh()
    window.scrollTo(0, 0)
    document.title = home ? 'Unrattle · Learn Rattle' : 'Unrattle · Rattle playground'
  }
  function enter() {
    if (location.hash !== '#playground') location.hash = 'playground'
    screen(false)
  }
  window.addEventListener('hashchange', () => screen(location.hash !== '#playground'))
  button('home').onclick = () => {
    if (location.hash) location.hash = ''
    screen(true)
  }
  button('tile-0').onclick = button('begin').onclick = guide
  button('quick').onclick = button('tile-1').onclick = enter
  button('tile-2').onclick = button('open-builder').onclick = builder
  button('find-docs').onclick = () => button('docs').click()
  button('open-cli').onclick = () => button('cli').click()
  button('technical').onclick = technical
  button('open-tips').onclick = tips
  screen(location.hash !== '#playground')
  return enter
}
