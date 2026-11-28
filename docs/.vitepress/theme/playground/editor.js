// CodeMirror setup for the playground: Europa-aware CSS, JSON5 config and read-only output.
import { EditorState } from '@codemirror/state'
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter,
  drawSelection, dropCursor, Decoration, MatchDecorator, ViewPlugin, WidgetType, hoverTooltip
} from '@codemirror/view'
import { css } from '@codemirror/lang-css'
import { javascriptLanguage } from '@codemirror/lang-javascript'
import {
  indentOnInput, indentUnit, bracketMatching, foldGutter, foldKeymap,
  syntaxHighlighting, HighlightStyle, syntaxTree
} from '@codemirror/language'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, snippetCompletion
} from '@codemirror/autocomplete'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { setDiagnostics, lintGutter } from '@codemirror/lint'
import { tags } from '@lezer/highlight'
import { breakpoints, tokens, themePaths, lookup, summary, isColor, isResponsive } from './tokens.js'

const highlight = HighlightStyle.define([
  { tag: tags.comment, color: '#6b7394', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.definitionKeyword, tags.modifier, tags.controlKeyword], color: '#c792ea' },
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: '#82aaff' },
  { tag: [tags.className, tags.tagName, tags.labelName], color: '#ffcb6b' },
  { tag: [tags.string, tags.special(tags.string)], color: '#c3e88d' },
  { tag: [tags.number, tags.unit, tags.integer, tags.float], color: '#f78c6c' },
  { tag: [tags.color, tags.atom, tags.bool, tags.null], color: '#ff9cac' },
  { tag: [tags.special(tags.variableName), tags.variableName], color: '#f07178' },
  { tag: tags.function(tags.variableName), color: '#89ddff' },
  { tag: [tags.punctuation, tags.brace, tags.paren, tags.squareBracket, tags.separator], color: '#8892b8' },
  { tag: tags.operator, color: '#89ddff' },
])

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', color: '#d6deeb', backgroundColor: 'transparent' },
  '.cm-scroller': { fontFamily: "ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, monospace", lineHeight: '1.65', overflow: 'auto' },
  '.cm-content': { padding: '14px 0 40vh', caretColor: '#c4b5fd' },
  '.cm-line': { padding: '0 16px 0 6px' },
  '.cm-cursor': { borderLeftColor: '#c4b5fd', borderLeftWidth: '2px' },
  '.cm-gutters': { backgroundColor: '#0f1326', border: 'none', color: '#3f4767' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 4px 0 14px', minWidth: '28px' },
  '.cm-activeLine': { backgroundColor: 'rgba(130, 140, 255, 0.06)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#a5b4fc' },
  '&.cm-focused': { outline: 'none' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': { backgroundColor: 'rgba(124, 92, 255, 0.32) !important' },
  '.cm-selectionMatch': { backgroundColor: 'rgba(124, 92, 255, 0.16)' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'rgba(137, 221, 255, 0.14)', outline: '1px solid rgba(137, 221, 255, 0.35)' },
  '.cm-foldPlaceholder': { backgroundColor: '#1d2236', border: 'none', color: '#8892b8' },
  '.cm-foldGutter .cm-gutterElement': { color: '#3f4767' },
  '.cm-panels': { backgroundColor: '#11152a', color: '#d6deeb' },
  '.cm-panels input, .cm-panels button': { color: 'inherit' },
  '.cm-searchMatch': { backgroundColor: 'rgba(255, 203, 107, 0.25)' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy #ff5370', textUnderlineOffset: '4px' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy #ffcb6b', textUnderlineOffset: '4px' },
  '.cm-gutter-lint': { width: '10px' },
  '.cm-lint-marker': { width: '8px', height: '8px' },
  '.cm-tooltip': { backgroundColor: '#141933', border: '1px solid #2a3157', borderRadius: '10px', color: '#d6deeb', boxShadow: '0 18px 40px -12px rgba(0,0,0,.6)', overflow: 'hidden' },
  '.cm-tooltip-autocomplete > ul': { fontFamily: 'inherit', maxHeight: '18em' },
  '.cm-tooltip-autocomplete > ul > li': { padding: '3px 10px !important', display: 'flex', alignItems: 'center', gap: '6px' },
  '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: '#2b2f6b', color: '#fff' },
  '.cm-completionDetail': { marginLeft: 'auto', paddingLeft: '18px', color: '#7f89b5', fontStyle: 'normal', fontSize: '11px' },
  '.cm-completionMatchedText': { textDecoration: 'none', color: '#c4b5fd', fontWeight: '600' },
  '.cm-completionInfo': { padding: '10px 12px', maxWidth: '320px' },
  '.cm-tooltip-lint': { padding: '0' },
  '.cm-diagnostic': { padding: '8px 12px', borderLeft: '3px solid #ff5370', fontFamily: 'system-ui, sans-serif', fontSize: '12px' },
  // Win over the nested syntax-highlighting spans.
  '.cm-europa-directive, .cm-europa-directive *': { color: '#e879f9 !important', fontWeight: '600' },
  '.cm-europa-arg, .cm-europa-arg *': { color: '#fbbf24 !important' },
  '.cm-europa-query, .cm-europa-query *': { color: '#34d399 !important', fontWeight: '500' },
  '.cm-europa-function, .cm-europa-function *': { color: '#e879f9 !important' },
  '.cm-europa-swatch': {
    display: 'inline-block', width: '0.8em', height: '0.8em', margin: '0 4px 0 1px', verticalAlign: '-0.08em',
    borderRadius: '3px', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.25)', cursor: 'pointer'
  },
  '&.cm-scrubbing, &.cm-scrubbing *': { cursor: 'ew-resize !important', userSelect: 'none' },
  '.cm-europa-scrub': { borderBottom: '1px dashed #f78c6c', cursor: 'ew-resize' },
}, { dark: true })

// ---------------------------------------------------------------------------
// Europa directives

export const directives = [
  ['space', 'responsive spacing', '@space ${property} ${size};', 'Any CSS property (plus margin-x/y, padding-x/y) sized from theme.spacing, one media query per breakpoint.'],
  ['fontsize', 'responsive type', '@fontsize ${size};', 'Font size (and optional /line-height) from theme.typography.sizes.'],
  ['font', 'font family', '@font ${family};', 'font-family from theme.typography.families.'],
  ['color', 'colour token', '@color ${fg} ${color};', 'Targets fg, bg, fill, stroke, border… from theme.colors.'],
  ['responsive', 'media query', '@responsive ${$sm} {\n\t${}\n}', 'A media query from breakpoint names: laptop, >=tablet, mobile/tablet, $collection.'],
  ['mq', 'px media query', '@mq ${640px->} {\n\t${}\n}', 'Pixel range media query: 359px->740px, 500px->, ->800px.'],
  ['display', 'display shorthand', '@display ${flex/row};', 'display, flex-direction and flex-wrap in one: flex/column/wrap.'],
  ['column', 'grid column', '@column ${6/12};', 'Column width from theme.columns with gutters.'],
  ['grid', '12-column grid', '@grid;', 'display: grid with the configured gutters.'],
  ['order', 'flex order', '@order ${-1};', 'order, optionally per breakpoint.'],
  ['embed-responsive', 'aspect box', '@embed-responsive ${16/9};', 'A ratio box via ::before padding.'],
  ['abs100', 'cover parent', '@abs100;', 'position: absolute; top/left 0; 100% × 100%.'],
  ['iterate', 'loop over tokens', '@iterate theme.${spacing} {\n\t&.gap-$key { @space gap $key; }\n}', 'Repeat rules for every key of a config section.'],
  ['if', 'config condition', '@if theme.${path} {\n\t${}\n}', 'Emit the block when a config value is truthy.'],
  ['unpack', 'unpack a token', '@unpack theme.${path};', 'Turn a breakpoint map of properties into media rules.'],
  ['extend', 'reuse a placeholder', '@extend %${name};', 'Extend a %placeholder rule.'],
]
const directiveNames = directives.map(([name]) => name).sort((a, b) => b.length - a.length)
const spaceProperties = ['margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'margin-x', 'margin-y',
  'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'padding-x', 'padding-y',
  'gap', 'row-gap', 'column-gap', 'width', 'max-width', 'height', 'top', 'left', 'right', 'bottom',
  'border-width', 'border-radius', 'translateX', 'translateY', 'scale', 'container', 'breakout']
const colorTargets = ['fg', 'bg', 'fill', 'stroke', 'border', 'border-top', 'border-bottom', 'border-left', 'border-right']
const displays = ['flex', 'flex/row', 'flex/column', 'flex/row/wrap', 'inline-flex', 'grid', 'block', 'inline-block', 'none']

/** Breakpoints a query selects: `laptop`, `>=tablet`, `mobile/tablet`, `$sm`. */
export function selectBreakpoints(query, theme, depth = 0) {
  const { names, collections } = breakpoints(theme)
  if (depth > 4) return []
  if (query.startsWith('$')) return collections[query] ? selectBreakpoints(collections[query], theme, depth + 1) : []
  const match = /^(>=|<=|>|<)(.+)$/.exec(query)
  if (match) {
    const index = names.indexOf(match[2])
    if (index < 0) return []
    return names.filter((_, i) => ({ '>=': i >= index, '>': i > index, '<': i < index, '<=': i <= index })[match[1]])
  }
  const parts = query.split('/')
  return parts.every((part) => names.includes(part)) ? parts : []
}

// ---------------------------------------------------------------------------
// Hover cards and completion info

function element(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}

function card(title, kind, value, theme, active) {
  const { entries, names } = breakpoints(theme)
  const root = element('div', 'europa-card')
  const head = element('div', 'europa-card-head')
  head.append(element('span', 'europa-card-kind', kind), element('code', 'europa-card-title', title))
  root.append(head)
  if (isResponsive(value, names)) {
    const table = element('div', 'europa-card-table')
    for (const [name, width] of entries) {
      const raw = value[name] ?? value['*']
      const row = element('div', `europa-card-row${name === active ? ' is-active' : ''}`)
      row.append(element('span', 'europa-card-bp', name), element('span', 'europa-card-min', `≥${width}px`),
        element('code', 'europa-card-value', raw == null ? '—' : summary(raw, names)))
      table.append(row)
    }
    root.append(table)
  } else if (value !== undefined) {
    const row = element('div', 'europa-card-single')
    if (isColor(value)) {
      const swatch = element('span', 'europa-card-swatch')
      swatch.style.background = value
      row.append(swatch)
    }
    row.append(element('code', 'europa-card-value', summary(value, names)))
    root.append(row)
  } else {
    root.append(element('div', 'europa-card-missing', 'Not defined in europa.json5'))
  }
  return root
}

function queryCard(query, theme, active) {
  const { entries } = breakpoints(theme)
  const selected = selectBreakpoints(query, theme)
  const root = element('div', 'europa-card')
  const head = element('div', 'europa-card-head')
  head.append(element('span', 'europa-card-kind', 'breakpoints'), element('code', 'europa-card-title', query))
  root.append(head)
  const bar = element('div', 'europa-card-ranges')
  entries.forEach(([name, width], i) => {
    const next = entries[i + 1]?.[1]
    const chip = element('div', `europa-card-range${selected.includes(name) ? ' is-on' : ''}${name === active ? ' is-active' : ''}`)
    chip.append(element('b', null, name), element('small', null, next ? `${width}–${next - 1}px` : `${width}px+`))
    bar.append(chip)
  })
  root.append(bar)
  if (!selected.length) root.append(element('div', 'europa-card-missing', 'Matches no breakpoint'))
  return root
}

/** What the word at `pos` refers to, by its position in a directive or theme() call. */
function describe(line, column, theme) {
  const patterns = [
    [/@space!?\s+(?:[\w-]+)\s+-?([\w./-]+)/dg, (m) => ['spacing', m, lookup(theme?.spacing, m)]],
    [/@fontsize!?\s+([\w./-]+?)(?:\([\d.]+\))?(?:\/[\d.]+)?(?=[\s;])/dg, (m) => ['font size', m, lookup(theme?.typography?.sizes, m)]],
    [/@font\s+([\w./-]+)/dg, (m) => ['family', m, lookup(theme?.typography?.families, m)]],
    [/@color!?\s+[\w-]+\s+([\w./-]+)/dg, (m) => ['colour', m, lookup(theme?.colors, m)]],
    [/theme\(\s*['"]?([\w.-]+)/dg, (m) => ['theme', m, lookup(theme, m)]],
    [/(?:@responsive|@space!?\s+[\w-]+\s+\S+|@fontsize!?\s+\S+|@color!?\s+\S+\s+\S+)\s+((?:[<>]=?)?\$?[\w/]+)(?=\s*[;{])/dg, (m) => ['query', m]],
  ]
  for (const [pattern, build] of patterns) {
    for (const match of line.matchAll(pattern)) {
      const [from, to] = match.indices[1]
      if (column >= from && column <= to) return { from, to, info: build(match[1]) }
    }
  }
  return null
}

function hover(getTheme, getActive) {
  return hoverTooltip((view, pos) => {
    const line = view.state.doc.lineAt(pos)
    const theme = getTheme()
    const found = describe(line.text, pos - line.from, theme)
    if (!found) return null
    const [kind, name, value] = found.info
    return {
      pos: line.from + found.from,
      end: line.from + found.to,
      above: true,
      create: () => ({ dom: kind === 'query' ? queryCard(name, theme, getActive()) : card(name, kind, value, theme, getActive()) }),
    }
  }, { hoverTime: 220 })
}

// ---------------------------------------------------------------------------
// Completions from the live config

function completions(getTheme, getActive) {
  return (context) => {
    const theme = getTheme()
    const active = getActive()
    const { names, collections } = breakpoints(theme)
    const line = context.state.doc.lineAt(context.pos)
    const before = line.text.slice(0, context.pos - line.from)
    const options = (word, list) => ({ from: context.pos - word.length, options: list, validFor: /^[\w./$<>=-]*$/ })
    const tokenOptions = (list, kind, separator) => list.map(({ path, value }) => ({
      label: path.split('/').join(separator),
      type: isColor(value) ? 'color' : 'constant',
      detail: summary(value, names),
      swatch: isColor(value) ? value : undefined,
      info: () => card(path, kind, value, theme, active),
    }))
    const queryOptions = () => [
      ...names.map((name) => ({ label: name, type: 'keyword', detail: 'breakpoint', info: () => queryCard(name, theme, active) })),
      ...Object.keys(collections).map((name) => ({ label: name, type: 'namespace', detail: collections[name], info: () => queryCard(name, theme, active) })),
      ...names.slice(1).map((name) => ({ label: `>=${name}`, type: 'keyword', detail: 'and up', info: () => queryCard(`>=${name}`, theme, active) })),
    ].map((option, index, all) => ({ ...option, boost: all.length - index }))
    let match
    if ((match = /theme\(\s*['"]?([\w.-]*)$/.exec(before))) {
      return options(match[1], themePaths(theme).map(({ path, value }) => ({
        label: path, type: isColor(value) ? 'color' : 'property', detail: summary(value, names),
        swatch: isColor(value) ? value : undefined, info: () => card(path, 'theme', value, theme, active),
      })))
    }
    if ((match = /@([\w-]*)$/.exec(before)) && !/:\s*[^;]*$/.test(before.slice(0, match.index))) {
      return {
        from: context.pos - match[1].length - 1,
        options: directives.map(([name, detail, template, doc]) => snippetCompletion(template, { label: `@${name}`, detail, type: 'keyword', info: doc })),
        validFor: /^@[\w-]*$/,
      }
    }
    if ((match = /@space!?\s+([\w-]*)$/.exec(before))) return options(match[1], spaceProperties.map((label) => ({ label, type: 'property' })))
    if ((match = /@space!?\s+[\w-]+\s+-?([\w./-]*)$/.exec(before))) return options(match[1], tokenOptions(tokens(theme?.spacing, names), 'spacing', '/'))
    if ((match = /@fontsize!?\s+([\w./-]*)$/.exec(before))) return options(match[1], tokenOptions(tokens(theme?.typography?.sizes, names), 'font size', '/'))
    if ((match = /@font\s+([\w./-]*)$/.exec(before))) return options(match[1], tokenOptions(tokens(theme?.typography?.families, names), 'family', '/'))
    if ((match = /@color!?\s+([\w-]*)$/.exec(before))) return options(match[1], colorTargets.map((label) => ({ label, type: 'property' })))
    if ((match = /@color!?\s+[\w-]+\s+([\w./-]*)$/.exec(before))) return options(match[1], tokenOptions(tokens(theme?.colors, names, '.'), 'colour', '.'))
    if ((match = /@display\s+([\w/-]*)$/.exec(before))) return options(match[1], displays.map((label) => ({ label, type: 'enum' })))
    if ((match = /(?:@responsive|@space!?\s+[\w-]+\s+\S+|@fontsize!?\s+\S+|@color!?\s+\S+\s+\S+)\s+((?:[<>]=?)?\$?[\w/]*)$/.exec(before))) {
      return options(match[1], queryOptions())
    }
    return null
  }
}

const renderSwatch = {
  position: 20,
  render(completion) {
    if (!completion.swatch) return null
    const swatch = element('span', 'cm-europa-swatch')
    swatch.style.background = completion.swatch
    return swatch
  },
}

// ---------------------------------------------------------------------------
// Decorations: directive highlighting and inline colour swatches

const directivePattern = new RegExp(`(@(?:${directiveNames.join('|')})!?)(?=[\\s;{])([^;{]*)`, 'g')
const directiveDecorator = new MatchDecorator({
  regexp: directivePattern,
  decorate(add, from, _to, match) {
    const nameEnd = from + match[1].length
    add(from, nameEnd, Decoration.mark({ class: 'cm-europa-directive' }))
    const args = match[2]
    for (const part of args.matchAll(/\S+/g)) {
      const start = nameEnd + part.index
      const end = start + part[0].length
      const isQuery = /^(?:[<>]=?)?\$[\w/]+$|^[<>]=?\w+$/.test(part[0])
      add(start, end, Decoration.mark({ class: isQuery ? 'cm-europa-query' : 'cm-europa-arg' }))
    }
  },
})
const functionDecorator = new MatchDecorator({
  regexp: /\b(?:theme|ease)(?=\()/g,
  decoration: Decoration.mark({ class: 'cm-europa-function' }),
})

class SwatchWidget extends WidgetType {
  constructor(color) { super(); this.color = color }
  eq(other) { return other.color === this.color }
  toDOM() {
    const swatch = element('span', 'cm-europa-swatch')
    swatch.style.background = this.color
    swatch.title = 'Pick a colour'
    swatch.dataset.color = this.color
    return swatch
  }
  ignoreEvent() { return false }
}
const swatchDecorator = new MatchDecorator({
  regexp: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g,
  decorate: (add, from, _to, match) => add(from, from, Decoration.widget({ widget: new SwatchWidget(match[0]), side: -1 })),
})

const plugin = (decorator) => ViewPlugin.fromClass(class {
  constructor(view) { this.decorations = decorator.createDeco(view) }
  update(update) { this.decorations = decorator.updateDeco(update, this.decorations) }
}, { decorations: (instance) => instance.decorations })

const expandHex = (hex) => hex.length === 4 || hex.length === 5
  ? `#${[...hex.slice(1, 4)].map((c) => c + c).join('')}`
  : hex.slice(0, 7)

/** Click a swatch to pick a colour; every pick recompiles live. */
const colorPicker = EditorView.domEventHandlers({
  mousedown(event, view) {
    const swatch = event.target.closest?.('.cm-europa-swatch')
    if (!swatch || !view.contentDOM.contains(swatch)) return false
    event.preventDefault()
    let from = view.posAtDOM(swatch)
    let length = swatch.dataset.color.length
    const alpha = length === 9 ? swatch.dataset.color.slice(7) : ''
    const input = document.createElement('input')
    input.type = 'color'
    input.value = expandHex(swatch.dataset.color).toLowerCase()
    Object.assign(input.style, { position: 'fixed', left: `${event.clientX}px`, top: `${event.clientY}px`, opacity: '0', width: '1px', height: '1px' })
    document.body.append(input)
    input.addEventListener('input', () => {
      const insert = input.value + alpha
      view.dispatch({ changes: { from, to: from + length, insert }, userEvent: 'input.color' })
      length = insert.length
    })
    const done = () => input.remove()
    input.addEventListener('change', done)
    input.addEventListener('blur', done)
    input.click()
    return true
  },
})

// ---------------------------------------------------------------------------
// Alt/Option-drag a number to scrub it

const numberAt = (line, column) => {
  for (const match of line.matchAll(/-?\d*\.?\d+(?=[a-z%]*)/gi)) {
    if (column >= match.index && column <= match.index + match[0].length) return match
  }
  return null
}

const scrubber = ViewPlugin.fromClass(class {
  constructor(view) {
    this.view = view
    this.drag = null
    this.move = (event) => this.onMove(event)
    this.up = () => this.onUp()
  }
  start(event) {
    if (!event.altKey || event.button !== 0) return false
    const pos = this.view.posAtCoords({ x: event.clientX, y: event.clientY })
    if (pos == null) return false
    const line = this.view.state.doc.lineAt(pos)
    const match = numberAt(line.text, pos - line.from)
    if (!match) return false
    event.preventDefault()
    const decimals = (match[0].split('.')[1] ?? '').length
    this.drag = { x: event.clientX, from: line.from + match.index, length: match[0].length, value: parseFloat(match[0]), decimals }
    this.view.dom.classList.add('cm-scrubbing')
    window.addEventListener('pointermove', this.move)
    window.addEventListener('pointerup', this.up, { once: true })
    return true
  }
  onMove(event) {
    const drag = this.drag
    const step = drag.decimals ? 10 ** -drag.decimals : 1
    const steps = Math.round((event.clientX - drag.x) / (event.shiftKey ? 12 : 4))
    const insert = (drag.value + steps * step).toFixed(drag.decimals)
    this.view.dispatch({ changes: { from: drag.from, to: drag.from + drag.length, insert }, userEvent: 'input.scrub' })
    drag.length = insert.length
  }
  onUp() {
    window.removeEventListener('pointermove', this.move)
    this.view.dom.classList.remove('cm-scrubbing')
    this.drag = null
  }
  destroy() { this.onUp() }
}, { eventHandlers: { pointerdown(event) { return this.start(event) } } })

// ---------------------------------------------------------------------------
// The full selector of the rule around the cursor, with nesting resolved

const splitList = (selector) => {
  const parts = []
  let depth = 0, start = 0
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]
    if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === ',' && depth === 0) { parts.push(selector.slice(start, i).trim()); start = i + 1 }
  }
  parts.push(selector.slice(start).trim())
  return parts.filter(Boolean)
}

export function selectorAt(state, pos) {
  const chain = []
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name !== 'RuleSet') continue
    const block = node.getChild('Block')
    if (!block) continue
    chain.unshift(state.doc.sliceString(node.from, block.from).replace(/\/\*[\s\S]*?\*\//g, '').trim())
  }
  if (!chain.length || chain.some((s) => /^%|:root\b/.test(s))) return null
  const selector = chain.reduce((parent, selector) => {
    const children = splitList(selector)
    if (!parent) return children.join(', ')
    const scope = `:is(${parent})`
    return children.map((child) => child.includes('&') ? child.replaceAll('&', scope) : `${scope} ${child}`).join(', ')
  }, '')
  return { selector, label: chain.map((s) => s.replace(/\s+/g, ' ')).join(' › ') }
}

// ---------------------------------------------------------------------------

const json5 = javascriptLanguage.configure({ top: 'SingleExpression' })

/**
 * Create an editor. `kind` is 'css', 'config' or 'output'.
 * `getTheme` returns the resolved theme for completions and hover cards.
 */
export function createEditor({ parent, kind, doc, label, onChange, onRule, getTheme, getActive = () => '' }) {
  const readOnly = kind === 'output'
  const extensions = [
    kind === 'config' ? json5 : css(),
    indentUnit.of('  '), lineNumbers(), foldGutter(), drawSelection(), dropCursor(),
    highlightActiveLine(), highlightActiveLineGutter(), highlightSelectionMatches(), bracketMatching(),
    syntaxHighlighting(highlight), theme, EditorView.lineWrapping,
    plugin(swatchDecorator),
    keymap.of([...defaultKeymap, ...searchKeymap, ...foldKeymap]),
    EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
  ]
  if (readOnly) {
    extensions.push(EditorState.readOnly.of(true), EditorView.editable.of(false))
  } else {
    extensions.push(
      history(), indentOnInput(), closeBrackets(), lintGutter(), colorPicker, scrubber,
      keymap.of([...closeBracketsKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
      EditorView.updateListener.of((update) => { if (update.docChanged) onChange?.(update) }),
    )
  }
  if (kind === 'css') {
    extensions.push(
      plugin(directiveDecorator), plugin(functionDecorator), hover(getTheme, getActive),
      EditorView.updateListener.of((update) => {
        if (update.selectionSet || update.docChanged || update.focusChanged) {
          onRule?.(update.view.hasFocus || update.transactions.some((t) => t.isUserEvent('input.type')) ? selectorAt(update.state, update.state.selection.main.head) : null)
        }
      }),
      autocompletion({ override: [completions(getTheme, getActive)], addToOptions: [renderSwatch], icons: false, activateOnTypingDelay: 60 }),
    )
  }
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions }) })
  return {
    view,
    get text() { return view.state.doc.toString() },
    /** Replace the document, optionally keeping undo history out of it. */
    set(text) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: 'set' })
    },
    /** Squiggles for compiler diagnostics (1-based line, character column). */
    diagnose(list) {
      const doc = view.state.doc
      const diagnostics = list.filter((d) => d.line > 0 && d.line <= doc.lines).map((d) => {
        const line = doc.line(d.line)
        const chars = Array.from(line.text)
        const from = line.from + chars.slice(0, Math.max(d.column - 1, 0)).join('').length
        const rest = line.text.slice(from - line.from)
        const word = /^[^\s;{}]+/.exec(rest)?.[0] ?? ''
        return { from, to: Math.min(from + Math.max(word.length, 1), line.to), severity: d.severity, message: `${d.code}: ${d.message}`, source: 'europa' }
      })
      view.dispatch(setDiagnostics(view.state, diagnostics))
    },
    /** Select the 1-based line/column and focus. */
    reveal(line, column = 1) {
      const doc = view.state.doc
      if (line < 1 || line > doc.lines) return
      const at = doc.line(line)
      const pos = Math.min(at.from + Math.max(column - 1, 0), at.to)
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
      view.focus()
    },
    destroy() { view.destroy() },
  }
}
