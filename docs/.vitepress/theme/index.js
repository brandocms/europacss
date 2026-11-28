import DefaultTheme from 'vitepress/theme'
import { defineAsyncComponent } from 'vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    // CodeMirror and the compiler load only on the playground page.
    app.component('EuropaPlayground', defineAsyncComponent(() => import('./playground/Playground.vue')))
  }
}
