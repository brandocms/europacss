import { defineConfig } from 'vitepress'
import { existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// The playground runs packages/wasm, built by scripts/build-wasm.py.
const repository = fileURLToPath(new URL('../..', import.meta.url))
const wasm = fileURLToPath(new URL('../../packages/wasm/europacss.wasm', import.meta.url))

export default defineConfig({
  title: 'EuropaCSS',
  description: 'Responsive CSS with a native Rust compiler, JSON5 tokens and Config Studio',
  base: '/europacss/',

  vite: {
    resolve: {
      alias: {
        '@brandocms/europacss-wasm': fileURLToPath(new URL('../../packages/wasm/index.js', import.meta.url))
      }
    },
    server: { fs: { allow: [repository] } },
    // The playground's lazily loaded CodeMirror chunk is about 540 kB.
    build: { chunkSizeWarningLimit: 600 },
    define: {
      // Uncompressed size, for download progress behind gzip/brotli transfer encoding.
      __EUROPA_WASM_BYTES__: JSON.stringify(existsSync(wasm) ? statSync(wasm).size : 0)
    }
  },

  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/europacss/logo.svg' }]
  ],

  themeConfig: {
    logo: '/logo.svg',

    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Reference', link: '/reference/responsive' },
      { text: 'Playground', link: '/playground' },
      {
        text: 'Vite',
        link: '/guide/vite'
      }
    ],

    sidebar: {
      '/guide/': [
        {
          text: 'Native compiler guide',
          items: [
            { text: 'Getting Started', link: '/guide/getting-started' },
            { text: 'Configuration', link: '/guide/configuration' },
            { text: 'Vite', link: '/guide/vite' },
            { text: 'Build & watch', link: '/guide/build' },
            { text: 'Lint & migration', link: '/guide/lint-and-migration' },
            { text: 'Browser comparison', link: '/guide/compare' },
            { text: 'Studio', link: '/guide/studio' },
            { text: 'WebAssembly', link: '/guide/webassembly' },
            { text: 'Development', link: '/guide/development' },
            { text: 'Legacy PostCSS', link: '/guide/legacy-postcss' }
          ]
        }
      ],
      '/reference/': [
        {
          text: 'Layout',
          items: [
            { text: 'Nesting & reuse', link: '/reference/nesting' },
            { text: 'Cascade & layers', link: '/reference/cascade' },
            { text: 'Bundles & helpers', link: '/reference/bundles' },
            { text: '@responsive', link: '/reference/responsive' },
            { text: '@space', link: '/reference/space' },
            { text: '@display', link: '/reference/display' },
            { text: '@column', link: '/reference/column' },
            { text: '@grid', link: '/reference/grid' },
            { text: '@order', link: '/reference/order' }
          ]
        },
        {
          text: 'Typography',
          items: [
            { text: '@fontsize', link: '/reference/fontsize' },
            { text: '@font', link: '/reference/font' }
          ]
        },
        {
          text: 'Visual',
          items: [
            { text: '@color', link: '/reference/color' },
            { text: '@embed-responsive', link: '/reference/embed-responsive' }
          ]
        },
        {
          text: 'Control Flow',
          items: [
            { text: '@if', link: '/reference/if' },
            { text: '@iterate', link: '/reference/iterate' },
            { text: '@unpack', link: '/reference/unpack' }
          ]
        },
        {
          text: 'Functions',
          items: [
            { text: 'ease()', link: '/reference/ease' },
            { text: 'theme()', link: '/reference/theme' }
          ]
        }
      ]
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/brandocms/europacss' }
    ],

    search: {
      provider: 'local'
    },

    outline: {
      level: [2, 3]
    }
  }
})
