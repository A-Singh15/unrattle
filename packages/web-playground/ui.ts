import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleX,
  Copy,
  Download,
  FileCode2,
  Github,
  Info,
  Keyboard,
  Lightbulb,
  Monitor,
  Play,
  RotateCcw,
  SquarePen,
  SquareTerminal,
  Terminal,
  Trash2,
  X,
} from 'lucide'

const icons = {
  arrow: ArrowRight,
  back: ArrowLeft,
  up: ArrowUp,
  out: ArrowUpRight,
  book: BookOpen,
  check: Check,
  down: ChevronDown,
  left: ChevronLeft,
  right: ChevronRight,
  pass: CircleCheck,
  error: CircleX,
  copy: Copy,
  download: Download,
  file: FileCode2,
  github: Github,
  info: Info,
  keys: Keyboard,
  bulb: Lightbulb,
  monitor: Monitor,
  play: Play,
  reset: RotateCcw,
  renew: SquarePen,
  square: SquareTerminal,
  terminal: Terminal,
  trash: Trash2,
  x: X,
}
export function icon(name: keyof typeof icons) {
  const body = icons[name]
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('')
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
    body +
    '</svg>'
  )
}
export function $<T extends HTMLElement = HTMLElement>(selector: string): T {
  const node = document.querySelector<T>(selector)
  if (!node) throw Error('Missing element ' + selector)
  return node
}
export const button = (id: string) => $<HTMLButtonElement>('#' + id)
export const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export const inline = (s: string) => esc(s).replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>')
export const number = (n: number) => String(n).padStart(2, '0')
export const dialog = $<HTMLDialogElement>('dialog')
export function modal(title: string, html: string, wide = false) {
  $('#dialog-title').textContent = title
  $('#dialog-body').innerHTML = html
  dialog.classList.toggle('reader', wide)
  if (!dialog.open) dialog.showModal()
  $('#dialog-body').scrollTop = 0
}
export function initChrome() {
  for (const node of document.querySelectorAll<HTMLElement>('[data-icon]'))
    node.outerHTML = icon(node.dataset.icon as keyof typeof icons)
  $('#close').onclick = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const b = dialog.getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      dialog.close()
  }
}
let hide = 0
export function notify(text: string) {
  $('#toast').textContent = text
  $('#toast').hidden = false
  clearTimeout(hide)
  hide = window.setTimeout(() => ($('#toast').hidden = true), 2300)
}

/** Small renderer for the local handbook's headings, prose, fenced code, tables and upstream links. */
export function markdown(source: string) {
  return source
    .trim()
    .split(/(\x60{3}[^\n]*\n[\s\S]*?\n\x60{3})/g)
    .flatMap((part, i) => (i % 2 ? [part] : part.trim().split(/\n\n+/)))
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('\x60\x60\x60'))
        return '<pre>' + esc(block.split('\n').slice(1, -1).join('\n')) + '</pre>'
      if (block.startsWith('## ')) return '<h3>' + inline(block.slice(3)) + '</h3>'
      if (block.startsWith('# ')) return '<h2>' + inline(block.slice(2)) + '</h2>'
      if (block.startsWith('|'))
        return (
          '<div class="table"><table>' +
          block
            .split('\n')
            .filter((_, i) => i !== 1)
            .map(
              (row) =>
                '<tr>' +
                row
                  .split('|')
                  .slice(1, -1)
                  .map((cell) => '<td>' + inline(cell) + '</td>')
                  .join('') +
                '</tr>',
            )
            .join('') +
          '</table></div>'
        )
      if (block.startsWith('- '))
        return block
          .split('\n')
          .map((line) => {
            const ref = line.match(/^- \[(.+)\]\((https:\/\/github.com\/anthropics\/rattle[^\s"]*)\)$/)
            return ref
              ? '<a class="ref" rel="noreferrer" target="_blank" href="' +
                  esc(ref[2]) +
                  '">' +
                  esc(ref[1]) +
                  icon('out') +
                  '</a>'
              : '<p>• ' + inline(line.slice(2)) + '</p>'
          })
          .join('')
      return '<p>' + inline(block) + '</p>'
    })
    .join('')
}
