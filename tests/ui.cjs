// Contrast, layouts, keyboard use and theme sharing for assets/ui.css and assets/ui.js.
const {chromium} = require('playwright-core'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const files = {'/': ['gallery.html', 'text/html'], '/ui.css': ['../assets/ui.css', 'text/css'], '/ui.js': ['../assets/ui.js', 'text/javascript']};
const serve = () => new Promise(done => {
  const s = http.createServer((q, r) => { const f = files[q.url]; if (!f) return r.writeHead(404).end();
    r.writeHead(200, {'content-type': f[1]}).end(fs.readFileSync(path.join(__dirname, f[0]))); }).listen(0, '127.0.0.1', () => done(s));
});
(async () => {
  const one = await serve(), two = await serve(), at = s => `http://127.0.0.1:${s.address().port}/`;
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM});
  try {
    const context = await browser.newContext({colorScheme: 'dark'}), page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(at(one));
    for (const mode of ['dark', 'light']) {
      await page.evaluate(m => Hemo.setTheme(m), mode);
      const poor = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('i')), canvas = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
        const rgb = v => { probe.style.color = v; canvas.fillStyle = getComputedStyle(probe).color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = c => c.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((a, x, i) => a + x * [.2126, .7152, .0722][i], 0);
        const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); };
        const pairs = [['var(--on-blue)', 'var(--blue)'], ['var(--blue)', 'var(--tint)'], ['var(--text)', 'var(--track)'], ...['green', 'orange', 'red'].map(t => ['var(--on-blue)', `var(--${t})`])];
        for (const f of ['text', 'muted', 'dim', 'blue', 'purple', 'cyan', 'green', 'orange', 'red']) for (const b of ['bg', 'card', 'sink', 'raised']) pairs.push([`var(--${f})`, `var(--${b})`]);
        for (const t of ['green', 'orange', 'red', 'blue']) pairs.push([`var(--${t})`, `color-mix(in srgb,var(--${t}) 12%,var(--card))`]);
        const bad = pairs.map(p => [...p, ratio(...p)]).filter(p => p[2] < 4.5).map(p => p.join(' '));
        probe.remove(); return bad;
      });
      assert.deepEqual(poor, [], mode + ' contrast');
      for (const width of [320, 390, 800, 801, 999, 1000, 1440]) {
        await page.setViewportSize({width, height: 800});
        const r = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth,
          bar: [...document.querySelectorAll('.hc-nav>:is(a,button)')].filter(n => n.checkVisibility()).map(n => { const b = n.getBoundingClientRect(); return [n.textContent, b.left, b.right, b.height]; }),
          head: [...document.querySelectorAll('.hc-top .hc-brand,.hc-end>*')].map(n => { const b = n.getBoundingClientRect(); return [b.left, b.right]; }) }));
        assert.ok(r.over <= 0, `${mode} ${width}: page is ${r.over}px too wide`);
        assert.equal(r.bar.length, width <= 800 ? 5 : 7, `${width}: navigation`);
        for (const list of [r.bar.map(b => b.slice(1)), r.head]) for (let i = 1; i < list.length; i++) assert.ok(list[i][0] >= list[i - 1][1] - 1, `${mode} ${width}: overlap ${JSON.stringify(list)}`);
        if (width > 800) assert.ok(r.bar.at(-1)[2] <= r.head[1][0], `${width}: navigation meets status`);
        else assert.ok(r.bar.every(b => b[3] >= 42), 'touch height');
      }
      for (const [w, h] of [[1440, 620], [390, 844]]) if (process.env.SHOTS) { await page.setViewportSize({width: w, height: h}); await page.screenshot({path: `${process.env.SHOTS}/${mode}-${w}.png`}); }
    }
    await page.setViewportSize({width: 390, height: 844});
    await page.getByRole('button', {name: 'More'}).click();
    const menu = page.locator('.hc-menu a:visible'), badge = page.locator('.hc-nav>button>small');
    assert.deepEqual([await badge.textContent(), await badge.getAttribute('class')], ['3', 'hc-alert hc-bad']);
    assert.equal(await page.locator('.hc-nav>a small:visible').count(), 0);
    await page.evaluate(() => { views.count('activity'); views.count('processes', 2, 'warn'); });
    assert.equal(await page.locator('.hc-nav>a small:visible').textContent(), '2');
    assert.deepEqual(await menu.locator('span').allTextContents(), ['Network', 'Hardware', 'Alerts']);
    assert.ok(await menu.first().evaluate(n => n === document.activeElement));
    await page.keyboard.press('Escape');
    const moreOn = () => page.locator('.hc-nav>button').getAttribute('aria-current');
    assert.equal(await moreOn(), null);
    await page.evaluate(() => views.select('network'));
    assert.equal(await moreOn(), 'true');
    await page.setViewportSize({width: 1000, height: 800});
    await page.waitForFunction(() => !document.querySelector('.hc-nav>button').hasAttribute('aria-current'), null, {timeout: 3000});
    await page.setViewportSize({width: 390, height: 844});
    await page.waitForFunction(() => document.querySelector('.hc-nav>button').hasAttribute('aria-current'), null, {timeout: 3000});
    await page.evaluate(() => { views.select('overview'); document.querySelector('.hc-nav>button').focus(); });
    assert.equal(await moreOn(), null);
    assert.equal(await menu.count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'More3');
    await page.evaluate(() => { for (const id of ['network', 'hardware', 'alerts']) views.show(id, false); });
    assert.equal(await page.getByRole('button', {name: 'More'}).count(), 0);
    await page.setViewportSize({width: 1200, height: 800});
    await page.evaluate(() => { views.count('alerts', 0, 'bad'); views.show('alerts', true); });
    assert.equal(await page.locator('.hc-nav>a:has-text("Alerts") .hc-alert').count(), 0);
    await page.locator('#main').focus();
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'find');
    await page.keyboard.type('/x');
    assert.equal(await page.locator('#find').inputValue(), '/x');
    for (const [key, want] of [['Escape', false], ['Enter', false], ['Delete', true]]) {
      await page.locator('#del').click();
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
      if (key === 'Delete') await page.locator('dialog').getByRole('button', {name: 'Delete'}).click(); else await page.keyboard.press(key);
      await page.waitForFunction(() => !document.querySelector('dialog'));
      assert.equal(await page.evaluate(() => window.answer), want, key);
    }
    await page.locator('#go').click();
    assert.equal(await page.locator('.hc-toast').textContent(), 'Saved');
    // The choice reaches an app on another port, and an already open tab when it is shown again.
    const other = await context.newPage();
    await other.goto(at(two));
    assert.equal(await other.evaluate(() => document.documentElement.dataset.theme), 'light');
    await other.evaluate(() => Hemo.setTheme('dark'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await other.evaluate(() => Hemo.setTheme('auto'));
    await other.emulateMedia({colorScheme: 'light'});
    await other.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, {timeout: 3000});
    assert.deepEqual(errors, []);
    console.log('UI: contrast, 7 widths in 2 themes, More menu, search key, confirm, toast and shared theme OK');
  } finally { await browser.close(); one.close(); two.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
