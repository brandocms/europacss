# Releases and preview builds

This repository builds the native compiler. The legacy JavaScript/PostCSS package `@brandocms/europacss` ended at `1.0.0-beta.16`; its source lives at that tag.

## Native npm beta

### 0.1.0-beta.3

- **New package.** `@brandocms/europacss-wasm` is the same compiler as an import-free WebAssembly module, for live editing in a browser or a server runtime such as Wasmtime. Its output matches the executable's. See [WebAssembly](docs/guide/webassembly.md).
- **Embedded styles.** `--scope <selector>` compiles a stylesheet as the body of a selector and rejects rules, sibling combinators and page-wide at-rules that reach outside it. `--external-urls allow|deny|<hosts>` limits the hosts `url()`, `image-set()` and `@import` may name. The WebAssembly `compile()` takes the same options as `scope` and `externalUrls`. [#141](https://github.com/brandocms/europacss/issues/141)
- `europa migrate --from` accepts native versions. From `0.1.0-beta.0` it reports the beta.1 `@grid` column-count and fractional-column changes; the PostCSS-specific checks are skipped. [#133](https://github.com/brandocms/europacss/issues/133)
- `migrate --check` reports `@color` followed by a plain declaration of the same property, whose order the legacy plugin reversed. [#125](https://github.com/brandocms/europacss/issues/125)
- The Vite plugin restarts the dev server once when an update removed the executable it started with, instead of failing every CSS request with `spawn ENOENT`. [#134](https://github.com/brandocms/europacss/issues/134)
- `@space` inside `@responsive` no longer nests a second media query when one value covers the scope. Rendering is unchanged. [#123](https://github.com/brandocms/europacss/issues/123)
- JSON5 config errors say to quote numeric keys such as `'50'`, and a size missing a breakpoint names the collection-key and `'*'` shorthands. [#126](https://github.com/brandocms/europacss/issues/126)

### 0.1.0-beta.2

Use `scale-from(number, breakpoint)` in a sizing directive or theme token to keep a value fixed below a named breakpoint. For example, `scale-from(149, desktop_lg)` resolves to `149px` below `desktop_lg` and to `149dpx` from that breakpoint onward. Plain `dpx` uses the configured reference viewport, zoom compensation while scaling, and the optional upper cap. [#137](https://github.com/brandocms/europacss/issues/137)

**Migrating from beta.1.** Remove the global `dpxScaleFrom` option. Use `scale-from()` for values that depended on it, and `px` for values that stay fixed throughout a collection. The compiler reports the obsolete setting with migration guidance.

### 0.1.0-beta.1

- Responsive spacing, type, container and column tokens accept breakpoint collections. Set `dpxScaleFrom` to keep design pixels at 1px below a named breakpoint. (#127)
- **Layout change.** `@grid` now uses `columns.count` at each breakpoint and emits `minmax(0, 1fr)` tracks. Use `@grid subgrid` for a child sharing its parent’s columns. (#128)
- **Layout change.** Fractional column spans include the gutters between the spanned tracks. Run `europa migrate --check` with the entry, config and source version to review affected sites. `--fix` can preserve authored fractional widths with explicit gutter adjustments. Use `cq` for container-relative offsets. (#129)
- Compare a rendered page with a design PNG and optional layout JSON using `europa compare --frame`. Studio can overlay a local PNG with adjustable opacity and difference blending. (#130)
- `--debug-tokens` labels generated spacing declarations and expressions in development CSS. (#131)
- Typography accepts design line-height ratios such as `22/16`. Fixed pixel line heights paired with scaling sizes produce a warning. (#132)

The first native npm release, **0.1.0-beta.0**, was published on October 15,
2026 from commit `53af5527d1eaa4a3bdf42f2e1a720a651ab2f0b2`. All nine published
packages match the tarballs from the successful [cross-platform release run](https://github.com/brandocms/europacss/actions/runs/38767861670).
The packages are public and available under the `beta` tag. That run shows an
earlier SHA for the same commit: branch history was later rewritten to drop
research notes, without changing packaged files.

The CLI, adapter, Cargo executable and all platform packages share one version:

- `@brandocms/europacss-cli` exposes `europa` and `getBinaryPath()`.
- `@brandocms/vite-plugin-europacss` depends on that exact CLI version.
- `@brandocms/europacss-<platform>` contains the matching executable and notices.
- `@brandocms/europacss-wasm` contains the same compiler as an import-free
  WebAssembly module, for browsers and server runtimes such as Wasmtime. The
  release checks that it reports the release version and compiles the same CSS
  as the executable.

`packages/cli/platforms.json` defines seven targets: macOS arm64/x64, Linux
arm64/x64 with glibc or musl, and Windows x64. The GNU build runners use Ubuntu
22.04; consumer validation runs in `node:22` and `node:24`. Alpine binaries are
built and tested with musl. Every platform is tested with both Node 22 and 24,
both npm and pnpm 10.32.1, and Vite 6.4.3 and 8.3.0. Windows arm64 is not yet
supported. Binaries are unsigned and not notarized.

The CLI's optional platform dependencies are generated by the packer, keeping
source-workspace development possible before the first registry publication.
There are no install scripts or external executable downloads. Do not publish
`packages/cli` directly: it lacks the generated optional-dependency map.

### Build and test locally

```sh
cargo fmt --all -- --check
cargo clippy --locked -p europacss --all-targets -- -D warnings
cargo test --locked -p europacss
npm ci --prefix packages --ignore-scripts
npm test --prefix packages
python3 scripts/package-rust.py
```

The last command writes an archive and checksum under `dist/native/`. It extracts
and smoke-tests the native executable with an empty PATH. Dependency notices and
source URLs are included; missing notices fail packaging. Versioned supplements
for incomplete upstream crate archives live under `scripts/licenses/`.

Use the archive path printed by that command:

```sh
python3 scripts/package-npm.py --shared --archive dist/native/europa-0.1.0-beta.3-aarch64-apple-darwin.tar.gz
node scripts/test-npm.mjs --manager npm
node scripts/test-npm.mjs --manager pnpm
```

The pnpm test expects a global pnpm 10.32.1 installation, or `EUROPA_PNPM_CLI`
pointing to a local `pnpm.cjs`. Run these tests with both Node 22 and 24.
They serve the packed tarballs through a read-only local registry, install in a
fresh directory with scripts disabled, reinstall from the lockfile, and check
CLI compilation, migration, failing exit status and Vite builds. An adapter-only
install verifies that compiler resolution does not depend on a direct CLI
installation or a PATH lookup. Ordinary dependencies come from npm.

### CI and publication

Relevant branch pushes run [rust.yml](.github/workflows/rust.yml): formatting,
Clippy, tests and packaging on Linux, macOS and Windows, plus the Vite adapter
matrix. The full [Native npm packages](.github/workflows/native-release.yml)
matrix runs on `native-v*` tags and manual dispatches. It builds every platform,
runs the consumer tests and repeats the `rust.yml` checks. Only tag runs publish.
Dispatch it after changing packaging scripts:

```sh
gh workflow run native-release.yml --ref <branch>
```

1. Set the same version in Cargo and the CLI/adapter manifests, including the
   adapter's exact compiler dependency. Set it in `crates/europacss-wasm` and
   `packages/wasm` too; the WebAssembly test checks that the module reports the
   package version. Refresh Cargo.lock and the `packages/` npm workspace
   lockfile. The packer rejects inconsistent versions. Add the
   version to `NATIVE_RELEASES` in `crates/europacss/src/migration/mod.rs`,
   with checks for any output it changes, so `europa migrate --from` an earlier
   native version reports them. A test fails until the list includes it.
2. Dispatch Native npm packages on the release commit and let all platform
   builds, Node 22/24 consumer tests and compiler/adapter checks pass. Review the `npm-*` and `archive-*` artifacts.
3. Configure npm publishing access to the `@brandocms` scope. For the first
   publication of new package names, publish the **tested tarballs** from an
   authenticated npm session (with any required 2FA).
4. Before the next release, configure each package's trusted publisher for
   `brandocms/europacss`, workflow `native-release.yml`, environment `npm`, with
   direct `npm publish` allowed. Use the GitHub `npm` environment for the
   publishing job. Trusted publishing requires npm >=11.5.1 and Node >=22.14;
   the release job uses Node 24. With npm >=11.15.0, the configuration command is:

   ```sh
   npm trust github @brandocms/europacss-cli --repo brandocms/europacss --file native-release.yml --env npm --allow-publish --yes
   ```

   Repeat for the adapter, the WebAssembly package and all seven platform
   packages. `@brandocms/europacss-wasm` is new in `0.1.0-beta.3`: publish
   its tested tarball once by hand as in step 3, then configure its trusted publisher. This requires an
   authenticated package maintainer with account 2FA. A new configuration must
   complete its first successful publish within two days or it expires, so
   configure it when that next release is ready. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).
5. For later releases, push the matching `native-v0.1.0-beta.N` tag. Only those
   tags run the publisher, after all checks pass. Branch/manual runs never
   publish. The JavaScript workflow excludes native tags.

Download all ten `npm-*` package tarballs and their checksums into one directory.
The publisher defaults to validation only:

```sh
node scripts/publish-npm.mjs --packages dist/npm
# First publication, after registry authentication and successful CI:
node scripts/publish-npm.mjs --packages dist/npm --publish
```

CI adds `--provenance` and uses npm OIDC trusted publishing. All packages publish
with public access under `beta`; the JavaScript package's `latest` tag is
unchanged. Platform packages publish first, then the WebAssembly package, CLI and adapter. The script
checks the complete set, exact versions, manifests and checksums before writes.
It skips an already-published version only when its registry integrity matches
the tested tarball, so a partial publication can be resumed. A changed tarball
requires a new version. Do not rebuild artifacts between validation and publish.

After publication, validate actual registry installs on Node 22 and Node 24:

```sh
node scripts/test-npm.mjs --registry https://registry.npmjs.org --version 0.1.0-beta.3 --manager npm
node scripts/test-npm.mjs --registry https://registry.npmjs.org --version 0.1.0-beta.3 --manager pnpm
```

Then move `latest` to the new version on every package. CI publishes under
`beta` only, and trusted publishing cannot change dist-tags, so a maintainer
runs this from an authenticated npm session (with 2FA):

```sh
VERSION=0.1.0-beta.3
for name in europacss-cli vite-plugin-europacss europacss-wasm $(node -p "require('./packages/cli/platforms.json').map(p => 'europacss-' + p.suffix).join(' ')"); do
  npm dist-tag add "@brandocms/$name@$VERSION" latest
done
```

Without this, a plain `npm install @brandocms/europacss-cli` keeps resolving an
older release.

### Brando handoff

Pin both public packages to the same exact beta version in generated apps and
the E2E consumer. Remove Europa-specific Yalc/PATH setup. Keep `.yalc` copies
still needed by `@brandocms/brandojs`. Move Brando's build/CI images to Node 24
as part of that consumer change, keeping the pinned pnpm version consistent.
Run clean installs, generated-app and E2E builds, Docker builds and Brando's CI
release gates. Compare compiled admin CSS with round 5; packaging should not
change CSS output. EuropaCSS's own support matrix continues to cover Node 22.

## HTML documentation

```sh
cd docs
yarn install --frozen-lockfile
yarn build
```

VitePress writes `docs/.vitepress/dist`, served under `/europacss/`. The [Pages workflow](.github/workflows/docs.yml) deploys relevant pushes to `master` or explicit workflow runs. Building locally does not deploy.

## Legacy JavaScript package

The PostCSS package's source, `CHANGELOG.md` entries up to `1.0.0-beta.16` and npm workflow live at tag `1.0.0-beta.16`. Historical tags use the version without a `v` prefix. This branch no longer builds or publishes that package. A legacy patch release would start from a branch at that tag.
