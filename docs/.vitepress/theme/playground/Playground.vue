<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { withBase } from 'vitepress'
import { presets } from './presets/index.js'

const pages = [
  { label: 'Home', path: '/' },
  { label: 'Getting started', path: '/guide/getting-started' },
  { label: 'Configuration', path: '/guide/configuration' },
  { label: '@space reference', path: '/reference/space' },
]
const devices = [
  { id: 'fit', label: 'Fit', icon: 'fit' },
  { id: 390, label: 'Phone', icon: 'phone' },
  { id: 768, label: 'Tablet', icon: 'tablet' },
  { id: 1100, label: 'Laptop', icon: 'laptop' },
  { id: 1440, label: 'Desktop', icon: 'desktop' },
]
const targetOptions = [
  { label: 'defaults', value: [] },
  { label: 'Chrome 100', value: ['chrome 100'] },
  { label: 'Safari 13', value: ['safari 13'] },
  { label: 'Last 2 versions', value: ['last 2 versions'] },
]
const RULER_MAX = 1600
const STORAGE = 'europa-playground:v1'

// --- state -----------------------------------------------------------------
const loading = reactive({ progress: 0, received: 0, error: '' })
const ready = ref(false)
const compiler = shallowRef(null)
const tab = ref('css')
const presetId = ref('aurora')
const edits = reactive({}) // presetId -> { css, config }
const page = ref('/')
const device = ref('fit')
const customWidth = ref(null)
const available = reactive({ width: 800, height: 600 })
const status = reactive({ ok: true, ms: 0, bytes: 0, rules: 0, error: null })
const timings = ref([])
const theme = shallowRef(null) // resolved theme for completions/ruler
const caption = ref('')
const touring = ref(false)
const comparing = ref(false)
const toast = ref('')
const minify = ref(false)
const targets = ref(0)
const pulse = ref(0)
const compiles = ref(0)
const version = ref('')
const notices = ref('')
const inspected = reactive({ selector: '', label: '', count: 0 })

const viewport = ref(null)
const deviceBox = ref(null)
const frame = ref(null)
const hosts = { css: ref(null), config: ref(null), output: ref(null) }
const cssHost = hosts.css
const configHost = hosts.config
const outputHost = hosts.output
const editors = {}
let lastCss = ''
let resolvedSource = null
let tourAbort = null
let errorTimer = null
let saveTimer = null
let scheduled = false
let resizeObserver = null

const preset = computed(() => presets.find((p) => p.id === presetId.value) ?? presets[0])
const frameWidth = computed(() => Math.round(customWidth.value ?? (device.value === 'fit' ? available.width : device.value)))
const scale = computed(() => Math.min(1, available.width / frameWidth.value))
const breakpointList = computed(() => {
  const entries = Object.entries(theme.value?.breakpoints ?? {}).map(([name, w]) => [name, parseFloat(w) || 0]).sort((a, b) => a[1] - b[1])
  return entries.map(([name, from], i) => ({ name, from, to: entries[i + 1]?.[1] ?? Infinity }))
})
const activeBreakpoint = computed(() => [...breakpointList.value].reverse().find((b) => frameWidth.value >= b.from)?.name ?? '')
const swatches = computed(() => {
  const out = []
  const walk = (value, path) => {
    if (typeof value === 'string') { if (typeof CSS !== 'undefined' && CSS.supports('color', value)) out.push({ path, value }) }
    else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k)
  }
  walk(theme.value?.colors, '')
  return out.slice(0, 24)
})
const sparkline = computed(() => {
  const list = timings.value
  if (list.length < 2) return ''
  const max = Math.max(...list, 1)
  return list.map((t, i) => `${(i / (list.length - 1)) * 64},${16 - (t / max) * 14}`).join(' ')
})
const dirty = computed(() => {
  const e = edits[presetId.value]
  return { css: !!e && e.css !== preset.value.css, config: !!e && e.config !== preset.value.config }
})
const errorLocation = computed(() => {
  const e = status.error
  if (!e) return ''
  return `${e.filename ?? ''}${e.line ? `:${e.line}:${e.column}` : ''}`
})

// --- compile ---------------------------------------------------------------
function schedule() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => { scheduled = false; compile() })
}

function compile() {
  const europa = compiler.value
  if (!europa) return
  const css = editors.css.text
  const config = editors.config.text
  const start = performance.now()
  const result = europa.compile({ source: css, config, filename: 'theme.css', minify: minify.value, browsers: targetOptions[targets.value].value })
  const ms = performance.now() - start
  compiles.value += 1
  timings.value = [...timings.value.slice(-39), ms]
  if (config !== resolvedSource) {
    const resolved = europa.resolveConfig(config)
    if (resolved.config) theme.value = resolved.config.theme
    resolvedSource = config
  }

  if (result.error) {
    // Keep the last good stylesheet while typing; surface the error once it persists.
    clearTimeout(errorTimer)
    errorTimer = setTimeout(() => showError(result.error), touring.value ? 1200 : 450)
    return
  }
  clearTimeout(errorTimer)
  status.ok = true
  status.error = null
  status.ms = ms
  status.bytes = new Blob([result.css]).size
  status.rules = (result.css.match(/\{/g) ?? []).length
  editors.css.diagnose(result.warnings.map((w) => ({ ...w, severity: 'warning' })))
  editors.config.diagnose([])
  lastCss = result.css
  apply()
  if (tab.value === 'output') editors.output.set(result.css)
  pulse.value += 1
  if (pulse.value > 1) {
    // Restart the glow animation on the frame for every live update.
    const box = deviceBox.value
    box.classList.remove('is-pulse')
    void box.offsetWidth
    box.classList.add('is-pulse')
  }
  save()
}

function showError(error) {
  status.ok = false
  status.error = error
  const target = error.filename === 'europa.json5' ? editors.config : editors.css
  const other = target === editors.css ? editors.config : editors.css
  target.diagnose([{ ...error, severity: 'error' }])
  other.diagnose([])
}

function revealError() {
  const e = status.error
  if (!e) return
  const name = e.filename === 'europa.json5' ? 'config' : 'css'
  tab.value = name
  nextTick(() => editors[name].reveal(e.line || 1, e.column || 1))
}

// --- frame -----------------------------------------------------------------
function frameDocument() {
  try { return frame.value?.contentDocument } catch { return null }
}

function apply() {
  const doc = frameDocument()
  if (!doc?.body) return
  let style = doc.getElementById('europa-playground')
  if (!style) {
    style = doc.createElement('style')
    style.id = 'europa-playground'
  }
  // Appending to <body> keeps it after VitePress's own <head> styles in cascade order.
  if (style.parentNode !== doc.body || style !== doc.body.lastElementChild) doc.body.append(style)
  style.media = comparing.value ? 'not all' : 'all'
  if (style.textContent !== lastCss) style.textContent = lastCss
}

/** Outline the elements matched by the rule around the cursor, like devtools. */
function inspect(rule) {
  const doc = frameDocument()
  const selector = rule?.selector ?? ''
  const changed = selector !== inspected.selector
  inspected.selector = selector
  inspected.label = rule?.label ?? ''
  inspected.count = 0
  if (!doc?.body) return
  for (const node of doc.querySelectorAll('[data-europa-inspect]')) node.removeAttribute('data-europa-inspect')
  if (!selector) return
  let style = doc.getElementById('europa-playground-inspect')
  if (!style) {
    style = doc.createElement('style')
    style.id = 'europa-playground-inspect'
    style.textContent = '[data-europa-inspect] { outline: 2px solid rgba(167, 139, 250, 0.95) !important; outline-offset: 2px !important; box-shadow: 0 0 0 6px rgba(167, 139, 250, 0.16) !important; }'
    doc.head.append(style)
  }
  try {
    const nodes = [...doc.querySelectorAll(selector)].slice(0, 300)
    for (const node of nodes) node.setAttribute('data-europa-inspect', '')
    inspected.count = nodes.length
    if (changed) nodes.find((node) => node.getBoundingClientRect().height > 0)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  } catch {
    inspected.count = -1
  }
}

function onFrameLoad() {
  const doc = frameDocument()
  if (!doc) return
  // Keep the frame on the docs: never nest the playground inside itself.
  doc.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]')
    if (link && /playground/.test(link.getAttribute('href'))) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, true)
  if (/playground/.test(frame.value.contentWindow.location.pathname)) {
    frame.value.contentWindow.location.replace(withBase('/'))
    return
  }
  apply()
  // VitePress injects styles as it navigates; keep ours last.
  new MutationObserver(() => apply()).observe(doc.head, { childList: true })
}

watch(page, (path) => { if (frame.value) frame.value.src = withBase(path) })
watch(comparing, apply)
watch([minify, targets], () => schedule())

function setDevice(id) {
  customWidth.value = null
  device.value = id
}

function setWidth(px) {
  customWidth.value = Math.max(320, Math.min(RULER_MAX, Math.round(px)))
}

function animateWidth(to, duration, signal) {
  const from = frameWidth.value
  const start = performance.now()
  return new Promise((resolve, reject) => {
    const step = (now) => {
      if (signal?.aborted) return reject(signal.reason)
      const t = Math.min(1, (now - start) / duration)
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      setWidth(from + (to - from) * eased)
      if (t < 1) requestAnimationFrame(step)
      else resolve()
    }
    requestAnimationFrame(step)
  })
}

function rulerPointer(event) {
  const bar = event.currentTarget
  const move = (e) => {
    const rect = bar.getBoundingClientRect()
    setWidth(((e.clientX - rect.left) / rect.width) * RULER_MAX)
  }
  move(event)
  bar.setPointerCapture(event.pointerId)
  bar.onpointermove = move
  bar.onpointerup = () => { bar.onpointermove = null }
}

function handlePointer(event) {
  const handle = event.currentTarget
  const rect = viewport.value.getBoundingClientRect()
  const center = rect.left + rect.width / 2
  frame.value.style.pointerEvents = 'none'
  handle.setPointerCapture(event.pointerId)
  handle.onpointermove = (e) => setWidth(Math.min(available.width, Math.abs(e.clientX - center) * 2))
  handle.onpointerup = () => {
    handle.onpointermove = null
    frame.value.style.pointerEvents = ''
  }
}

const rulerLeft = (px) => `${(Math.min(px, RULER_MAX) / RULER_MAX) * 100}%`

// --- presets, persistence, sharing ------------------------------------------
function selectPreset(id, { reset = false } = {}) {
  if (reset) delete edits[id]
  presetId.value = id
  const source = edits[id] ?? presets.find((p) => p.id === id)
  editors.css.set(source.css)
  editors.config.set(source.config)
}

function resetPreset() {
  selectPreset(presetId.value, { reset: true })
}

function save() {
  edits[presetId.value] = { css: editors.css.text, config: editors.config.text }
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORAGE, JSON.stringify({ preset: presetId.value, edits })) } catch {}
  }, 400)
}

async function share() {
  const { encodeState } = await import('./share.js')
  const code = await encodeState({ p: presetId.value, css: editors.css.text, config: editors.config.text, w: customWidth.value ?? device.value })
  const url = `${location.origin}${location.pathname}#code=${code}`
  history.replaceState(null, '', url)
  try {
    await navigator.clipboard.writeText(url)
    flash('Link copied to the clipboard')
  } catch {
    flash('Link is in the address bar')
  }
}

async function download() {
  const blob = new Blob([lastCss], { type: 'text/css' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'europa.css'
  link.click()
  URL.revokeObjectURL(link.href)
}

function flash(message) {
  toast.value = message
  setTimeout(() => { if (toast.value === message) toast.value = '' }, 2200)
}

function jumpToToken(path) {
  tab.value = 'config'
  const key = path.split('.').pop()
  nextTick(() => {
    const text = editors.config.text
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const match = new RegExp(`(^|[\\s{,])['"]?${escaped}['"]?\\s*:`, 'm').exec(text)
    if (!match) return
    const pos = match.index + match[1].length
    const line = editors.config.view.state.doc.lineAt(pos)
    editors.config.reveal(line.number, pos - line.from + 1)
  })
}

// --- tour --------------------------------------------------------------------
async function toggleTour() {
  if (tourAbort) return stopTour()
  const { runTour } = await import('./tour.js')
  tourAbort = new AbortController()
  touring.value = true
  try {
    await runTour({
      editors,
      caption: (text) => { caption.value = text },
      tab: (name) => { tab.value = name },
      preset: selectPreset,
      width: setWidth,
      animateWidth,
    }, tourAbort.signal)
  } catch (error) {
    if (error?.name !== 'AbortError' && error !== tourAbort?.signal.reason) console.error(error)
  } finally {
    tourAbort = null
    touring.value = false
    caption.value = ''
  }
}

function stopTour() {
  tourAbort?.abort(new DOMException('Tour stopped', 'AbortError'))
}

function userInterrupt(event) {
  // The Tour/Stop button handles its own clicks.
  if (touring.value && event.isTrusted && !event.target.closest?.('.ep-tour')) stopTour()
}

watch(tab, (name) => {
  if (name === 'output' && editors.output) editors.output.set(lastCss)
  nextTick(() => editors[name]?.view.requestMeasure())
})

// --- lifecycle ---------------------------------------------------------------
onMounted(async () => {
  resizeObserver = new ResizeObserver(([entry]) => {
    available.width = Math.max(240, entry.contentRect.width - 32)
    available.height = Math.max(200, entry.contentRect.height - 32)
  })
  resizeObserver.observe(viewport.value)

  let initial = { preset: 'aurora', css: null, config: null, width: null }
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE) ?? 'null')
    if (stored?.edits) Object.assign(edits, stored.edits)
    if (stored?.preset && presets.some((p) => p.id === stored.preset)) initial.preset = stored.preset
  } catch {}
  const code = /#code=([\w-]+)/.exec(location.hash)?.[1]
  if (code) {
    try {
      const { decodeState } = await import('./share.js')
      const shared = await decodeState(code)
      initial = { preset: presets.some((p) => p.id === shared.p) ? shared.p : 'aurora', css: shared.css, config: shared.config, width: shared.w }
      edits[initial.preset] = { css: shared.css, config: shared.config }
    } catch { flash('That share link could not be read') }
  }
  presetId.value = initial.preset
  if (typeof initial.width === 'number') customWidth.value = initial.width
  else if (initial.width) device.value = initial.width

  const [{ createEditor }, { loadCompiler, noticesUrl }] = await Promise.all([import('./editor.js'), import('./compiler.js')])
  notices.value = noticesUrl
  const source = edits[initial.preset] ?? preset.value
  const getTheme = () => theme.value
  const getActive = () => activeBreakpoint.value
  editors.css = createEditor({ parent: cssHost.value, kind: 'css', doc: source.css, label: 'Europa CSS', onChange: schedule, onRule: inspect, getTheme, getActive })
  editors.config = createEditor({ parent: configHost.value, kind: 'config', doc: source.config, label: 'europa.json5', onChange: schedule, getTheme })
  editors.output = createEditor({ parent: outputHost.value, kind: 'output', doc: '', label: 'Compiled CSS' })

  try {
    compiler.value = await loadCompiler((progress, received) => {
      loading.progress = progress
      loading.received = received
    })
    version.value = compiler.value.version
    compile()
    ready.value = true
    if (new URLSearchParams(location.search).has('tour')) setTimeout(toggleTour, 600)
  } catch (error) {
    loading.error = error.message
  }
})

onBeforeUnmount(() => {
  stopTour()
  resizeObserver?.disconnect()
  for (const editor of Object.values(editors)) editor.destroy()
})

const kb = (bytes) => bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} kB`
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`
</script>

<template>
  <div class="ep" :class="{ 'is-ready': ready, 'is-touring': touring }">
    <!-- Stage: the docs, restyled -->
    <section class="ep-stage">
      <div class="ep-toolbar">
        <label class="ep-select">
          <span class="ep-select-icon" aria-hidden="true">
            <svg viewBox="0 0 16 16"><path d="M2 3.5h12M2 8h12M2 12.5h7" /></svg>
          </span>
          <select v-model="page" aria-label="Page in the frame">
            <option v-for="p in pages" :key="p.path" :value="p.path">{{ p.label }}</option>
          </select>
        </label>
        <div class="ep-devices" role="group" aria-label="Frame width">
          <button v-for="d in devices" :key="d.id" type="button" :title="d.label"
            :class="{ 'is-on': customWidth == null && device === d.id }" @click="setDevice(d.id)">
            <svg v-if="d.icon === 'fit'" viewBox="0 0 16 16"><path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3" /></svg>
            <svg v-else-if="d.icon === 'phone'" viewBox="0 0 16 16"><rect x="4.5" y="1.5" width="7" height="13" rx="1.5" /><path d="M7 12.5h2" /></svg>
            <svg v-else-if="d.icon === 'tablet'" viewBox="0 0 16 16"><rect x="2.5" y="1.5" width="11" height="13" rx="1.5" /><path d="M7 12.5h2" /></svg>
            <svg v-else-if="d.icon === 'laptop'" viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="7.5" rx="1" /><path d="M1 13h14" /></svg>
            <svg v-else viewBox="0 0 16 16"><rect x="1.5" y="2" width="13" height="9" rx="1" /><path d="M6 14h4M8 11v3" /></svg>
          </button>
        </div>
        <div class="ep-width">
          <b>{{ frameWidth }}</b><span>px</span>
          <span v-if="scale < 1" class="ep-scale">{{ Math.round(scale * 100) }}%</span>
          <span v-if="activeBreakpoint" class="ep-breakpoint" :key="activeBreakpoint"><span class="ep-dot" />{{ activeBreakpoint }}</span>
        </div>
        <Transition name="ep-inspect">
        <div v-if="inspected.selector" class="ep-inspect" :class="{ 'is-empty': inspected.count <= 0 }">
          <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" /><path d="M8 1v3M8 12v3M1 8h3M12 8h3" /></svg>
          <code>{{ inspected.label }}</code>
          <b>{{ inspected.count < 0 ? 'not a browser selector' : `${inspected.count} ${inspected.count === 1 ? 'element' : 'elements'}` }}</b>
        </div>
      </Transition>
        <button type="button" class="ep-compare" :class="{ 'is-on': comparing }"
          @pointerdown="comparing = true" @pointerup="comparing = false" @pointerleave="comparing = false"
          title="Hold to see the docs without your stylesheet">
          <svg viewBox="0 0 16 16"><path d="M8 1.5v13M3 4.5h3v7H3zM10 4.5h3v7h-3z" /></svg>
          <span>Hold to compare</span>
        </button>
      </div>

      <div class="ep-ruler" @pointerdown="rulerPointer" title="Drag to resize the frame">
        <div v-for="(b, i) in breakpointList" :key="b.name" class="ep-ruler-segment"
          :class="[`is-${i % 4}`, { 'is-active': b.name === activeBreakpoint }]"
          :style="{ left: rulerLeft(b.from), width: `calc(${rulerLeft(b.to)} - ${rulerLeft(b.from)})` }">
          <span>{{ b.name }}</span><small>{{ b.from }}</small>
        </div>
        <div class="ep-ruler-marker" :style="{ left: rulerLeft(frameWidth) }"><span>{{ frameWidth }}</span></div>
      </div>

      <div ref="viewport" class="ep-viewport">
        <div ref="deviceBox" class="ep-device"
          :style="{ width: `${frameWidth * scale}px`, height: `${available.height}px` }">
          <iframe ref="frame" :src="withBase('/')" title="EuropaCSS docs, styled by the playground" @load="onFrameLoad"
            :style="{ width: `${frameWidth}px`, height: `${available.height / scale}px`, transform: `scale(${scale})` }" />
          <div class="ep-handle" @pointerdown="handlePointer" title="Drag to resize"><i /></div>
        </div>
        <Transition name="ep-caption">
          <div v-if="caption" :key="caption" class="ep-caption">{{ caption }}</div>
        </Transition>
      </div>
    </section>

    <!-- Workbench: editors -->
    <section class="ep-workbench" @pointerdown.capture="userInterrupt" @keydown.capture="userInterrupt">
      <div class="ep-presets">
        <span class="ep-presets-label">Design system</span>
        <button v-for="p in presets" :key="p.id" type="button" class="ep-preset" :class="{ 'is-on': presetId === p.id }"
          @click="selectPreset(p.id)">
          <span class="ep-preset-dots"><i v-for="c in p.dots" :key="c" :style="{ background: c }" /></span>
          {{ p.name }}
        </button>
        <span class="ep-spacer" />
        <button type="button" class="ep-tour" :class="{ 'is-on': touring }" @click="toggleTour">
          <svg v-if="!touring" viewBox="0 0 16 16"><path d="M5 3.2v9.6L12.5 8z" /></svg>
          <svg v-else viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" rx="1" /></svg>
          {{ touring ? 'Stop' : 'Tour' }}
        </button>
      </div>

      <div class="ep-tabs" role="tablist">
        <button type="button" role="tab" :aria-selected="tab === 'css'" :class="{ 'is-on': tab === 'css' }" @click="tab = 'css'">
          <span class="ep-file ep-file-css">#</span>theme.css<i v-if="dirty.css" class="ep-dirty" />
        </button>
        <button type="button" role="tab" :aria-selected="tab === 'config'" :class="{ 'is-on': tab === 'config' }" @click="tab = 'config'">
          <span class="ep-file ep-file-json">{}</span>europa.json5<i v-if="dirty.config" class="ep-dirty" />
        </button>
        <button type="button" role="tab" :aria-selected="tab === 'output'" :class="{ 'is-on': tab === 'output' }" @click="tab = 'output'">
          <span class="ep-file ep-file-out">→</span>output.css
        </button>
        <span class="ep-spacer" />
        <button type="button" class="ep-icon" title="Reset this design system" @click="resetPreset">
          <svg viewBox="0 0 16 16"><path d="M2.5 8a5.5 5.5 0 1 0 1.7-4M2.5 2v3h3" /></svg>
        </button>
        <button type="button" class="ep-icon" title="Download compiled CSS" @click="download">
          <svg viewBox="0 0 16 16"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" /></svg>
        </button>
        <button type="button" class="ep-share" @click="share">
          <svg viewBox="0 0 16 16"><path d="M6.5 9.5 9.5 6.5M7 4.5l1.3-1.3a2.8 2.8 0 0 1 4 4L11 8.5M9 11.5l-1.3 1.3a2.8 2.8 0 0 1-4-4L5 7.5" /></svg>
          Share
        </button>
      </div>

      <div class="ep-output-bar" v-show="tab === 'output'">
        <label><input v-model="minify" type="checkbox"> Minify</label>
        <label>Targets
          <select v-model="targets">
            <option v-for="(t, i) in targetOptions" :key="t.label" :value="i">{{ t.label }}</option>
          </select>
        </label>
        <span class="ep-output-note">Lightning CSS lowers nesting and adds prefixes for the targets</span>
      </div>

      <div class="ep-editors">
        <div ref="cssHost" class="ep-editor" v-show="tab === 'css'" />
        <div ref="configHost" class="ep-editor" v-show="tab === 'config'" />
        <div ref="outputHost" class="ep-editor" v-show="tab === 'output'" />
      </div>

      <div class="ep-swatches">
        <button v-for="s in swatches" :key="s.path" type="button" :title="`${s.path}: ${s.value}`"
          :style="{ background: s.value }" @click="jumpToToken(s.path)" />
        <span class="ep-spacer" />
        <div class="ep-hints" v-if="ready">
          <span><kbd>⌥</kbd> drag numbers</span>
          <span>click a rule</span>
          <span>click swatches</span>
          <span>hover tokens</span>
          <span><kbd>@</kbd> completions</span>
        </div>
      </div>

      <footer class="ep-status" :class="{ 'is-error': !status.ok }">
        <template v-if="status.ok">
          <span class="ep-status-dot" :key="pulse" />
          <span>Compiled in <b>{{ status.ms < 1 ? status.ms.toFixed(2) : status.ms.toFixed(1) }} ms</b></span>
          <svg class="ep-spark" viewBox="0 0 64 16" preserveAspectRatio="none" aria-hidden="true"><polyline :points="sparkline" /></svg>
          <span class="ep-muted" :title="`${status.rules} rules · ${compiles} builds this session`">{{ kb(status.bytes) }} · {{ status.rules }} rules</span>
        </template>
        <button v-else type="button" class="ep-status-error" @click="revealError">
          <span class="ep-status-dot" />
          <code>{{ errorLocation }}</code>
          <b>{{ status.error.code }}</b>
          <span>{{ status.error.message }}</span>
        </button>
        <span class="ep-spacer" />
        <span class="ep-engine" title="The EuropaCSS Rust compiler, built for wasm32-unknown-unknown">
          <svg viewBox="0 0 16 16"><path d="M2 2h4.5a1.5 1.5 0 0 0 3 0H14v12H2z" /></svg>
          europacss {{ version }} · wasm
        </span>
        <a v-if="notices" class="ep-notices" :href="notices" target="_blank" rel="noopener" title="Licenses of the Rust crates in the WebAssembly module">licenses</a>
      </footer>

      <Transition name="ep-toast"><div v-if="toast" class="ep-toast">{{ toast }}</div></Transition>
    </section>

    <!-- Loading -->
    <Transition name="ep-fade">
      <div v-if="!ready" class="ep-loading">
        <div class="ep-loading-card">
          <img :src="withBase('/logo.svg')" alt="" class="ep-loading-logo">
          <template v-if="!loading.error">
            <h2>Loading the compiler</h2>
            <p>The EuropaCSS Rust compiler, as WebAssembly. Nothing runs on a server.</p>
            <div class="ep-progress"><i :style="{ transform: `scaleX(${loading.progress})` }" /></div>
            <small>{{ mb(loading.received) }} · cached after the first visit</small>
          </template>
          <template v-else>
            <h2>The compiler could not load</h2>
            <p class="ep-loading-error">{{ loading.error }}</p>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style>
.europa-playground-page .VPFooter { display: none; }

/* A dark nav bar to match the playground, whatever the docs appearance. */
.Layout.europa-playground-page {
  --vp-c-bg: #0b0e1c;
  --vp-nav-bg-color: #0b0e1c;
  --vp-c-bg-alt: #0f1326;
  --vp-c-bg-elv: #141933;
  --vp-c-bg-soft: #141933;
  --vp-c-text-1: #e6e9f7;
  --vp-c-text-2: #9aa3cc;
  --vp-c-text-3: #6b7394;
  --vp-c-divider: #1f2542;
  --vp-c-gutter: #1f2542;
  --vp-c-default-soft: rgba(130, 140, 200, 0.14);
  --vp-c-brand-1: #b9a6ff;
  --vp-c-brand-2: #c4b5fd;
}

.ep {
  --ep-bg: #0b0e1c;
  --ep-panel: #0f1326;
  --ep-line: #1f2542;
  --ep-text: #d6deeb;
  --ep-muted: #7f89b5;
  --ep-accent: #a78bfa;
  --ep-accent-2: #f472b6;
  --ep-ok: #34d399;
  --ep-error: #ff5370;
  position: fixed;
  inset: var(--vp-nav-height) 0 0 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(380px, 40%);
  background: var(--ep-bg);
  color: var(--ep-text);
  font-family: var(--vp-font-family-base);
  z-index: 1;
}

.ep button { font-family: inherit; color: inherit; cursor: pointer; }
.ep svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.ep-spacer { flex: 1; }

/* Stage */
.ep-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background:
    radial-gradient(circle at 1px 1px, rgba(140, 150, 220, 0.12) 1px, transparent 0) 0 0 / 22px 22px,
    radial-gradient(80% 60% at 30% 0%, rgba(124, 92, 255, 0.12), transparent),
    var(--ep-bg);
}

.ep-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px 6px;
}

.ep-select {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  height: 32px;
  border: 1px solid var(--ep-line);
  border-radius: 9px;
  background: var(--ep-panel);
}
.ep-select select { background: transparent; color: inherit; font-size: 13px; padding-right: 4px; cursor: pointer; }
.ep-select select option { background: var(--ep-panel); }
.ep-select-icon { display: flex; color: var(--ep-muted); }

.ep-devices {
  display: flex;
  padding: 3px;
  border: 1px solid var(--ep-line);
  border-radius: 10px;
  background: var(--ep-panel);
}
.ep-devices button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 26px;
  border-radius: 7px;
  color: var(--ep-muted);
  transition: background 0.2s, color 0.2s;
}
.ep-devices button:hover { color: var(--ep-text); }
.ep-devices button.is-on { background: #262c52; color: #fff; box-shadow: inset 0 0 0 1px #363e72; }

.ep-width { font-variant-numeric: tabular-nums; font-size: 13px; color: var(--ep-muted); }
.ep-width b { color: var(--ep-text); font-weight: 600; }
.ep-scale { margin-left: 8px; padding: 1px 6px; border-radius: 6px; background: var(--ep-panel); border: 1px solid var(--ep-line); font-size: 11px; }

.ep-compare {
  margin-left: auto;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--ep-line);
  border-radius: 9px;
  background: var(--ep-panel);
  font-size: 12px;
  color: var(--ep-muted);
  user-select: none;
  touch-action: none;
}
.ep-compare:hover { color: var(--ep-text); }
.ep-compare.is-on { background: #2b1f3f; color: #fff; border-color: #5b3b8c; }

/* Inspected rule */
.ep-inspect {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  margin: 0 auto;
  padding: 5px 12px 5px 10px;
  border-radius: 999px;
  background: rgba(124, 92, 255, 0.14);
  box-shadow: inset 0 0 0 1px rgba(167, 139, 250, 0.4);
  font-size: 12px;
  white-space: nowrap;
}
.ep-inspect svg { color: #c4b5fd; }
.ep-inspect code { overflow: hidden; text-overflow: ellipsis; color: #ffcb6b; font-size: 11.5px; }
.ep-inspect b { color: #c4b5fd; font-weight: 600; }
.ep-inspect.is-empty b { color: #ff8fa3; }
.ep-inspect-enter-active, .ep-inspect-leave-active { transition: opacity 0.2s, transform 0.2s; }
.ep-inspect-enter-from, .ep-inspect-leave-to { opacity: 0; transform: translateY(-4px); }

/* Breakpoint ruler */
.ep-ruler {
  position: relative;
  height: 30px;
  margin: 6px 16px 0;
  border-radius: 8px;
  background: var(--ep-panel);
  border: 1px solid var(--ep-line);
  cursor: ew-resize;
  touch-action: none;
  user-select: none;
  overflow: hidden;
}
.ep-ruler-segment {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 8px;
  border-left: 1px solid var(--ep-line);
  font-size: 11px;
  color: var(--ep-muted);
  white-space: nowrap;
  overflow: hidden;
  transition: background 0.25s, color 0.25s;
}
.ep-ruler-segment small { opacity: 0.6; font-variant-numeric: tabular-nums; }
.ep-ruler-segment.is-active { color: #fff; }
.ep-ruler-segment.is-active.is-0 { background: linear-gradient(90deg, rgba(124, 92, 255, 0.35), rgba(124, 92, 255, 0.12)); }
.ep-ruler-segment.is-active.is-1 { background: linear-gradient(90deg, rgba(56, 189, 248, 0.35), rgba(56, 189, 248, 0.12)); }
.ep-ruler-segment.is-active.is-2 { background: linear-gradient(90deg, rgba(52, 211, 153, 0.35), rgba(52, 211, 153, 0.12)); }
.ep-ruler-segment.is-active.is-3 { background: linear-gradient(90deg, rgba(244, 114, 182, 0.35), rgba(244, 114, 182, 0.12)); }
.ep-ruler-marker {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  margin-left: -1px;
  background: #fff;
  box-shadow: 0 0 12px rgba(255, 255, 255, 0.8);
  pointer-events: none;
}
.ep-ruler-marker span {
  position: absolute;
  top: 50%;
  left: 6px;
  transform: translateY(-50%);
  padding: 0 5px;
  border-radius: 4px;
  background: #fff;
  color: #0b0e1c;
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* Frame */
.ep-viewport {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 16px;
  display: flex;
  justify-content: center;
  overflow: hidden;
}
.ep-device {
  position: relative;
  flex: none;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 30px 80px -20px rgba(0, 0, 0, 0.7), 0 0 0 0 rgba(167, 139, 250, 0);
}
.ep-device.is-pulse { animation: ep-pulse 0.7s ease-out; }
@keyframes ep-pulse {
  from { box-shadow: 0 0 0 1px rgba(167, 139, 250, 0.9), 0 30px 80px -20px rgba(0, 0, 0, 0.7), 0 0 28px 0 rgba(167, 139, 250, 0.45); }
  to { box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08), 0 30px 80px -20px rgba(0, 0, 0, 0.7), 0 0 0 0 rgba(167, 139, 250, 0); }
}
.ep-device iframe {
  display: block;
  border: 0;
  transform-origin: 0 0;
  background: #fff;
}
.ep-handle {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: 14px;
  display: grid;
  place-items: center;
  cursor: ew-resize;
  touch-action: none;
}
.ep-handle i { width: 4px; height: 44px; border-radius: 4px; background: rgba(11, 14, 28, 0.35); box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.5); transition: background 0.2s; }
.ep-handle:hover i { background: var(--ep-accent); }

.ep-width { display: flex; align-items: center; }
.ep-breakpoint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 10px;
  padding: 2px 9px 2px 7px;
  border-radius: 999px;
  background: rgba(52, 211, 153, 0.12);
  color: #a7f3d0;
  font-size: 12px;
  font-weight: 600;
  animation: ep-pop 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.4);
}
@keyframes ep-pop { from { transform: scale(0.85); opacity: 0.4; } }
.ep-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ep-ok); box-shadow: 0 0 8px var(--ep-ok); }

.ep-caption {
  position: absolute;
  left: 50%;
  bottom: 34px;
  transform: translateX(-50%);
  width: min(560px, calc(100% - 64px));
  padding: 14px 18px;
  border-radius: 14px;
  background: rgba(13, 16, 34, 0.9);
  backdrop-filter: blur(12px);
  box-shadow: 0 0 0 1px rgba(167, 139, 250, 0.35), 0 24px 60px -16px rgba(0, 0, 0, 0.8);
  color: #fff;
  font-size: 15px;
  line-height: 1.5;
  text-align: center;
}
.ep-caption-enter-active, .ep-caption-leave-active { transition: opacity 0.35s, transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.2); }
.ep-caption-enter-from { opacity: 0; transform: translate(-50%, 14px) scale(0.97); }
.ep-caption-leave-to { opacity: 0; transform: translate(-50%, -6px); }
.ep-caption-leave-active { position: absolute; }

/* Workbench */
.ep-workbench {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: var(--ep-panel);
  border-left: 1px solid var(--ep-line);
}

.ep-presets {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--ep-line);
  overflow-x: auto;
  scrollbar-width: none;
}
.ep-presets-label { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--ep-muted); margin-right: 4px; white-space: nowrap; }
.ep-preset {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 11px 0 7px;
  border-radius: 999px;
  border: 1px solid var(--ep-line);
  font-size: 12.5px;
  white-space: nowrap;
  color: var(--ep-muted);
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}
.ep-preset:hover { color: var(--ep-text); border-color: #303863; }
.ep-preset.is-on { color: #fff; background: #1a1f3d; border-color: #4b4a9a; }
.ep-preset-dots { display: flex; }
.ep-preset-dots i { width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 0 2px var(--ep-panel); }
.ep-preset-dots i + i { margin-left: -4px; }

.ep-tour {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 14px 0 10px;
  border-radius: 999px;
  background: linear-gradient(120deg, #7c5cff, #e2499b);
  color: #fff !important;
  font-size: 12.5px;
  font-weight: 600;
  box-shadow: 0 6px 20px -6px rgba(226, 73, 155, 0.7);
  transition: transform 0.2s, box-shadow 0.2s;
}
.ep-tour svg { fill: currentColor; stroke: none; }
.ep-tour:hover { transform: translateY(-1px); box-shadow: 0 10px 26px -8px rgba(226, 73, 155, 0.9); }
.ep-tour.is-on { background: #2b2f55; box-shadow: none; }

.ep-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 8px;
  height: 42px;
  border-bottom: 1px solid var(--ep-line);
}
.ep-tabs [role='tab'] {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 42px;
  padding: 0 12px;
  font-size: 12.5px;
  font-family: var(--vp-font-family-mono);
  color: var(--ep-muted);
}
.ep-tabs [role='tab']:hover { color: var(--ep-text); }
.ep-tabs [role='tab'].is-on { color: #fff; }
.ep-tabs [role='tab'].is-on::after {
  content: '';
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--ep-accent), var(--ep-accent-2));
}
.ep-file { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; font-size: 10px; font-weight: 700; }
.ep-file-css { background: rgba(232, 121, 249, 0.16); color: #e879f9; }
.ep-file-json { background: rgba(251, 191, 36, 0.14); color: #fbbf24; }
.ep-file-out { background: rgba(52, 211, 153, 0.14); color: #34d399; }
.ep-dirty { width: 6px; height: 6px; border-radius: 50%; background: var(--ep-accent); }

.ep-icon { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; color: var(--ep-muted); }
.ep-icon:hover { background: #1a1f3d; color: #fff; }
.ep-share {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  margin-left: 4px;
  padding: 0 11px 0 9px;
  border-radius: 8px;
  background: #1f2549;
  font-size: 12.5px;
  box-shadow: inset 0 0 0 1px #2e3668;
}
.ep-share:hover { background: #283063; }

.ep-output-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--ep-line);
  font-size: 12px;
  color: var(--ep-muted);
}
.ep-output-bar label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.ep-output-bar select { background: #171c38; color: var(--ep-text); border-radius: 6px; padding: 2px 6px; border: 1px solid var(--ep-line); }
.ep-output-bar input { accent-color: var(--ep-accent); }
.ep-output-note { margin-left: auto; opacity: 0.7; font-size: 11px; text-align: right; }

.ep-editors { position: relative; flex: 1; min-height: 0; }
.ep-editor { position: absolute; inset: 0; }
.ep-editor .cm-editor { height: 100%; }
.ep-hints {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-left: 12px;
  font-size: 11px;
  color: #4b5383;
  white-space: nowrap;
}
.ep-hints kbd { font-family: inherit; padding: 0 4px; border-radius: 4px; border: 1px solid #2a3157; color: #7f89b5; }

.ep-swatches {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 39px;
  padding: 8px 12px;
  border-top: 1px solid var(--ep-line);
  overflow-x: auto;
  scrollbar-width: none;
}
.ep-swatches button {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  transition: transform 0.15s;
}
.ep-swatches button:hover { transform: translateY(-2px) scale(1.12); }

.ep-status {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 0 14px;
  border-top: 1px solid var(--ep-line);
  background: #0c1022;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
}
.ep-status b { color: #fff; font-weight: 600; font-variant-numeric: tabular-nums; }
.ep-status-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--ep-ok); box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.6); animation: ep-blip 0.6s ease-out; }
@keyframes ep-blip { from { box-shadow: 0 0 0 6px rgba(52, 211, 153, 0.45); } to { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); } }
.ep-status.is-error { background: #1d0f1c; }
.ep-status.is-error .ep-status-dot { background: var(--ep-error); animation: none; box-shadow: 0 0 8px var(--ep-error); }
.ep-status-error { display: flex; align-items: center; gap: 8px; min-width: 0; overflow: hidden; text-align: left; }
.ep-status-error code { color: #ffb3c0; font-size: 11.5px; }
.ep-status-error b { color: var(--ep-error) !important; }
.ep-status-error span:last-child { overflow: hidden; text-overflow: ellipsis; color: #f5c6d0; }
.ep-muted { color: var(--ep-muted); overflow: hidden; text-overflow: ellipsis; }
.ep-spark { width: 64px !important; height: 16px !important; stroke: var(--ep-ok) !important; stroke-width: 1.2 !important; opacity: 0.8; }
.ep-engine { display: flex; align-items: center; gap: 6px; color: var(--ep-muted); font-size: 11.5px; }
.ep-engine svg { color: #a78bfa; }
.ep-notices { color: #4b5383; font-size: 11px; text-decoration: none; }
.ep-notices:hover { color: var(--ep-muted); text-decoration: underline; }

.ep-toast {
  position: absolute;
  left: 50%;
  bottom: 56px;
  transform: translateX(-50%);
  padding: 8px 14px;
  border-radius: 10px;
  background: #fff;
  color: #0b0e1c;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 16px 40px -10px rgba(0, 0, 0, 0.6);
}
.ep-toast-enter-active, .ep-toast-leave-active { transition: opacity 0.25s, transform 0.25s; }
.ep-toast-enter-from, .ep-toast-leave-to { opacity: 0; transform: translate(-50%, 8px); }

/* Loading */
.ep-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(8, 10, 22, 0.86);
  backdrop-filter: blur(6px);
  z-index: 5;
}
.ep-loading-card { width: min(380px, 86vw); text-align: center; }
.ep-loading-logo { width: 56px; height: 56px; margin: 0 auto 18px; animation: ep-float 2.4s ease-in-out infinite; }
@keyframes ep-float { 50% { transform: translateY(-6px) rotate(-4deg); } }
.ep-loading h2 { margin: 0 0 6px; font-size: 20px; font-weight: 700; color: #fff; border: 0; padding: 0; letter-spacing: -0.01em; }
.ep-loading p { margin: 0 0 18px; font-size: 13.5px; color: var(--ep-muted); line-height: 1.5; }
.ep-loading small { display: block; margin-top: 10px; font-size: 11.5px; color: #59628f; font-variant-numeric: tabular-nums; }
.ep-loading-error { color: #ffb3c0 !important; font-family: var(--vp-font-family-mono); font-size: 12px !important; }
.ep-progress { height: 4px; border-radius: 4px; background: #1d2240; overflow: hidden; }
.ep-progress i { display: block; height: 100%; background: linear-gradient(90deg, var(--ep-accent), var(--ep-accent-2)); transform-origin: 0 50%; transition: transform 0.15s linear; }
.ep-fade-leave-active { transition: opacity 0.5s; }
.ep-fade-leave-to { opacity: 0; }

/* Hover cards and completion info */
.europa-card { min-width: 220px; padding: 10px 12px; font-family: system-ui, sans-serif; font-size: 12px; }
.europa-card-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.europa-card-kind { padding: 1px 6px; border-radius: 5px; background: rgba(232, 121, 249, 0.16); color: #e879f9; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; font-weight: 700; }
.europa-card-title { color: #fff; font-size: 12.5px; }
.europa-card-table { display: grid; gap: 3px; }
.europa-card-row { display: grid; grid-template-columns: 1fr auto auto; gap: 12px; align-items: baseline; }
.europa-card-bp { color: #c4cbe8; }
.europa-card-row { margin: 0 -6px; padding: 1px 6px; border-radius: 5px; }
.europa-card-row.is-active { background: rgba(52, 211, 153, 0.14); }
.europa-card-row.is-active .europa-card-bp::after { content: ' ◂ frame'; color: #34d399; font-size: 10px; }
.europa-card-range.is-active b::after { content: ' ●'; color: #fff; font-size: 8px; vertical-align: 2px; }
.europa-card-min { color: #59628f; font-size: 10.5px; font-variant-numeric: tabular-nums; }
.europa-card-value { color: #fbbf24; text-align: right; }
.europa-card-single { display: flex; align-items: center; gap: 8px; }
.europa-card-swatch { width: 28px; height: 28px; border-radius: 7px; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.2); }
.europa-card-missing { color: #ff8fa3; }
.europa-card-ranges { display: flex; gap: 3px; }
.europa-card-range { flex: 1; min-width: 58px; padding: 5px 7px; border-radius: 6px; background: #1a1f3d; color: #59628f; }
.europa-card-range b { display: block; font-size: 11.5px; font-weight: 600; }
.europa-card-range small { font-size: 10px; font-variant-numeric: tabular-nums; }
.europa-card-range.is-on { background: rgba(52, 211, 153, 0.18); color: #a7f3d0; box-shadow: inset 0 0 0 1px rgba(52, 211, 153, 0.4); }

@media (max-width: 960px) {
  .ep { grid-template-columns: 1fr; grid-template-rows: minmax(0, 52%) minmax(0, 48%); }
  .ep-workbench { border-left: 0; border-top: 1px solid var(--ep-line); }
  .ep-compare span, .ep-hints, .ep-output-note, .ep-presets-label, .ep-scale { display: none; }
  .ep-ruler { display: none; }
  .ep-tour { order: -1; }
  .ep-toolbar { overflow-x: auto; scrollbar-width: none; }
}

@media (max-width: 560px) {
  .ep-select, .ep-compare, .ep-devices button:first-child { display: none; }
  .ep-engine, .ep-notices, .ep-spark { display: none; }
}
</style>
