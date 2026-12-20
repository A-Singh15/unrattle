import {
  EditorView,
  Decoration,
  type DecorationSet,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
} from '@codemirror/view'
import { EditorState, StateEffect, StateField } from '@codemirror/state'
import { defaultKeymap, historyKeymap, history, indentWithTab } from '@codemirror/commands'
import {
  StreamLanguage,
  HighlightStyle,
  syntaxHighlighting,
  bracketMatching,
  indentUnit,
} from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { setDiagnostics } from '@codemirror/lint'
import type { Diagnostic } from '../core/preview.ts'

const rattle = StreamLanguage.define({
  name: 'rattle',
  token(stream) {
    if (stream.eatSpace()) return null
    if (stream.match('//')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match(/^#!?\[[^\]]*\]/)) return 'meta'
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return 'string'
    if (
      stream.match(
        /^(pub|fn|let|mut|requires|ensures|if|else|return|use|mod|struct|enum|ghost|impl|for|match|trait|as|where|unsafe|type|in)\b/,
      )
    )
      return 'keyword'
    if (stream.match(/^(?:u8|u16|u32|u64|usize|i8|i16|i32|i64|bool|str|String|Self)\b/)) return 'typeName'
    if (stream.match(/^\d+/)) return 'number'
    if (stream.match(/^\w+!/)) return 'macroName'
    if (stream.match(/^\w+(?=\()/)) return 'function(variableName)'
    if (stream.match(/^(true|false|result|self)\b/)) return 'atom'
    if (stream.match(/^\w+/)) return 'variableName'
    stream.next()
    return null
  },
  languageData: { commentTokens: { line: '//' }, closeBrackets: { brackets: ['(', '[', '{', '"'] } },
})

const colors = HighlightStyle.define([
  { tag: tags.comment, color: '#87867f', fontStyle: 'italic' },
  { tag: tags.meta, color: '#5e5d59' },
  { tag: tags.keyword, color: '#141413', fontWeight: '600' },
  { tag: [tags.typeName, tags.string], color: '#5e5d59' },
  { tag: [tags.function(tags.variableName), tags.macroName], color: '#30302e', fontWeight: '500' },
  { tag: [tags.number, tags.atom], color: '#262624' },
])

export function createEditor(parent: HTMLElement, doc: string, onEdit: () => void, run: () => void) {
  const traceLine = StateEffect.define<number>()
  const traced = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(value, tr) {
      if (tr.docChanged) return Decoration.none
      for (const effect of tr.effects)
        if (effect.is(traceLine)) {
          return effect.value
            ? Decoration.set([
                Decoration.line({ class: 'traced-line' }).range(tr.state.doc.line(effect.value).from),
              ])
            : Decoration.none
        }
      return value
    },
    provide: (field) => EditorView.decorations.from(field),
  })
  const extensions = [
    traced,
    rattle,
    syntaxHighlighting(colors),
    history(),
    lineNumbers(),
    drawSelection(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    bracketMatching(),
    indentUnit.of('    '),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': 'Rattle source code', spellcheck: 'false' }),
    EditorState.tabSize.of(4),
    keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          run()
          return true
        },
      },
      indentWithTab,
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) onEdit()
      if (update.selectionSet || update.docChanged) {
        const pos = update.state.selection.main.head
        const line = update.state.doc.lineAt(pos)
        document.querySelector('#cursor')!.textContent =
          'Ln ' + line.number + ', Col ' + (1 + pos - line.from)
      }
    }),
  ]
  const view = new EditorView({ parent, doc, extensions })
  return {
    source: () => view.state.doc.toString(),
    set: (doc: string) => {
      view.setState(EditorState.create({ doc, extensions }))
      document.querySelector('#cursor')!.textContent = 'Ln 1, Col 1'
      view.scrollDOM.scrollTop = 0
    },
    insert: (text: string) => {
      view.dispatch(view.state.replaceSelection(text))
      view.focus()
    },
    focus: (n?: number) => {
      if (n)
        view.dispatch({
          selection: { anchor: view.state.doc.line(Math.min(n, view.state.doc.lines)).from },
          scrollIntoView: true,
        })
      view.focus()
    },
    highlight: (line: number) => {
      if (!line) {
        if (view.state.field(traced).size) view.dispatch({ effects: traceLine.of(0) })
        return
      }
      const l = view.state.doc.line(Math.min(line, view.state.doc.lines))
      view.dispatch({ effects: [traceLine.of(l.number), EditorView.scrollIntoView(l.from, { y: 'center' })] })
    },
    mark: (errors: Diagnostic[]) => {
      view.dispatch(
        setDiagnostics(
          view.state,
          errors.map((d) => {
            const l = view.state.doc.line(Math.min(view.state.doc.lines, d.line))
            const from = Math.min(l.to, l.from + Math.max(0, d.column - 1))
            return {
              from,
              to: Math.min(l.to, from + 1),
              severity: 'error',
              message: d.message + ' ' + d.hint,
            }
          }),
        ),
      )
    },
  }
}
