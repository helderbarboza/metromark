# MetroMark agent instructions

Scope: this repo and subdirectories. Make only requested changes. Do not run tests, builds, packaging, or services for docs-only tasks. Respect explicit skip-tests requests.

## Project

Chrome/Firefox MV3 extension that replaces the new tab with a MetroMark bookmark launcher/manager. Browser bookmarks are the source of truth. The web preview (`npm run dev`) uses isolated sample data, not real bookmarks. Node.js 26 or newer (`.nvmrc`, `engines.node`).

## Stack

- Svelte 5 runes + TypeScript; Tailwind CSS 4 via Vite.
- ESLint only; no Prettier.
- WXT for Chrome and Firefox MV3 builds. Auto-imports are disabled (`imports: false` in `wxt.config.ts`). Import browser APIs explicitly from `wxt/browser`; do not rely on auto-import globals.
- Snapgrid for tile arrangement.
- Storybook 10 with native Svelte CSF stories.
- `$lib` alias points to `src/lib`.

## Code comments

Do not write comments in code. Carry meaning in names, types, and tests. Put explanations in the commit, the issue, the PR, or this file. When in doubt, delete the comment.

Exceptions:

- Legal or license headers.
- Generated-file banners, and the `BEGIN/END GENERATED THEMES` / `BEGIN/END GENERATED THEME COLORS` markers that `scripts/generate-themes.mjs` finds by exact string.
- Issue or RFC links that explain a constraint code cannot express.
- Doc comments that define a public API contract.
- Non-obvious behavior forced by an external dependency, platform, vendor, or protocol. A surprise in our own code must become a rename, type, test, or lint rule instead.
- TypeScript triple-slash directives.

`metromark/no-comments` in `eslint.config.mjs` and `tests/rules.test.ts` enforce the mechanical part of this list. Lint cannot judge intent: it still allows any source URL and any JSDoc before an export, so review applies the narrower clauses.

Do not add lint or TypeScript suppressions in first-party code. Fix the code or the rule. `eslint-comments/no-use` and `ts/ban-ts-comment` enforce this.

This applies to TypeScript, Svelte, CSS, GLSL in `src/lib/shaders/`, HTML in Svelte templates, and shell scripts, not Markdown or user-facing copy. `src/lib/components/ui/**` and generated `src/i18n/i18n-*.ts` are excluded.

If a comment encodes a constraint such as "do not remove", encode the constraint in a type, test, or lint rule before you delete it. If you cannot encode it, report the constraint as open work.

## Commands

```sh
npm ci                   # also runs `wxt prepare` (postinstall); `.wxt/` is gitignored
npm run dev              # isolated preview, 0.0.0.0:5173
npm run dev:chrome       # WXT Chrome development
npm run dev:firefox      # Firefox development; always pass --mv3
npm run storybook        # Storybook, 0.0.0.0:6006
npm run build-storybook  # static component docs
npm run build            # Chrome + Firefox MV3 builds
npm run build:chrome
npm run build:firefox
npm run build:preview    # Vite build -> dist/preview
npm run package          # package existing .output builds; run build first
npm run check            # svelte-check
npm run i18n             # regenerate src/i18n/i18n-*.ts after editing src/i18n/en/index.ts
npm run lint             # ESLint
npm run lint:fix         # ESLint auto-fix
npm test                 # Vitest unit project (node env) only
npm run test:stories     # Vitest Storybook project (browser)
npm run test:e2e         # Playwright preview interactions
node scripts/test-firefox.mjs  # disposable Firefox profile; requires Firefox build; downloads geckodriver (network)
```

Run one unit test with `npx vitest run --project unit tests/<file>.test.ts`. Append a path to `npm run test:stories` for one story file.

Testing quirks:

- `npm test` runs only the `unit` project. It does not run Storybook or e2e checks.
- `npm run test:stories` runs Storybook 10 in browser mode (chromium, `--no-sandbox`). It starts Storybook itself and needs Playwright browsers installed (`npx playwright install chromium`).
- `npm run test:e2e` auto-starts the vite preview on port 5173 (or reuses a running one) and targets `http://127.0.0.1:5173`.
- Vitest runs serially (`maxWorkers: 1`, `fileParallelism: false`).
- CI (`.github/workflows/ci.yml`) runs on push and pull_request: `npm run check`, `npm run lint`, `npm run knip`, `npm test`, `npm run test:stories`, and `npm run build`. It does not run `npm run test:e2e`. Run the full gate yourself locally and report only the checks that actually passed.

## Architecture

- `src/App.svelte`: workspace state, menus/dialogs, search, navigation, drag-layout batching.
- `src/lib/coordinator.ts`: serialized commands, native-event reconciliation, persistence, durable Undo.
- `src/lib/tree.ts`: bookmark projection, ancestry, protection rules, tile presentation, URL validation.
- `src/lib/layout.ts`: re-export shim only. Implementation is `src/lib/layout-constants.ts` (tile sizes, packing, validation, layout reconciliation). Import from `$lib/layout` or `$lib/layout-constants` as the surrounding code does.
- shadcn-svelte is configured (`components.json`). UI primitives are in `src/lib/components/ui`. Prefer them over hand-rolled dialogs, menus and inputs.
- `src/lib/adapters/native.ts`: native bookmark/storage APIs and privileged background messaging.
- `src/lib/adapters/preview.ts`: isolated demo persistence and cross-tab updates.
- `src/lib/components/`: atoms, molecules and organisms. shadcn-svelte primitives live in `src/lib/components/ui` and stay registry-managed. `docs/atomic-design.md` states the hierarchy, the classification of each component and the presentational boundary. Prefer the shadcn primitives over hand-rolled dialogs, menus and inputs.
- `src/lib/shaders/`: background shader registry and implementations. `getContext` in `pipeline.ts` must never gain an `instanceof WebGLRenderingContext` check: the WebGL2 context is a sibling type, the check always fails, and the canvas is already bound so the WebGL1 fallback would return null.
- `src/lib/youtube-bridge.ts`: the bridge pings `listening` in both shapes (with `channel: 'widget'` and id-only, alternating by index) because widget builds differ, and `toggle()` flips on `#intent`, not the lagging `playerState`, or a double-click pauses twice.
- Every `METROMARK_*` variable read in `src/lib/config.ts` must also be defined in `metromarkDefines` (`build/shared.mjs`), or the extension build silently gets `undefined`.
- `src/entrypoints/`: new-tab override and background coordinator.
- `.storybook/` and `src/lib/stories/`: component docs, fixtures, interactions, accessibility config.
- `tests/`: unit tests (`vitest` unit project).
- `e2e/`: Playwright preview interaction tests.
- `scripts/test-firefox.mjs`: native Firefox verification in a disposable profile.
- `scripts/package.mjs`: browser archives, source archive, bundle, checksums.

Put bookmark mutations behind coordinator commands. Keep browser API details in adapters and presentation logic out of the coordinator. Identify bookmarks and folders by browser IDs, not titles or assumed fixed root IDs. WXT uses `srcDir: src`; the Tailwind ESLint entry point is `src/styles.css`.

## Theming

- Themes come verbatim from Tinted Theming (<https://tinted-theming.github.io/tinted-gallery/>). Use `base16` schemes only. Do not adjust hex values.
- Single source of truth: `src/lib/themes.ts` holds every theme's palette and label. `label` is the gallery scheme `name` verbatim. Everything else derives from it. Do not hand-sync theme lists or values anywhere else.
- `src/styles.css` and `public/init-mode.js` contain GENERATED regions between `BEGIN/END GENERATED THEMES` markers. Run `npm run generate:themes` after editing `src/lib/themes.ts`. Use `npm run generate:themes -- --check` to verify the regions are in sync. Commit the generated output; the generator is the only writer of those regions.
- `LIGHT_THEMES`/`DARK_THEMES`, the `ThemeName`/`LightTheme`/`DarkTheme`/`ThemeChoice` types (`src/lib/themes.ts`, re-exported by `src/lib/theme-picker.ts`) and the Storybook backgrounds derive from `THEMES` at import time.
- Defaults: catppuccin-latte (light), catppuccin-mocha (dark) — change only the `DEFAULT_*` constants in `src/lib/themes.ts`, never the consumers. The set itself lives in `src/lib/themes.ts`; do not duplicate the list here.
- Light blocks use `:root[data-theme='x'], .theme-preview[data-theme='x']`. Dark blocks use `.dark[data-theme='x'], .theme-preview.dark[data-theme='x']`.
- Each block sets `--background`=base00, `--card`=base01, `--accent`=base02, `--border`=base02, `--foreground`=base05, `--muted-foreground`=base05 blended toward base00 until contrast against base00 is ≥ 4.5:1 (derived by the generator; gallery base04 is dimmer than 4.5:1 in 7 of the 12 themes), `--primary`=base0D, `--primary-foreground`=base00, plus `--base00` through `--base0F` verbatim. `--destructive` (`#dc2626`), `--destructive-foreground` (`#ffffff`) and `--success` (`#99b594`) are fixed constants defined once in the shared `:root[data-theme]` derivation block; they are not derived from any palette, and the generator must not emit them. Popover, secondary, muted, ring, charts and sidebar stay in the shared `:root[data-theme]` derivation block; do not duplicate them per theme. The generator owns the block template and the derivation; change them there.
- `--base00…--base0F` drive tile accent swatches, charts and theme previews. Do not hand-pick them.
- To add a theme: add one entry to `THEMES` in `src/lib/themes.ts`, run `npm run generate:themes`, check with `npm run generate:themes -- --check`. Optionally reference the theme in a story. The name is the gallery slug without the `base16-` prefix (for example `base16-tokyo-night-moon` becomes `tokyo-night-moon`).
- To remove or rename a theme: remove or rename the same single entry, regenerate. Do not write migration code; `isOneOf` in `theme-picker.ts` falls back to the defaults for stale saved selections.
- `public/init-mode.js` cannot import modules. The generator fills its `THEME_COLORS` region; keep the hand-written pre-paint logic intact. It stays an external pre-paint script because extension CSP blocks the inline script ModeWatcher would inject, and its storage keys (`mode-watcher-mode`, `mode-watcher-theme`, `app-theme-selections`) mirror mode-watcher's own.
- Keep the static `theme-color` meta in `index.html` and `src/entrypoints/newtab/index.html` synced to the light default base00 when you change the light default.
- Theme edits do not update `release/` artifacts. Regenerate them with `npm run build` + `npm run package` when a themed release is needed.
- Metro/Fluent theme palettes do not exist anymore; the Metro design language stays, but palettes are gallery `base16` only.
- Verify theme changes with `npm run check`, `npm run lint`, `npm test`, and `npm run test:e2e` (the contrast test covers mode/theme switching).

## Localization (i18n)

typesafe-i18n is the only i18n mechanism. No ad-hoc string tables, no per-component fallbacks.

### Setup

- Base locale is `en` (`src/i18n/en/index.ts`). Every user-facing string is a key in it.
- `de`, `fr`, `es`, `pt` are translated locales typed as `Translation`. Add a new key to `en` and to all four locales: the generated `Translation` type requires every key in each locale.
- Generated files under `src/i18n/i18n-*.ts` are regenerated by `npm run i18n` and are ESLint-ignored. Never edit them by hand.
- `$i18n` aliases `src/i18n` in Vite, WXT, vitest, Storybook and tsconfig.

### Conventions

- Svelte components: `import LL from '$i18n/i18n-svelte'` and call `{$LL.section.key()}`.
- Non-Svelte modules: `import { getT } from '$lib/locale'` and call `getT().section.key()` at the point of use, not at module scope.
- Do not annotate argument types in the base locale (`{title}`, not `{title:string}`); the generated `RequiredParams` templates would reject the other locales.
- Plurals use `{count} {{singular|plural}}`.
- The generator trims argument values before interpolation. Never rely on leading or trailing spaces inside an argument; build the value in code.

```ts
// src/i18n/en/index.ts
const en = {
  app: {
    openBookmark: 'Open {name}',
  }
}
```

```svelte
<button aria-label={$LL.app.openBookmark({ name: bookmark.title })}></button>
```

```ts
// src/lib/example.ts
import { getT } from '$lib/locale'

throw new Error(getT().errors.noLongerExists())
```

### Adding or changing strings

1. Edit `src/i18n/en/index.ts` only.
2. Run `npm run i18n`.
3. Run `npm run check`, `npm run lint`, `npm test`.
4. Update e2e and stories assertions when the English text of an asserted string changes.

### Language setting

- `language` (`auto` | `en` | `de` | `fr` | `es` | `pt`) lives in `SettingsSchema` and persists through `settings.update`. Factory reset restores `auto`.
- `auto` infers from `navigator.languages` / `Intl` (`-XX` maps to the base subtag, fallback `en`). Explicit selection always wins.
- `applyLocale()` (`$lib/locale`) syncs the Svelte store, module state and `<html lang>`. It is called by App on mount, on every snapshot, on `languagechange`, and by the background coordinator on ready, on language change and on factory reset. Keep those call sites intact.
- Storybook initializes `en` in `.storybook/preview.ts`.

## Product invariants

1. Browser containers such as Bookmarks Bar/Toolbar, Other Bookmarks, and Bookmarks Menu stay separate named folders.
2. Folders are visually flat. Subfolder headings show full ancestry, including the browser container. No nested tile panels.
3. Tile presets: small 1x1, medium 2x2, wide 4x2, large 4x4.
4. Within-folder dragging changes local layout metadata only. It must not reorder native bookmark siblings.
5. Cross-folder pointer dragging moves the actual bookmark into the destination folder. The Move to folder dialog is the keyboard alternative.
6. Native bookmark manager changes update open new-tab pages; MetroMark management changes update native bookmarks.
7. Tile right-clicks select the tile and open its app bar commands. Folder and board right-clicks open real context menus. Folder controls manage folders.
8. Destructive actions offer Undo. Preserve whole-subtree restoration, recreated-ID remapping, missing-destination recovery, and conflict guards.
9. Protect managed bookmarks and browser-owned containers. Not every folder is writable or removable.
10. The new-tab page is the manager. Do not add a separate manager view or alter the native bookmark manager UI without authorization.
11. The language setting is a presentation setting. It follows the same rules as other settings: coordinator-owned, persists across restarts, and factory reset restores the default (`auto`).

## Browser behavior and persistence

- Keep Chrome MV3 service worker and Firefox MV3 event-page background configuration browser-specific.
- Register background listeners synchronously before asynchronous initialization.
- Keep Firefox builds explicitly MV3; WXT's default Firefox target may differ.
- Feature-detect optional bookmark events and platform-specific fields.
- Coalesce source/destination layout callbacks into one cross-folder operation. Source removal during dragging is not bookmark deletion.
- Preserve local placement when native titles, URLs, or sibling order change.
- Preserve separator pass-through in the native adapter `create`: Firefox alone supports the separator type, and subtree Undo recreates existing separators through it.
- Subtree restore saves after each recreated node so a retry resumes from the recovery record's restored list instead of duplicating siblings.
- The favicon glyph cache is stale-while-revalidate: a failed refresh never overwrites a stored glyph, and the fingerprint hashes decoded 16×16 pixels, never encoded PNG bytes.
- Keep restart-critical Undo state in extension storage, not only process memory.
- Undo expires after 30 seconds. Expiry is not a secure-erasure guarantee.
- Native bookmark sync belongs to the browser. Presentation metadata is local, not a hosted sync service.

## Security and privacy

- Request only `bookmarks`, `storage`, and `declarativeNetRequestWithHostAccess` permissions, plus Chrome-only `favicon` and the `https://www.youtube-nocookie.com/*` host permission. The declarativeNetRequest permission and the host permission let the background worker set the Referer header on the YouTube embed request (see `wxt.config.ts` and `src/entrypoints/background.ts`). No scope change without approval.
- No telemetry, accounts, remote favicon services, or external font requests.
- Treat bookmark titles and URLs as untrusted data. Never interpolate them into raw HTML, SVG, or executable code.
- Raw SVG rendering is limited to the trusted bundled registry. Keep ESLint exemptions narrowly scoped.
- Preserve unsupported/unsafe URLs in the native tree, but validate before launch. Do not launch executable, data, or blob URLs.
- `src/lib/launch-url.ts` owns the launch policy: a denylist for `javascript:`, `data:`, `vbscript:`, `blob:` and `filesystem:`. Every opening path must use it. Custom handlers and other schemes stay usable; do not replace the denylist with an allowlist.
- Do not overwrite conflicting external edits during Undo or restore into a protected/missing destination without recovery handling.
- Use disposable browser profiles for verification. Never automate or modify the user's personal profile.
- Do not sign, upload, or publish extensions without explicit authorization.

## UI and accessibility

- Use Svelte runes for reactive state. Clean up subscriptions, listeners, timers, and animation callbacks.
- Use Tailwind utilities for new or changed styles. Do not add a CSS rule or `<style>` block when a utility can express the style. Use theme tokens and arbitrary values such as `border-(--line)`, `text-(--muted)`, `pt-[22px]`. Keep existing CSS only when a utility cannot express the requirement; state the reason in the commit or PR, not in a comment.
- Preserve keyboard operation, visible focus, dialog focus handling, menu navigation, and drag cancellation.
- Accessible names must include visible labels, including displayed domain text where applicable.
- Give form controls clear labels; connect hints with `aria-describedby`, not control names.
- Keep tile text readable on custom colors and preserve reduced-motion behavior.
- Mount-enter utilities (`animate-rise-enter`, `animate-pop-enter`) animate transform/scale properties only, never opacity: opacity-0 elements fail visibility checks in Storybook interaction tests.
- Dialog submission must not keep reading mutable dialog state after a successful command closes the dialog.
- Do not remove accessibility checks just to make a story pass.

## Delivery

- Build before packaging when code changes require updated browser artifacts.
- Release artifacts are gitignored scratch output. Do not commit them and never hand-edit them. Persistent deliverables are the GitHub Release assets (or the workflow artifacts) produced by the release workflow; do not rely on `release/` surviving snapshots either.
- The release workflow (`.github/workflows/release.yml`) runs on `v*` tag pushes and on manual dispatch. It runs the gate, builds, packages, verifies the checksums, creates or updates the GitHub Release for the tag (on tag pushes, or when the dispatch input `publish_release` is set) and submits the Chrome ZIP covered by `SHA256SUMS.txt` to the Chrome Web Store as a staged publish. The staged publish goes live only after you publish it in the Developer Dashboard. The `publish-chrome` job uses the `chrome-web-store` environment (required reviewer) and its secrets; the manual dispatch path can check those credentials with the `dry_run` input. On tag pushes the `changelog` job regenerates `CHANGELOG.md` with git-cliff and commits it back to `master`; the GitHub Release notes come from the same source. Use `npm run build` + `npm run package` to produce the same artifacts locally for verification.
- Commit messages follow Conventional Commits; a local `commit-msg` hook enforces them with commitlint (via the `prepare` script). `CHANGELOG.md` is generated, not hand-written: edit `cliff.toml`, then run `npm run changelog`. Release tags point at the commit before the changelog regeneration commit; if that matters, run `npm run changelog` before tagging.
- Include editable source, privacy information, and dependency notices in releases.
- Chrome Web Store submission is automated as a staged publish; it still needs review and a manual publish click in the Developer Dashboard. Firefox unsigned XPI is temporary installation; permanent standard Firefox needs Mozilla signing. The store listing itself (text, images) is manual.
- Clearly distinguish the demo preview from the installed native extension.
- Report only checks actually completed. A successful build does not imply a passing test suite or store approval.
