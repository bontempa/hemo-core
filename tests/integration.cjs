// Drive both production adapter forms, including the bytes emitted by native Blood.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const ui = fs.readFileSync(process.env.HEMOCORE_PAGE_EXPORT, 'utf8');
const search = fs.readFileSync(path.join(process.env.HEMOCORE_ASSETS, 'search.js'));
const page = `<!doctype html><meta charset=utf-8>${ui}
<nav id="nav"></nav><input id="find"><div id="slot"></div><section id="items">
<button data-hc-name="Hidden first" hidden>Hidden first</button></section>
<script type="module">
import {mountSearch} from '/search.js';
const $ = s => document.querySelector(s);
window.navFixture = Hemo.nav($('#nav'), [
  ...['One', 'Two', 'Three', 'Four', 'Five'].map(id => ({id, title:id})),
  {id:'Pinned', title:'Pinned', more:true}
]);
Hemo.searchKey($('#find'));
window.filterFixture = mountSearch($('#slot'), $('#items'));
</script>`;

(async () => {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    const wasm = req.url !== '/blocked' ? " 'wasm-unsafe-eval'" : '';
    res.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'self' 'unsafe-inline'${wasm}; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'`);
    if (req.url === '/ok' || req.url === '/blocked') return res.writeHead(200, {'Content-Type':'text/html'}).end(page);
    if (req.url === '/search.js') return res.writeHead(200, {'Content-Type':'text/javascript', 'X-Content-Type-Options':'nosniff'}).end(search);
    return res.writeHead(404).end();
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  let browser;
  try {
    browser = await chromium.launch({executablePath: process.env.CHROMIUM});
    const p = await browser.newPage({viewport:{width:390,height:800}});
    await p.addInitScript(() => {
      window.bloodInstances = 0;
      window.bloodCalls = [];
      WebAssembly.Instance = new Proxy(WebAssembly.Instance, {construct(target, args) {
        const {exports} = Reflect.construct(target, args);
        if (exports.hc_version) ++window.bloodInstances;
        return {exports: Object.fromEntries(Object.entries(exports).map(([name, value]) =>
          [name, !name.startsWith('hc_') ? value : (...a) => { window.bloodCalls.push(name); return value(...a); }]))};
      }});
    });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const root = `http://127.0.0.1:${server.address().port}`;
    await p.goto(root + '/ok');
    const input = p.getByRole('searchbox');
    await input.waitFor();
    assert.equal(await p.locator('output').textContent(), 'No items');
    await p.evaluate(() => {
      const node = document.createElement('button');
      node.dataset.hcName = node.textContent = 'Aİ 𐐀 ﬁ';
      items.append(node);
      filterFixture.refresh();
      navFixture.select('Five');
      navFixture.count('Five', 2, 'warn');
      navFixture.count('Pinned', 3, 'bad');
      Hemo.setTheme('light');
      Hemo.setTheme('unknown');
    });
    assert.equal(await p.locator('html').getAttribute('data-theme'), 'light');
    const more = p.locator('#nav button');
    assert.equal(await more.getAttribute('aria-current'), 'true');
    assert.equal(await more.locator('.hc-bad').textContent(), '5');
    await more.press('ArrowDown');
    assert.equal(await p.locator(':focus').textContent(), 'Five2');
    await p.keyboard.press('Escape');
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await more.click();
    assert.equal(await more.getAttribute('aria-expanded'), 'true');
    await p.setViewportSize({width: 900, height:800});
    await p.waitForFunction(() => document.activeElement?.parentElement?.id === 'nav' && document.activeElement.hash === '#Five');
    await p.setViewportSize({width: 390, height:800});
    await input.fill('i\u0307 𐐨');
    assert.equal(await p.locator('output').textContent(), '1 of 1');
    await input.fill('fi');
    assert.equal(await p.locator('output').textContent(), 'No matches');
    assert.equal(await input.evaluate(el => el.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', isComposing:true, bubbles:true, cancelable:true}))), true);
    assert.equal(await input.inputValue(), 'fi');
    await input.press('Escape');
    assert.equal(await p.locator('output').textContent(), '1 of 1');
    await p.locator('body').click({position:{x:3,y:3}});
    await p.keyboard.press('/');
    assert.equal(await p.locator(':focus').getAttribute('id'), 'find');
    await p.locator('body').click({position:{x:3,y:3}});
    await p.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', {key:'K', ctrlKey:true, bubbles:true, cancelable:true})));
    assert.equal(await p.locator(':focus').getAttribute('id'), 'find');
    assert.deepEqual(errors, []);
    const used = await p.evaluate(() => ({instances:bloodInstances, calls:[...new Set(bloodCalls)]}));
    assert.equal(used.instances, 2);
    for (const op of ['theme_light','nav_layout','nav_badge','nav_key','nav_disclosure','nav_focus','nav_menu','nav_alert',
      'contains','search_summary','search_escape','shortcut','shortcut_target'])
      assert.ok(used.calls.includes('hc_' + op), op);
    assert.deepEqual(requests.filter(url => url !== '/favicon.ico'), ['/ok','/search.js']);
    await p.goto(root + '/blocked');
    assert.equal(await p.evaluate(() => typeof Hemo), 'undefined');
    assert.match(errors.join('\n'), /WebAssembly|wasm-unsafe-eval/);
    console.log('Native-emitted UI and static search called 13 Blood operations; strict CSP, no runtime fetch and fail-closed startup verified');
  } finally {
    if (browser) await browser.close();
    await new Promise(done => server.close(done));
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
