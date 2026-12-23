# MetroMark

Chrome/Firefox MV3 extension that replaces the new tab with a MetroMark bookmark launcher and manager. Browser bookmarks are the source of truth. The web preview uses isolated sample data.

## Map

- `src/App.svelte`: workspace state, menus and dialogs, search, navigation, drag-layout batching.
- `src/lib/coordinator.ts`: serialized commands, native-event reconciliation, persistence, durable Undo.
- `src/lib/tree.ts`: bookmark projection, ancestry, protection rules, tile presentation, URL validation.
- `src/lib/adapters/`: `native.ts` for browser bookmark and storage APIs plus background messaging, `preview.ts` for isolated demo persistence.
- `src/lib/layout.ts`: re-export shim. The implementation is `src/lib/layout-constants.ts`.
- `src/lib/components/`: atoms, molecules and organisms. shadcn-svelte primitives live in `ui/` and stay registry-managed.
- `docs/atomic-design.md`: component hierarchy and presentational boundary.
- `src/entrypoints/`: new-tab override and background coordinator.
- `tests/`, `e2e/`, `scripts/`: unit tests, Playwright preview tests, packaging and Firefox verification.

Bookmark mutations go through coordinator commands. Browser API details stay in adapters. Presentation logic stays out of the coordinator. Identify bookmarks and folders by browser IDs, not by title or a fixed root ID.

`getContext` in `src/lib/shaders/pipeline.ts` binds the canvas directly: try `webgl2`, then `webgl`. Keep it as direct calls. The WebGL2 context is a sibling type of `WebGLRenderingContext`, so an `instanceof WebGLRenderingContext` branch always fails and returns null.

`src/lib/youtube-bridge.ts`: the bridge pings `listening` in both widget shapes, alternating by index, because widget builds differ. `toggle()` flips on `#intent`, not the lagging `playerState`, or a double-click pauses twice.

## Invariants

- Browser containers such as Bookmarks Bar/Toolbar, Other Bookmarks and Bookmarks Menu stay separate named folders.
- A group is one folder marked in `AppData.groups`. A marked folder renders as its own grid and is not a tile in its parent.
- The current folder is the first group. Following groups are its marked direct children in native order. Groups are one level: a marked folder inside a group is a plain tile, and a folder inside a group cannot be marked as a group. Plain folders are tiles that navigate.
- Groups render flat: no tile panel nests inside another. Breadcrumb crumbs for marked folders are not navigable.
- Within-folder dragging changes local layout metadata only and leaves native sibling order intact. Cross-folder dragging moves the bookmark into the destination folder. The Move to folder dialog is the keyboard alternative.
- Native bookmark manager changes reach open new-tab pages, and MetroMark changes reach native bookmarks.
- A tile right-click selects the tile and opens its app bar. Folder and board right-clicks open real context menus.
- Destructive actions offer Undo. Undo keeps whole-subtree restoration, recreated-ID remapping, missing-destination recovery and conflict guards.
- Managed bookmarks and browser-owned containers are protected. Some folders are read-only.
- The new-tab page is the manager. There is no separate manager view.
- Keep the Chrome MV3 service worker and the Firefox MV3 event page browser-specific. Register background listeners synchronously, before asynchronous initialization.
- Feature-detect optional bookmark events and platform-specific fields.
- Coalesce the source and destination layout callbacks of a cross-folder drag into one operation. A source removal during dragging is not a bookmark deletion.
- Preserve local placement when native titles, URLs or sibling order change.
- The native adapter `create` passes separators through: Firefox alone supports the separator type, and subtree Undo recreates separators through it.
- Subtree restore saves after each recreated node, so a retry resumes from the recovery record instead of duplicating siblings.
- Keep restart-critical Undo state in extension storage, not only in process memory.
- Undo expires after 30 seconds. Expiry is not a secure-erasure guarantee.
- Native bookmark sync belongs to the browser. Presentation metadata is local.
- The favicon glyph cache is stale-while-revalidate: a failed refresh keeps the stored glyph, and the fingerprint hashes decoded 16x16 pixels, never encoded PNG bytes.

## Trust

- Permissions stay at the current scope: bookmarks, storage and declarativeNetRequestWithHostAccess, plus the Chrome favicon permission and the YouTube nocookie host. No scope change without approval.
- No telemetry, accounts, remote favicon services or external font requests.
- Bookmark titles and URLs are untrusted data. Keep them out of raw HTML, SVG and executable code. Raw SVG rendering stays limited to the trusted bundled registry.
- Preserve unsupported URLs in the native tree and validate before launch. `src/lib/launch-url.ts` owns the policy: a scheme denylist, not an allowlist, so custom handlers stay usable.
- Undo and restore never overwrite conflicting external edits, and never write into a protected or missing destination without recovery handling.
- Verify in disposable browser profiles. Never automate or modify the personal profile.
- Signing, uploading and publishing need explicit authorization.

## Interface

- Use Svelte runes and clean up subscriptions, listeners, timers and animation callbacks.
- Preserve keyboard operation, visible focus, dialog focus handling, menu navigation and drag cancellation.
- Accessible names include the visible label, including the displayed domain.
- Form controls get clear labels. Hints connect through `aria-describedby`.
- Tile text stays readable on custom colors. Reduced motion keeps working.
- Dialog submission stops reading mutable dialog state once a command succeeds and closes the dialog.
- An accessibility check stays in place even when a story fails.

## Workflows

### Theming

- `src/lib/themes.ts` is the single source for palettes and labels. Everything else derives from it.
- Add a theme: add one entry to `THEMES`, run `npm run generate:themes`, commit the generated regions.
- Remove or rename a theme: change the same entry and regenerate. Stale saved selections fall back to the defaults.
- The generated regions in `src/styles.css` and `public/init-mode.js` have one writer: the generator.
- Defaults come from the `DEFAULT_*` constants in `src/lib/themes.ts`, not from consumers.
- `public/init-mode.js` stays an external pre-paint script: extension CSP blocks the inline script. Keep its hand-written logic intact.

### Localization

- typesafe-i18n is the only mechanism. The base locale is `en` in `src/i18n/en/index.ts`. Every user-facing string is a key there and in each translated locale.
- Svelte components: `import LL from '$i18n/i18n-svelte'` and use `{$LL.section.key()}`.
- Modules: `getT().section.key()` at the point of use.
- The generated `src/i18n/i18n-*.ts` files have one writer: the generator.
- The language setting is `auto` or an explicit locale. It is coordinator-owned, an explicit choice wins over `auto`, and factory reset restores `auto`.
- `applyLocale()` keeps the store, module state and `<html lang>` in sync. Keep its call sites.

## Shipping

- Build before packaging: `npm run build`, then `npm run package`.
- Release artifacts are scratch output. Never commit or hand-edit them. The GitHub Release assets are the deliverable.
- The release workflow runs on `v*` tags and manual dispatch. It runs the gate, builds, packages, verifies checksums, publishes the Release and stages the Chrome Web Store upload. The staged upload goes live only after a manual publish in the Developer Dashboard.
- `CHANGELOG.md` is generated from `cliff.toml` by git-cliff. Commit messages follow Conventional Commits.
- Releases include editable source, privacy information and dependency notices.
- Firefox accepts an unsigned XPI only temporarily. Standard distribution needs Mozilla signing.
- The demo preview and the installed extension are clearly distinct.
- Report only checks that actually completed.

## Commands that surprise

- `npm test` runs only the unit project. `npm run test:stories` and `npm run test:e2e` are separate.
- CI runs `check`, `lint`, `knip`, unit tests, Storybook tests and the build. It does not run e2e.
- One unit test: `npx vitest run --project unit tests/<file>.test.ts`.
- `npm run dev` serves the isolated preview. `npm run dev:chrome` and `npm run dev:firefox` run the extension.
- `node scripts/test-firefox.mjs` needs a Firefox build and network access for geckodriver.
