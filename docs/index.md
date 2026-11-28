---
layout: home
hero:
  name: EuropaCSS
  text: Responsive design systems in CSS
  tagline: A native Rust compiler that turns JSON5 design tokens into responsive CSS, with a visual Config Studio.
  actions:
    - theme: brand
      text: Get Started
      link: /guide/getting-started
    - theme: alt
      text: Try the playground
      link: /playground
    - theme: alt
      text: Use with Vite
      link: /guide/vite

features:
  - title: Config-Driven
    details: Define breakpoints, spacing scales, typography, and colors in a single config file. EuropaCSS generates all the responsive CSS.
  - title: Design-First
    details: Built for agencies working with precise designs across breakpoints. Map Figma specs directly to configuration.
  - title: Custom At-Rules
    details: Write expressive CSS with @space, @fontsize, @responsive, @color and more. No utility class soup.
  - title: Native Compiler
    details: Compile CSS and run Config Studio with a standalone executable. No Node or PostCSS required for the native tools.
---

<div class="playground-teaser">
  <div class="playground-teaser-copy">
    <p class="playground-teaser-kicker">Playground · WebAssembly</p>
    <h2>Restyle these docs from your browser</h2>
    <p>Edit Europa CSS and JSON5 tokens next to a live frame of this site. The real Rust compiler runs in the tab, so there's no server round trip. Each change typically compiles in under a millisecond.</p>
    <div class="playground-teaser-actions">
      <a class="playground-teaser-primary" href="./playground.html?tour">Watch the tour</a>
      <a href="./playground.html">Open the playground →</a>
    </div>
  </div>
  <pre class="playground-teaser-code" aria-hidden="true"><code><span class="c">/* theme.css */</span>
<span class="s">.VPHero</span> {
  <span class="d">@space</span> <span class="a">padding-top lg</span>;
  <span class="s">.name</span> { <span class="d">@fontsize</span> <span class="a">hero</span>; }
  <span class="d">@responsive</span> <span class="q">$sm</span> {
    <span class="p">text-align</span>: center;
  }
}</code></pre>
</div>

::: info Native compiler preview
These docs cover the experimental Rust compiler in this checkout. The published JavaScript package remains the [legacy PostCSS implementation](/guide/legacy-postcss). Existing sites should follow the [migration guide](/guide/lint-and-migration).
:::
