// Local filtering only. Host owns the list, permissions and navigation.
/* HEMOCORE_BROWSER_HOST */
let policy;
export function mountSearch(slot, list, label = 'Search') {
  if (slot.childNodes.length || slot.contains(list) || list.contains(slot)) {
    throw new Error('Provide a separate empty search mount');
  }
  const hc = policy ??= bootBrowserPolicy();
  const bar = document.createElement('div');
  bar.className = 'hc-search';
  bar.setAttribute('role', 'search');
  bar.setAttribute('aria-label', label);
  const caption = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'search';
  input.name = 'filter';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = 'Filter by name…';
  caption.append(label, input);
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = 'Clear';
  const status = document.createElement('output');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  bar.append(caption, clear, status);
  slot.append(bar);

  const filtered = new Set();
  const cached = new WeakMap();
  let lastQuery = null;
  function resetRows() {
    for (const row of filtered) row.removeAttribute('data-hc-filtered');
    filtered.clear();
    lastQuery = null;
  }
  function refresh() {
    // Preserve browser Unicode lowercasing without normalization or case-fold substitution.
    const query = input.value.toLowerCase(), rows = list.querySelectorAll('[data-hc-name]');
    const facts = new Uint8Array(rows.length);
    const incremental = lastQuery !== null && query.startsWith(lastQuery);
    const pending = [], names = [];
    for (const [i, row] of rows.entries()) {
      if (row.hidden) {
        if (filtered.delete(row)) row.removeAttribute('data-hc-filtered');
        continue;
      }
      const raw = row.dataset.hcName;
      let record = cached.get(row);
      const changed = !record || record.name !== raw;
      if (changed) {
        record = { name: raw, lower: raw.toLowerCase() };
        cached.set(row, record);
      }
      if (incremental && !changed && filtered.has(row)) {
        facts[i] = 1;
        continue;
      }
      facts[i] = 1;
      pending.push(i, row);
      names.push(record.lower);
    }
    if (names.length) {
      const matches = hc.searchMatches(names, query);
      for (let i = 0; i < names.length; i++) {
        const row = pending[i * 2 + 1];
        if (matches[i]) {
          facts[pending[i * 2]] = 2;
          if (filtered.delete(row)) row.removeAttribute('data-hc-filtered');
        } else if (!filtered.has(row)) {
          filtered.add(row);
          row.setAttribute('data-hc-filtered', '');
        }
      }
    }
    for (const row of [...filtered]) {
      if (!list.contains(row) || !row.hasAttribute('data-hc-name')) {
        row.removeAttribute('data-hc-filtered');
        filtered.delete(row);
      }
    }
    lastQuery = query;
    const [total, matched] = hc.searchTally(facts);
    status.textContent = ['No items', 'No matches', `${matched} of ${total}`][hc.searchSummary(total, matched)];
  }
  function reset() {
    input.value = '';
    refresh();
    input.focus();
  }
  input.addEventListener('input', refresh);
  input.addEventListener('keydown', event => {
    if (hc.searchEscape(event.key === 'Escape', event.isComposing, !!input.value)) {
      event.preventDefault();
      event.stopPropagation();
      reset();
    }
  });
  clear.addEventListener('click', reset);
  refresh();
  return { refresh, destroy() { resetRows(); bar.remove(); } };
}
