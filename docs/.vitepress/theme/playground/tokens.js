// Token lookups over the resolved config, for completions and hover cards.

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value)

/** Breakpoint names and collections, sorted by width. */
export function breakpoints(theme) {
  const entries = Object.entries(theme?.breakpoints ?? {})
    .map(([name, width]) => [name, parseFloat(width) || 0])
    .sort((a, b) => a[1] - b[1])
  return { entries, names: entries.map(([name]) => name), collections: theme?.breakpointCollections ?? {} }
}

/** A breakpoint map such as `{ mobile: '10px', laptop: '20px' }` (or `'*'`/`__base__`). */
export function isResponsive(value, names) {
  if (!isObject(value)) return false
  const keys = Object.keys(value)
  return keys.length > 0 && keys.every((key) => names.includes(key) || key === '*' || key === '__base__')
}

/** Leaf tokens of a theme section, nested keys joined with `separator`. */
export function tokens(section, names, separator = '/', prefix = '') {
  const out = []
  for (const [key, value] of Object.entries(section ?? {})) {
    const path = prefix ? `${prefix}${separator}${key}` : key
    if (isObject(value) && !isResponsive(value, names)) out.push(...tokens(value, names, separator, path))
    else out.push({ path, value })
  }
  return out
}

/** Every path `theme()` accepts: objects and leaves. */
export function themePaths(theme, prefix = '') {
  const out = []
  for (const [key, value] of Object.entries(theme ?? {})) {
    const path = prefix ? `${prefix}.${key}` : key
    out.push({ path, value })
    if (isObject(value)) out.push(...themePaths(value, path))
  }
  return out
}

export function lookup(theme, path) {
  let value = theme
  for (const part of path.split(/[./]/)) {
    if (!isObject(value) || !(part in value)) return undefined
    value = value[part]
  }
  return value
}

const flatten = (value) => {
  if (Array.isArray(value)) return value.join(', ')
  if (isObject(value)) return value['font-size'] ?? Object.values(value).map(flatten).join(' ')
  return String(value)
}

/** Short summary: `16px → 24px`, a colour, or a family list. */
export function summary(value, names) {
  if (isResponsive(value, names)) {
    const values = names.map((name) => value[name] ?? value['*']).filter((v) => v != null).map(flatten)
    return values.filter((v, i) => v !== values[i - 1]).join(' → ')
  }
  const text = flatten(value)
  return text.length > 48 ? `${text.slice(0, 47)}…` : text
}

const colorPattern = /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch|oklab|lab|lch|color|hwb)a?\(.*\)|[a-z]+)$/i
export function isColor(value) {
  if (typeof value !== 'string' || !colorPattern.test(value.trim())) return false
  return typeof CSS === 'undefined' || CSS.supports('color', value)
}
