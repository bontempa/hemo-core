# hemo suite interface

Hemoscout, Hemodock, Hemofiles, Hemovane and HemoGate are one family. The shared styles and browser adapters live in
`assets/`; the shared browser policy lives in `browser/`. Change a shared part here, then sync the consumers.

## Rules

1. **Load order in `<head>`:** shared style, shared script, app style. The script sets the theme before the first paint.
   Hosts that embed one page use `hemocore.ui.STYLE` and `hemocore.ui.SCRIPT` (`snapshot.py APP --page --browser-wasm FILE`). Hosts that serve
   files use `ui.css` and `ui.js` (`--web`).
2. **Colours come from the shared tokens.** No literal colours in app styles, except inside artwork. Both themes must work.
   Surfaces: `--bg --card --sink --raised --track --tint`. Lines: `--line --divider`. Text: `--text --muted --dim`.
   Accent: `--blue` with `--on-blue`. Series: `--blue --purple --cyan --green --orange --red`.
   Meaning: green is fine, orange needs a look, red failed. CPU is blue, memory purple, disk cyan, network green, heat orange.
3. **Identity is the logo and the name,** in lower case. An app does not have its own accent colour.
4. **Header, left to right:** `hc-brand`, `Hemo.nav` or the main search, then `hc-end` with connection state, the app's own
   tools, theme, sign out. Icon buttons there use `Hemo.tool` and always have a name.
5. **Connection state** uses `Hemo.status`: Live, Connecting…, Paused, Offline. The reason goes in an `hc-note`, not in the header.
6. **Navigation** is `Hemo.nav`. On phones it is a bottom bar: up to five views, or four and More. Plain counts hide
   when space is short; a count that needs action gets a tone and stays visible, also on More. No select menus, no second header row.
   More reveals ordinary links. Enter or Space opens the list; Tab and Shift+Tab move normally, and arrow keys, Home and End
   can move within the list. Escape returns focus to More. Activating a link by keyboard also returns focus to More unless
   the destination takes focus; tabbing or clicking away does not move focus back.
7. **Page title** is an `hc-head`: title, short count, then controls on the right. `/` and Ctrl+K focus the search (`Hemo.searchKey`).
8. **One primary button per area.** Destructive ones use `hc-danger` and ask through `Hemo.confirm`, which names the thing
   and repeats the verb on the button. Never the browser's own `confirm` or `alert`.
9. **Feedback:** `Hemo.toast` for a finished action, `hc-note` for a condition that lasts.
10. **Words:** sentence case; "Sign in" and "Sign out"; "Refresh", "Edit", "Delete", "Cancel"; an ellipsis for work in progress.
11. Must work from 320 px, by keyboard, at 200% zoom, and with reduced motion.

## Helpers

`Hemo.icon(name)`, `tool(button, icon, label)`, `theme(button)`, `nav(mount, items)` → `select(id)`, `count(id, n, tone)`, `show(id, on)`,
`status(node, state, text)`, `toast(text, bad)`, `confirm({title, note, items, accept, danger})` → promise of true or false,
`searchKey(inputOrFunction)` handles `/` and Ctrl/Cmd+K without stealing focus from an editor or an open dialog.
To offer search inside a dialog, register its own search input (or a callback that returns it when open); shortcuts from
inside the dialog then target only that input. `/` still types normally when the search field already has focus.
An app adds its own icons with
`Object.assign(Hemo.shapes, {name: path})`. The theme is a cookie, `hemo_theme`, so one choice covers every app on the same host name. It holds
only `auto`, `dark` or `light`; servers must ignore it.

## Tests

`node tests/ui.cjs`, `node tests/browser.cjs` and `node tests/integration.cjs`; see the [verification setup](README.md#verification).
`SHOTS=DIR` also saves pictures of `tests/gallery.html`.

## Adopt the Blood browser policy

Generate from a reviewed core tree; don't hand-edit generated snapshots. Preserve `Hemo.*`, the order of the classic script,
the `mountSearch` module path and asset MIME types. `hc_version() == 1` is the private binary interface between the generated
assets and their matching policy; consumers use the existing named APIs, not raw exports. Search lowercases with the browser's
Unicode rules and compares UTF-16 code units in Blood; it neither normalizes input nor changes permission or server search rules.
`mountSearch` caches lowered row names, keeps excluded rows while an extended query narrows, and packs remaining rows into bounded
WASM batches (256 rows and 16,384 UTF-16 units per call). If the batch export is absent, a row exceeds the bound or a batch fails,
the adapter falls back to the existing single-row `hc_contains` export; it still has no JavaScript containment fallback.
The boot is synchronous because scripts already use `Hemo` before the page is parsed and the theme must apply on first paint.

For a page with restrictive CSP, allow **only** `'wasm-unsafe-eval'` in the applicable `script-src` alongside its current entries.
Never add `'unsafe-eval'`, broaden any origin allowlist, or change the inline-script policy. Apply the allowance only to documents
that actually initialize this adapter. The browser rejects WASM without it and the adapter deliberately has no JS fallback.
The policy has no WASM imports, adds no asset route or contact with a service, and works with `connect-src 'none'`. Existing HTML
using these assets but not ready for this CSP or WebAssembly must keep its previous snapshot until the host is updated.

| Consumer | Snapshot and activation gate |
| --- | --- |
| Hemofiles | `--web` at the server package root. Keep the four explicit `/hemocore/` static routes and ship the generated files. Keep the app's existing HTML WASM allowance, source-path 404s and same-origin rules. Exercise archive filter, IME/Escape, selection and theme on the joined server; distinguish member filtering from server-wide search. |
| Hemodock | `--page` at the selected package root. Keep `page.blood`'s head order. Add the WASM token to the page policy in `http.blood` and update the matching header fixture without changing other directives. Re-run the real dashboard's logs, confirmation and navigation/browser tests. |
| Hemoscout | `--page` at the server root. Update the HTML response CSP and the preview's CSP in `docs/preview.py`. Verify the nested-base preview and compiled dashboard; rerun `outcomes_ui.mjs` and `ui_settings.mjs`. |
| Hemovane | `--page` at the server root. Keep `page.blood`'s existing style/script order and add or retain the WASM token in the dashboard CSP in `serve.blood`. Test actual page startup and settings, charts and navigation. |
| HemoGate | `--page` at the Gate root. Keep standalone `gate_ui.blood` embedding the constants. Regenerate and check `suite/web/extract-ui.py` output, then update the suite admin document's `script-src` and its browser fixture. Exercise standalone and suite admin separately: a check of the inline page cannot cover the external suite script. Don't change login or proxied responses. |
| Homepage | `--web` at `blood/core`. Stage only the generated `search.js` and `search.css` into the Homepage shell (`blood/ui/build.sh`); do not overwrite the Homepage's app-owned `ui.js` or `ui.css`. Retain the app WASM allowance if a CSP is set. Bump its shell/cache identity and test an already-installed worker upgrade, then an offline container filter from the new cache. |

Node VM fixtures that evaluate the full generated script must expose `atob` and `TextEncoder` in their sandbox (plus the normal
JS `WebAssembly` intrinsic). Tests that merely extract `STYLE` and `SCRIPT` can retain their existing markers. CSP and startup
are browser gates, not something a JS extraction or native header-only test can prove.

The host owns DOM construction and attributes, focus and native events, file-row discovery/hiding, browser Unicode
lowercasing, cookie/media I/O, and timeouts. Blood tallies search results, decides `nav` visibility, disclosure and focus
transitions, gates shortcuts using browser dialog facts, and latches explicit confirmation. `nav` retains opaque caller IDs
and DOM lookup maps; `confirm` retains the native dialog and Promise lifecycle, and the host applies text and CSS classes.
The v1 WASM additions are additive; rebuild the module from the same source tree before generating either browser snapshot.
New adapters reject older modules missing those exports at boot instead of falling back to JavaScript.
