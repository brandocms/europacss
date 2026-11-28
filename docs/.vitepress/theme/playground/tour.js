// A scripted tour: real edits, typed into the real editors, compiled by the real compiler.

const pause = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms)
  signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
})

async function type(view, from, text, signal, delay = 55) {
  for (const char of text) {
    view.dispatch({ changes: { from, insert: char }, selection: { anchor: from + 1 }, scrollIntoView: true, userEvent: 'input.type' })
    from += 1
    await pause(delay + Math.random() * 40, signal)
  }
}

/** Select `search` (after `after`, if given), then retype it as `replacement`. */
async function retype(editor, search, replacement, signal, after = '') {
  const view = editor.view
  const text = view.state.doc.toString()
  const from = text.indexOf(search, after ? text.indexOf(after) : 0)
  if (from < 0) return
  view.dispatch({ selection: { anchor: from, head: from + search.length }, scrollIntoView: true })
  await pause(650, signal)
  view.dispatch({ changes: { from, to: from + search.length }, selection: { anchor: from }, userEvent: 'delete' })
  await pause(120, signal)
  await type(view, from, replacement, signal)
}

export async function runTour(api, signal) {
  const { editors, caption, tab, preset, width, animateWidth } = api
  preset('aurora', { reset: true })
  width(1280)
  caption('This is the real EuropaCSS compiler: Rust, built for WebAssembly and running in this tab. It is restyling these docs live.')
  await pause(4200, signal)

  tab('config')
  caption('Design tokens live in europa.json5. Let’s change the brand colours…')
  await pause(1600, signal)
  await retype(editors.config, "'#7c3aed'", "'#0ea5e9'", signal, 'brand')
  await pause(500, signal)
  await retype(editors.config, "'#db2777'", "'#10b981'", signal, 'brand')
  caption('Every keystroke recompiles the stylesheet, typically in well under a millisecond.')
  await pause(2600, signal)

  caption('Sizes are defined per breakpoint. Make the desktop hero huge:')
  await retype(editors.config, "desktop: '104px'", "desktop: '140px'", signal, 'hero')
  await pause(2000, signal)

  caption('The same config defines the breakpoints. Watch @fontsize and @space follow the viewport.')
  await animateWidth(390, 3200, signal)
  await pause(1600, signal)
  await animateWidth(1280, 2000, signal)

  tab('css')
  caption('Write Europa at-rules next to plain CSS. Completions and hover cards come from your tokens.')
  await pause(1200, signal)
  const view = editors.css.view
  const end = view.state.doc.length
  await type(view, end, '\n.VPFeature .details {\n  @fontsize lede;\n  @color fg brand.secondary;\n}\n', signal, 45)
  await pause(1200, signal)
  caption('Put the cursor in a rule to see what it matches, like devtools.')
  view.focus()
  view.dispatch({ selection: { anchor: view.state.doc.length - 4 }, scrollIntoView: true })
  await pause(3200, signal)
  view.contentDOM.blur()

  caption('Or swap the entire design system.')
  for (const id of ['midnight', 'brutalist', 'editorial']) {
    await pause(1500, signal)
    preset(id)
    await pause(1400, signal)
  }
  await pause(1200, signal)
  preset('aurora', { reset: true })
  caption('Your turn. Edit anything: ⌥-drag numbers, click colour swatches, hover tokens, share a link.')
  await pause(5200, signal)
  caption('')
}
