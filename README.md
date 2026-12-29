# hemo-core

[![CI](https://github.com/bontempa/hemo-core/actions/workflows/ci.yml/badge.svg)](https://github.com/bontempa/hemo-core/actions/workflows/ci.yml) · [Interface guide](UI.md) · [MIT](LICENSE)

Shared Blood utilities and browser components for Hemo Suite developers. Each app checks in a verified copy of the parts it uses, so a built app does not need a running service or a checkout of this repository.

[Hemo Suite](https://github.com/bontempa/hemo-suite) · [Hemodock](https://github.com/bontempa/hemodock) · [Hemofiles](https://github.com/bontempa/hemofiles) · [HemoGate](https://github.com/bontempa/hemogate) · [Hemoscout](https://github.com/bontempa/hemoscout) · [Hemovane](https://github.com/bontempa/hemovane)

Use `snapshot.py` to copy the helpers into a Blood package. Choose `--web` for separate CSS and JavaScript, `--page` for a single embedded page, or neither for the Blood helpers alone.

Pure source for Blood 0.0.25. No entry point, host effects, FFI grants or external packages. Only the bundled standard library is used, so there is no dependency lock to generate here. Keep each application’s existing manifest and lockfile; pin any of its upstream `anomalyco/blood` packages to `427981f4d5a53da52eaa1f70b75170bd23c2de46`. Neither an interpreter nor a checkout of core is needed by a built application.

## Create and verify a snapshot

From this directory, point `APP` at the actual package containing `package.blood`, not necessarily the repository root. Use a clean working copy. For example, to include the web assets used by Hemofiles:

```sh
python3 -B snapshot.py "$APP" --web
python3 -B snapshot.py "$APP" --web --check
(cd "$APP/hemocore" && sha256sum -c SHA256SUMS)
```

The `--page` mode adds a generated `ui.blood` for an embedded dashboard, as used by HemoGate. A snapshot is a new `hemocore/` subtree with the six namespaces, optional static assets and sorted checksums. The printed ID hashes that manifest, not timestamps or paths. Track this subtree with the app. To upgrade, first move the old subtree **outside** the package, generate the new one, review the diff and test the host. The script refuses existing destinations and does not merge local edits. `--check` compares file names and bytes with this checkout. No manifest edit or runtime search path is needed. Make sure packaging scripts include nested sources. Serve only the web assets, never a whole source directory.

## Contracts and opt-in adapters

Use dotted names directly. For example, `let port = hemocore.config.bounded(text, 1, 65535) ?? return 2`. Defaults apply only to absent settings. Do not relax an existing host policy to match these helpers.

- `hemocore.config.bounded(raw, low, high)` → `Option<u64>` inclusive, 1–20 ASCII decimal digits only; `flag(raw)` → `Option<bool>` accepts exactly 1/0, true/false or on/off. No trimming, implicit fallback or secret-bearing errors.
- `hemocore.log.line(.Request, status, elapsed_ms, detail)` → one JSON object without newline. Event alternatives: `.Startup`, `.Refresh`, `.Scan`, `.Storage`. Any nonempty detail is replaced wholesale. Pass actual status and duration, never identifiers or secret numbers. Host owns sink and timestamps.
- `hemocore.http.health(ready)` → `Reply { status, body, content_type, cache_control }` with 200/503 and JSON `ok`. `json(status, value)` → optional reply for body-bearing final statuses. `content_length(raw, limit)` → optional bounded length. Host owns framing, duplicate headers, streaming caps, HEAD handling, routing and auth. Map to existing wire formats; do not replace a richer health endpoint.
- `hemocore.metrics.append(mut rows, Sample { at, value }, capacity)` → bool. Start empty or use `restore(std.json.encode(rows), capacity)`; capacities 1–4096. Oldest first, equal time replaces latest, earlier input refused, drop oldest when full. `delta(first, last)` returns no value across resets or invalid intervals. This is a small rolling window, not a persistent store.
- `hemocore.cache.pack(key, now, payload)` → optional canonical JSON string; `reopen(raw, expected_key, now, ttl)` → optional `Record` with `.payload`. Nonempty key ≤512 bytes, payload ≤1 MiB. Time units must agree. Future, expired (age ≥ TTL), malformed, mismatched and noncanonical records miss. Scope keys to user, resource and generation; invalidate on change. Not authentication or encryption. Bound reads before decoding; host owns atomic persistence. Only for new rebuildable caches, not existing database formats.
- `hemocore.index.entry(relative, exclusions)` → optional display entry. Slash-relative UTF-8, ≤4096 bytes, no empty/dot/parent/NUL components. Exact excluded component names hide a subtree from `search(rows, query, offset, limit)` → optional page of stable zero-based `indices` and `more`. Literal lowercase substring on relative path, empty query lists included entries, ≤512 query bytes, limit 1–1000. No Unicode normalization or fuzzy matching. `add_size(total, child)` sums optional bytes independently of exclusions, propagating unknowns and overflow. Never open paths based on this metadata; retain host descriptor checks and invalidation.

## Suite interface

The look and behaviour shared by the hemo apps: see [UI.md](UI.md).

## Local search UI

Load `search.css` and use this in the host’s browser module:

```js
import {mountSearch} from './search.js';
const filter = mountSearch(emptySlot, listElement, 'Find files');
// Set row.dataset.hcName = displayName when rendering authorized rows.
filter.refresh(); // after host updates
// filter.destroy() before unmount
```

Use a separate empty mount outside forms, and nonnested `[data-hc-name]` rows. Reserve `data-hc-filtered` for core. Existing `hidden` rows are skipped; only include already-authorized names. Search is a local view of loaded rows, not recursive server search or a privacy boundary. Keep the host’s own remote search, permissions and actions. Clear and Escape return focus to the field. Theme tokens: `--hc-panel`, `--hc-text`; retest contrast after overrides. Bump the host’s static cache identity when activating.

## Verification

With Blood 0.0.25, private physical `BLOOD_CACHE_DIR` and disposable `TMPDIR` outside the checkout, run:

```sh
blood check && blood lint && blood test && python3 -B tests/consumer.py
```

The temporary package builds a native release, writes a fictional history, reopens it in another process and rejects damaged bytes. Python is only a test and sync tool. For UI tests use Node with `playwright-core` resolvable and `CHROMIUM` pointing to a local Chrome executable: `node tests/browser.cjs` and `node tests/ui.cjs`. All browser requests are intercepted locally. Application activation, endpoint parity, installed-shell upgrades and app-specific tests belong in the consuming application.