import { createCompiler, wasmUrl } from '@brandocms/europacss-wasm'

/* global __EUROPA_WASM_BYTES__ */
export const wasmBytes = __EUROPA_WASM_BYTES__

/** Notices for the Rust crates compiled into the module, written by scripts/build-wasm.py. */
export const noticesUrl = new URL('../../../../packages/wasm/THIRD-PARTY-NOTICES.txt', import.meta.url).href

/** Download europacss.wasm with progress (0..1), then instantiate the compiler. */
export async function loadCompiler(onProgress = () => {}) {
  const response = await fetch(wasmUrl)
  if (!response.ok || !response.body) {
    throw new Error(`The browser compiler was not found (HTTP ${response.status}). Build it with: python3 scripts/build-wasm.py`)
  }
  const reader = response.body.getReader()
  const chunks = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    if (wasmBytes) onProgress(Math.min(received / wasmBytes, 1), received)
  }
  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  onProgress(1, received)
  return createCompiler({ wasm: bytes })
}
