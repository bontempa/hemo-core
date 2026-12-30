// Inlined into the classic UI script and the standalone search module by snapshot.py.
// No fetch, eval, JS fallback, global registration or mutable caller memory.
function bootBrowserPolicy() {
  const bytes = Uint8Array.from(atob('__HEMOCORE_BROWSER_WASM__'), char => char.charCodeAt(0));
  const ex = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
  ex.__wasm_call_ctors();
  if (ex.hc_version() !== 1) throw new Error('Incompatible hemo-core browser ABI');
  for (const name of ['hc_nav_visibility', 'hc_search_tally', 'hc_confirm_accepted', 'hc_shortcut_dialog']) {
    if (typeof ex[name] !== 'function') throw new Error('Regenerate assets with matching hemo-core browser WASM');
  }
  const utf8 = new TextEncoder();
  let ptr = 0, capacity = 0;
  function scratch(size) {
    if (size > capacity || !ptr) {
      if (ptr) ex.blood_free(ptr, capacity);
      ptr = 0;
      capacity = Math.max(64, size);
      ptr = ex.blood_alloc(capacity, 16) >>> 0;
      if (!ptr) throw new Error('Out of hemo-core browser memory');
    }
    return new Uint8Array(ex.memory.buffer, ptr, size);
  }
  function textCall(fn, value, ...args) {
    const input = utf8.encode(value);
    scratch(input.length).set(input);
    return fn(ptr, input.length, ...args);
  }
  function writeUnits(view, start, text) {
    for (let i = 0; i < text.length; i++) view.setUint16(start + i * 2, text.charCodeAt(i), true);
  }
  return {
    contains(value, query) {
      const n = value.length * 2, q = query.length * 2;
      const memory = scratch(n + q);
      const view = new DataView(memory.buffer, ptr, memory.byteLength);
      writeUnits(view, 0, value);
      writeUnits(view, n, query);
      return !!ex.hc_contains(ptr, n, ptr + n, q);
    },
    navLayout(rows, counts, compact) {
      const n = rows.length, offset = Math.ceil(n * 2 / 8) * 8;
      const memory = scratch(offset + 8 * n);
      memory.set(rows);
      const view = new DataView(memory.buffer, ptr + offset, 8 * n);
      for (let i = 0; i < n; ++i) view.setFloat64(i * 8, counts[i], true);
      const tone = ex.hc_nav_layout(ptr, n, ptr + n, n, compact);
      const total = ex.hc_nav_badge(ptr + n, n, ptr + offset, n);
      const menu = ex.hc_nav_menu(ptr + n, n);
      return { layout: memory.slice(n, 2 * n), tone, total, menu };
    },
    navKey: ex.hc_nav_key,
    navFocus: ex.hc_nav_focus,
    navDisclosure: ex.hc_nav_disclosure,
    navVisibility: ex.hc_nav_visibility,
    navAlert: ex.hc_nav_alert,
    searchTally(rows) {
      const n = rows.length, offset = Math.ceil(n / 4) * 4;
      const memory = scratch(offset + 8);
      memory.set(rows);
      ex.hc_search_tally(ptr, n, ptr + offset, 2);
      const view = new DataView(memory.buffer, ptr + offset, 8);
      return [view.getUint32(0, true), view.getUint32(4, true)];
    },
    searchSummary: ex.hc_search_summary,
    searchEscape: ex.hc_search_escape,
    themeMode: value => textCall(ex.hc_theme_mode, value),
    themeNext: ex.hc_theme_next,
    themeLight: ex.hc_theme_light,
    status: name => textCall(ex.hc_status, name),
    toastMs: ex.hc_toast_ms,
    confirmAccepted: ex.hc_confirm_accepted,
    shortcut: (key, ...args) => textCall(ex.hc_shortcut, key, ...args),
    shortcutDialog: ex.hc_shortcut_dialog,
    shortcutTarget: ex.hc_shortcut_target
  };
}
