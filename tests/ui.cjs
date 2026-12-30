// Contrast, layouts, keyboard use and theme sharing for assets/ui.css and assets/ui.js.
const {chromium} = require('playwright-core'), assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const assets = process.env.HEMOCORE_ASSETS;
assert(assets, 'Set HEMOCORE_ASSETS to a generated --web snapshot');
const files = {'/': [path.join(__dirname, 'gallery.html'), 'text/html'], '/ui.css': [path.join(assets, 'ui.css'), 'text/css'], '/ui.js': [path.join(assets, 'ui.js'), 'text/javascript']};
const serve = () => new Promise(done => {
  const s = http.createServer((q, r) => { const f = files[q.url]; if (!f) return r.writeHead(404).end();
    r.writeHead(200, {'content-type': f[1]}).end(fs.readFileSync(f[0])); }).listen(0, '127.0.0.1', () => done(s));
});
(async () => {
  const one = await serve(), two = await serve(), at = s => `http://127.0.0.1:${s.address().port}/`;
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM});
  try {
    const context = await browser.newContext({colorScheme: 'dark'}), page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(at(one));
    const ring = (locator, {inset = true, within = false} = {}) => locator.evaluate((el, {inset, within}) => {
      const s = getComputedStyle(el);
      return el.matches(within ? ':focus-within' : ':focus-visible') && s.outlineStyle === 'solid' && parseFloat(s.outlineWidth) >= 2 &&
        (!inset || parseFloat(s.outlineOffset) < 0) && s.outlineColor !== 'rgba(0, 0, 0, 0)';
    }, {inset, within});
    for (const mode of ['dark', 'light']) {
      await page.evaluate(m => Hemo.setTheme(m), mode);
      await page.locator('#del').hover();
      const {bad, dangerHover} = await page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement('i')), canvas = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
        const rgb = v => { probe.style.color = v; canvas.fillStyle = getComputedStyle(probe).color; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = c => c.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((a, x, i) => a + x * [.2126, .7152, .0722][i], 0);
        const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + .05) / (y + .05); };
        const pairs = [['var(--on-blue)', 'var(--blue)'], ['var(--blue)', 'var(--tint)'], ['var(--text)', 'var(--track)'], ...['green', 'orange', 'red'].map(t => ['var(--on-blue)', `var(--${t})`])];
        for (const f of ['text', 'muted', 'dim', 'blue', 'purple', 'cyan', 'green', 'orange', 'red']) for (const b of ['bg', 'card', 'sink', 'raised']) pairs.push([`var(--${f})`, `var(--${b})`]);
        for (const t of ['green', 'orange', 'red', 'blue']) pairs.push([`var(--${t})`, `color-mix(in srgb,var(--${t}) 12%,var(--card))`]);
        const danger = getComputedStyle(document.querySelector('#del:hover'));
        const dangerHover = ratio(danger.color, danger.backgroundColor);
        const notice = getComputedStyle(document.querySelector('.hc-note'));
        pairs.push([notice.color, notice.backgroundColor]);
        const bad = pairs.map(p => [...p, ratio(...p)]).filter(p => p[2] < 4.5).map(p => p.join(' '));
        probe.remove(); return {bad, dangerHover};
      });
      assert.deepEqual(bad, [], mode + ' contrast');
      assert.ok(dangerHover >= 4.5, `${mode} danger hover contrast: ${dangerHover.toFixed(2)}:1`);
      console.log(`${mode} danger hover: ${dangerHover.toFixed(2)}:1`);
      await page.mouse.move(0, 0);
      // Alerts is the last desktop link, flush with the end of the nav.
      await page.evaluate(() => views.select('alerts'));
      for (const width of [320, 390, 800, 801, 999, 1000, 1440]) {
        await page.setViewportSize({width, height: 800});
        await page.waitForFunction(count => [...document.querySelectorAll('.hc-nav>:is(a,button)')].filter(n => n.checkVisibility()).length === count,
          width <= 800 ? 5 : 7, {timeout: 3000});
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
        const r = await page.evaluate(() => {
          const nav = document.querySelector('.hc-nav');
          const visible = [...nav.children].filter(n => n.matches('a,button') && n.checkVisibility());
          const last = visible.at(-1);
          return {over: document.documentElement.scrollWidth - innerWidth,
            bar: visible.map(n => { const b = n.getBoundingClientRect(); return [n.textContent, b.left, b.right, b.height]; }),
            head: [...document.querySelectorAll('.hc-top .hc-brand,.hc-end>*')].map(n => { const b = n.getBoundingClientRect(); return [b.left, b.right]; }),
            nav: {client: nav.clientWidth, scroll: nav.scrollWidth, right: nav.getBoundingClientRect().right,
              lastIsActive: last.matches('a[href="#alerts"][aria-current="page"]')}};
        });
        assert.ok(r.over <= 0, `${mode} ${width}: page is ${r.over}px too wide`);
        assert.equal(r.bar.length, width <= 800 ? 5 : 7, `${width}: navigation`);
        for (const list of [r.bar.map(b => b.slice(1)), r.head]) for (let i = 1; i < list.length; i++) assert.ok(list[i][0] >= list[i - 1][1] - 1, `${mode} ${width}: overlap ${JSON.stringify(list)}`);
        if (width > 800) {
          assert.ok(r.bar.at(-1)[2] <= r.head[1][0], `${width}: navigation meets status`);
          assert.ok(r.nav.lastIsActive && Math.abs(r.nav.right - r.bar.at(-1)[2]) < 1,
            `${mode} ${width}: current last destination has no trailing padding`);
          assert.equal(r.nav.scroll, r.nav.client, `${mode} ${width}: last destination must not overflow the nav`);
        }
        else assert.ok(r.bar.every(b => b[3] >= 42), 'touch height');
        if (width <= 390) assert.ok(await page.locator('.hc-head').evaluate(el => {
          const [seg, search] = [...el.querySelectorAll('.hc-seg, .hc-find')].map(n => n.getBoundingClientRect());
          return search.top >= seg.bottom && search.width >= el.clientWidth - 1;
        }), `${mode} ${width}: search uses a full row below the range control`);
      }
      for (const [width, height] of [[1440, 620], [390, 844]]) {
        await page.setViewportSize({width, height});
        await page.goto(at(one));
        const current = page.locator('.hc-nav>a[aria-current=page]'), skip = page.getByRole('link', {name: 'Skip to content'});
        await current.waitFor();
        await page.keyboard.press('Tab');
        assert.ok(await ring(skip, {inset: false}), `${mode} ${width}: keyboard reaches skip link`);
        await page.keyboard.press('Enter');
        assert.ok(await ring(page.locator('#main')), `${mode} ${width}: skip gives main visible keyboard focus`);
        await page.keyboard.press('Control+k');
        assert.ok(await ring(page.locator('.hc-find'), {within: true, inset: false}), `${mode} ${width}: search wrapper shows focus`);
        await current.focus();
        assert.ok(await ring(current), `${mode} ${width}: current destination remains visibly focusable`);
        const chip = () => current.evaluate(el => [getComputedStyle(el, '::before').backgroundColor, getComputedStyle(el, '::after').borderTopWidth]);
        const [fill, marker] = await chip();
        assert.notEqual(fill, 'rgba(0, 0, 0, 0)');
        assert.equal(marker, '2px');
        await current.hover();
        assert.deepEqual(await chip(), [fill, marker], 'hover does not erase current destination');
        await page.mouse.move(0, 0);
        if (process.env.SHOTS) {
          await page.goto(at(one));
          await page.screenshot({path: `${process.env.SHOTS}/${mode}-${width}.png`});
        }
      }
      await page.setViewportSize({width: 780, height: 390});
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets: {left: 44, right: 31}});
      await page.getByRole('button', {name: 'More'}).press('Enter');
      const moreMenu = page.locator('.hc-menu');
      assert.deepEqual(await moreMenu.evaluate(el => {
        const b = el.getBoundingClientRect(); return [b.left, innerWidth - b.right];
      }), [44, 31], `${mode}: landscape More respects asymmetric safe areas`);
      assert.ok(await ring(moreMenu.getByRole('link', {name: 'Network'})), `${mode}: More link has keyboard focus`);
      await page.keyboard.press('Enter');
      const more = page.getByRole('button', {name: 'More'});
      await page.waitForFunction(() => location.hash === '#network' && views.current === 'network');
      assert.equal(await more.getAttribute('aria-current'), 'true');
      await more.press('Enter');
      assert.equal(await moreMenu.getByRole('link', {name: 'Network'}).getAttribute('aria-current'), 'page');
      await page.keyboard.press('Escape');
      await cdp.send('Emulation.setSafeAreaInsetsOverride', {insets: {}});
      await cdp.detach();
      await page.goto(at(one));
    }
    await page.setViewportSize({width: 390, height: 844});
    const more = page.getByRole('button', {name: 'More'}), focused = loc => loc.evaluate(n => n === document.activeElement);
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await more.press('Enter');
    assert.equal(await more.getAttribute('aria-expanded'), 'true');
    assert.equal(await more.getAttribute('aria-controls'), 'views-more');
    assert.match(await page.getByRole('navigation', {name: 'Views'}).ariaSnapshot(), /button "More.*\[expanded\]/);
    const menu = page.locator('.hc-menu a:visible'), badge = page.locator('.hc-nav>button>small');
    assert.deepEqual([await badge.textContent(), await badge.getAttribute('class')], ['3', 'hc-alert hc-bad']);
    assert.equal(await page.locator('.hc-nav>a small:visible').count(), 0);
    await page.evaluate(() => { views.count('activity'); views.count('processes', 2, 'warn'); });
    assert.equal(await page.locator('.hc-nav>a small:visible').textContent(), '2');
    assert.deepEqual(await menu.locator('span').allTextContents(), ['Network', 'Hardware', 'Alerts']);
    const network = page.getByRole('link', {name: 'Network'}), alerts = page.getByRole('link', {name: /^Alerts/});
    assert.ok(await focused(network));
    await page.keyboard.press('ArrowUp');
    assert.ok(await focused(alerts));
    await page.keyboard.press('Home');
    assert.ok(await focused(network));
    await page.evaluate(() => document.addEventListener('keydown', e => { if (e.key === 'Escape') window.escapes = (window.escapes || 0) + 1; }));
    await page.keyboard.press('Escape');
    assert.ok(await focused(more));
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    assert.equal(await menu.count(), 0);
    assert.equal(await page.evaluate(() => window.escapes || 0), 0, 'More handled its own Escape');
    await page.keyboard.press('ArrowUp');
    assert.ok(await focused(alerts));
    await page.keyboard.press('Tab');
    assert.ok(await focused(page.locator('#theme')));
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.escapes), 1, 'Escape outside More remains available');
    await more.press('Space');
    await page.keyboard.press('Shift+Tab');
    assert.ok(await focused(more));
    await page.keyboard.press('Shift+Tab');
    assert.ok(await focused(page.getByRole('link', {name: 'Storage'})));
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await more.click();
    await page.locator('#theme').click();
    assert.ok(await focused(page.locator('#theme')));
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await page.evaluate(() => Hemo.setTheme('light'));
    const moreOn = () => page.locator('.hc-nav>button').getAttribute('aria-current');
    assert.equal(await moreOn(), null);
    await more.press('Enter');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#network' && views.current === 'network');
    assert.ok(await focused(more), 'keyboard activation preserves navigation focus');
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    assert.equal(await moreOn(), 'true');
    await more.press('Enter');
    await page.setViewportSize({width: 1000, height: 800});
    await page.waitForFunction(() => !document.querySelector('.hc-nav>button').hasAttribute('aria-current'), null, {timeout: 3000});
    assert.ok(await focused(network), 'resize hands focus to the visible copy');
    assert.equal(await menu.count(), 0);
    await page.setViewportSize({width: 390, height: 844});
    await page.waitForFunction(() => document.querySelector('.hc-nav>button').hasAttribute('aria-current'), null, {timeout: 3000});
    // A phone-only More must close when its last links move into the desktop bar.
    const moreButton = page.locator('.hc-nav>button');
    const overflow = page.locator('.hc-menu');
    const topLink = id => page.locator(`.hc-nav>a[href="#${id}"]`);
    const resize = width => page.setViewportSize({width, height: 800});
    const crossBreakpoint = async width => {
      await resize(width);
      await page.waitForFunction(isPhone => document.querySelector('.hc-nav>button').hasAttribute('aria-current') === isPhone,
        width <= 800, {timeout: 3000});
    };
    const expectFocus = async locator => assert.ok(await locator.evaluate(el => el.checkVisibility() && el === document.activeElement), `focus on ${locator}`);
    const closed = async () => {
      assert.equal(await moreButton.getAttribute('aria-expanded'), 'false');
      assert.equal(await overflow.isVisible(), false);
    };
    await resize(799);
    await more.focus();
    await page.keyboard.press('Enter');
    await expectFocus(menu.first());
    await page.keyboard.press('Tab');
    await expectFocus(menu.nth(1));
    await resize(800);
    assert.equal(await more.getAttribute('aria-expanded'), 'true');
    await expectFocus(menu.nth(1));
    await crossBreakpoint(801);
    assert.equal(await moreButton.isVisible(), false);
    await closed();
    await expectFocus(topLink('hardware'));
    await crossBreakpoint(800);
    await closed();

    // Resize from the trigger itself, including when the disclosure is already closed.
    for (const open of [true, false]) {
      if (open) {
        await more.click();
        await page.keyboard.press('Shift+Tab');
      } else await more.focus();
      await expectFocus(more);
      await crossBreakpoint(801);
      await closed();
      await expectFocus(topLink('network'));
      await crossBreakpoint(800);
    }

    await more.click();
    await page.locator('#find').focus();
    await crossBreakpoint(801);
    await closed();
    await expectFocus(page.locator('#find'));
    await crossBreakpoint(800);

    await page.evaluate(() => { views.select('overview'); document.querySelector('.hc-nav>button').focus(); });
    assert.equal(await moreOn(), null);
    assert.equal(await menu.count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'More3');
    const overflowIds = ['network', 'hardware', 'alerts'];
    const showOverflow = on => page.evaluate(({ids, on}) => { for (const id of ids) views.show(id, on); }, {ids: overflowIds, on});
    await showOverflow(false);
    assert.equal(await page.getByRole('button', {name: 'More'}).count(), 0);
    assert.ok(await focused(page.getByRole('link', {name: 'Overview'})));

    await showOverflow(true);
    await page.evaluate(() => views.select(''));
    await more.click();
    await page.keyboard.press('Shift+Tab');
    await expectFocus(more);
    await showOverflow(false);
    assert.equal(await page.getByRole('button', {name: 'More'}).count(), 0);
    await closed();
    await expectFocus(topLink('overview'));
    await page.setViewportSize({width: 1200, height: 800});
    await page.evaluate(() => { views.count('alerts', 0, 'bad'); views.show('alerts', true); });
    assert.equal(await page.locator('.hc-nav>a:has-text("Alerts") .hc-alert').count(), 0);
    await page.locator('#main').focus();
    await page.keyboard.press('/');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'find');
    await page.keyboard.type('/x');
    assert.equal(await page.locator('#find').inputValue(), '/x');
    for (const key of ['Control+k', 'Meta+k']) {
      await page.locator('#main').focus();
      await page.keyboard.press(key);
      assert.ok(await focused(page.locator('#find')));
      assert.deepEqual(await page.locator('#find').evaluate(n => [n.selectionStart, n.selectionEnd]), [0, 2]);
    }
    const name = page.getByRole('textbox', {name: /^Name/});
    await name.fill('A fictional draft');
    await page.keyboard.press('End');
    await page.keyboard.press('/');
    for (const key of ['Control+k', 'Meta+k']) {
      await page.keyboard.press(key);
      assert.ok(await focused(name));
    }
    assert.equal(await name.inputValue(), 'A fictional draft/');
    await page.evaluate(() => {
      const editable = document.createElement('div');
      editable.id = 'rich'; editable.contentEditable = true; editable.textContent = 'Another draft';
      document.querySelector('#main').append(editable); editable.focus();
    });
    await page.keyboard.press('End');
    await page.keyboard.press('/');
    await page.keyboard.press('Control+k');
    assert.ok(await focused(page.locator('#rich')));
    assert.equal(await page.locator('#rich').textContent(), 'Another draft/');
    await page.locator('#main').focus();
    await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key:'/', bubbles:true, isComposing:true})));
    assert.ok(await focused(page.locator('#main')));
    await page.evaluate(() => document.querySelector('#main').addEventListener('keydown', e => e.preventDefault(), {once:true}));
    await page.keyboard.press('/');
    assert.ok(await focused(page.locator('#main')));
    await page.locator('#edit').press('Enter');
    const draft = page.getByRole('textbox', {name: 'Draft', exact: true});
    await draft.fill('Keep this draft');
    await page.keyboard.press('End');
    await page.keyboard.press('/');
    await page.keyboard.press('Control+k');
    assert.ok(await focused(draft));
    assert.equal(await draft.inputValue(), 'Keep this draft/');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    assert.ok(await focused(page.locator('#editor-close')));
    await page.keyboard.press('Control+k');
    assert.ok(await focused(page.locator('#editor-find')));
    await page.keyboard.press('Escape');
    assert.ok(await focused(page.locator('#edit')));
    for (const [key, want] of [['Escape', false], ['Enter', false], ['Delete', true]]) {
      await page.locator('#del').click();
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
      await page.keyboard.press('Control+k');
      await page.keyboard.press('/');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
      if (key === 'Delete') await page.getByRole('dialog', {name: 'Delete cinema?'}).getByRole('button', {name: 'Delete'}).click(); else await page.keyboard.press(key);
      await page.waitForFunction(() => !document.querySelector('dialog[open]') && !document.querySelector('dialog:not(#editor)'));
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

    // Keep More open across the breakpoint when an explicitly assigned link remains.
    await resize(800);
    await page.evaluate(() => {
      const previous = document.querySelector('#views');
      previous.hidden = true;
      const nav = document.createElement('nav');
      nav.id = 'explicit';
      previous.after(nav);
      Hemo.nav(nav, [{id: 'settings', title: 'Settings', more: true},
        ...['overview', 'processes', 'containers', 'storage', 'network'].map(id => ({id, title: id}))]);
    });
    const explicit = page.locator('#explicit');
    const explicitMore = explicit.getByRole('button', {name: 'More'});
    const settings = explicit.getByRole('link', {name: 'Settings'});
    await explicitMore.click();
    await expectFocus(settings);
    assert.equal(await explicit.locator('.hc-menu a:visible').count(), 2);
    await resize(801);
    await explicit.locator(':scope > a[href="#network"]').waitFor({timeout: 3000});
    assert.equal(await explicit.locator('.hc-menu a:visible').count(), 1);
    assert.equal(await explicitMore.getAttribute('aria-expanded'), 'true');
    await expectFocus(settings);
    await page.keyboard.press('Escape');
    assert.equal(await explicitMore.getAttribute('aria-expanded'), 'false');
    await expectFocus(explicitMore);
    assert.deepEqual(errors, []);
    console.log('UI: contrast (including danger hover), 7 widths in 2 themes, navigation and skip focus, More safe areas, search key, confirm, toast and shared theme OK');
  } finally { await browser.close(); one.close(); two.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
