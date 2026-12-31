const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const assets = process.env.HEMOCORE_ASSETS;
assert(assets, 'Set HEMOCORE_ASSETS to a generated --web snapshot');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM,
    args: ['--force-renderer-accessibility=complete', '--disable-background-networking']});
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      window.bloodCalls = [];
      WebAssembly.Instance = new Proxy(WebAssembly.Instance, {construct(target, args) {
        const {exports} = Reflect.construct(target, args);
        return {exports: Object.fromEntries(Object.entries(exports).map(([name, value]) =>
          [name, !name.startsWith('hc_') ? value : (...a) => {
            window.bloodCalls.push(name === 'hc_search_batch' ? [name, a[1], a[3], a[5]] : [name]);
            return value(...a);
          }]))};
      }});
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Accessibility.enable');
    const markup = `<!doctype html><meta charset=utf-8><link rel=stylesheet href=/search.css>
      <div id=mount></div><section id=items><button hidden data-hc-name="reserved">reserved</button></section>
      <script type=module>
      import {mountSearch} from '/search.js';
      for(let i=0;i<200;i++) {
        const b=document.createElement('button');
        b.textContent=b.dataset.hcName='Résumé '+i;
        b.onclick=()=>b.textContent='Opened';
        items.append(b);
      }
      window.filter=mountSearch(mount,items,'Find files');
      </script>`;
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if(url.origin !== 'http://fixture.invalid') return route.abort();
      if(url.pathname === '/') return route.fulfill({contentType:'text/html',body:markup});
      if(['/search.css','/search.js'].includes(url.pathname))
        return route.fulfill({path:path.join(assets,url.pathname)});
      return route.abort();
    });
    await page.goto('http://fixture.invalid/');
    const input = page.getByRole('searchbox',{name:'Find files'});
    await input.waitFor({timeout:4000});
    const frames = () => page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    await frames();
    const {root} = await cdp.send('DOM.getDocument');
    const {nodeIds} = await cdp.send('DOM.querySelectorAll',{nodeId:root.nodeId,selector:'#items button:not([hidden])'});
    const {nodes} = await cdp.send('Accessibility.getFullAXTree');
    const buttons = new Map(nodes.filter(n=>!n.ignored && n.role.value==='button').map(n=>[n.backendDOMNodeId,n.name.value]));
    assert.equal(nodeIds.length,200);
    for(const [i,nodeId] of nodeIds.entries()) {
      const {node} = await cdp.send('DOM.describeNode',{nodeId});
      assert.equal(buttons.get(node.backendNodeId),'Résumé '+i);
    }
    for(const width of [320,375,768,1280]) {
      await page.setViewportSize({width,height:640});
      await frames();
      assert(await page.evaluate(()=>{
        const [a,b]=[...document.querySelectorAll('.hc-search input,.hc-search button')].map(el=>el.getBoundingClientRect());
        return document.documentElement.scrollWidth <= innerWidth && a.height>=44 && b.height>=44 &&
          a.width>0 && b.width>0 && (a.right<=b.left || a.bottom<=b.top);
      }),`geometry ${width}`);
    }
    await input.fill('RÉSUMÉ 199');
    assert.equal(await page.locator('output').textContent(),'1 of 200');
    await input.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#items button:last-child').textContent(),'Opened');
    await input.fill('<img>');
    assert.equal(await page.locator('output').textContent(),'No matches');
    await input.press('Escape');
    assert.equal(await page.locator('#items button:visible').count(),200);
    await input.fill('x');
    await page.getByRole('button',{name:'Clear'}).click();
    assert(await input.evaluate(el=>document.activeElement===el));
    await page.evaluate(()=>{items.lastChild.remove();filter.refresh()});
    assert.equal(await page.locator('output').textContent(),'199 of 199');
    const resetCalls = () => page.evaluate(() => { window.bloodCalls.length = 0; });
    const batchCalls = () => page.evaluate(() => window.bloodCalls.filter(c => c[0] === 'hc_search_batch'));
    // Narrowing rechecks only rows still matching; shorter queries restart the scan.
    await resetCalls();
    await input.fill('résumé 1');
    assert.equal(await page.locator('output').textContent(),'110 of 199');
    let calls = await batchCalls();
    assert.equal(calls.length,1);
    assert.equal(calls[0][2],199);
    await resetCalls();
    await input.fill('résumé 19');
    assert.equal(await page.locator('output').textContent(),'10 of 199');
    calls = await batchCalls();
    assert.equal(calls.length,1);
    assert.equal(calls[0][2],110);
    // IME Escape is ignored while composing; backspace re-evaluates hidden matches.
    const before = await page.locator('output').textContent();
    assert.equal(await input.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing:true,bubbles:true,cancelable:true}))),true);
    assert.equal(await input.inputValue(),'résumé 19');
    assert.equal(await page.locator('output').textContent(),before);
    await resetCalls();
    await input.press('Backspace');
    assert.equal(await input.inputValue(),'résumé 1');
    assert.equal(await page.locator('output').textContent(),'110 of 199');
    calls = await batchCalls();
    assert.equal(calls.length,1);
    assert.equal(calls[0][2],199);
    // Visibility and changed rows invalidate cached facts without stale matches.
    await input.fill('résumé 19');
    await page.evaluate(()=>{
      const row=[...document.querySelectorAll('#items [data-hc-name]')].find(r=>r.dataset.hcName==='Résumé 0');
      row.hidden=true;
    });
    await page.evaluate(()=>filter.refresh());
    assert.equal(await page.locator('output').textContent(),'10 of 198');
    assert.equal(await page.evaluate(()=>{
      const row=[...document.querySelectorAll('#items [data-hc-name]')].find(r=>r.dataset.hcName==='Résumé 0');
      return row.hasAttribute('data-hc-filtered');
    }),false);
    await page.evaluate(()=>{
      const row=[...document.querySelectorAll('#items [data-hc-name]')].find(r=>r.dataset.hcName==='Résumé 0');
      row.hidden=false;
    });
    await page.evaluate(()=>filter.refresh());
    assert.equal(await page.locator('output').textContent(),'10 of 199');
    await page.evaluate(()=>{
      const row=[...document.querySelectorAll('#items [data-hc-name]')].find(r=>r.dataset.hcName==='Résumé 0');
      row.dataset.hcName='Résumé 19 renamed';
    });
    await page.evaluate(()=>filter.refresh());
    assert.equal(await page.locator('output').textContent(),'11 of 199');
    await page.evaluate(()=>{
      const node=document.createElement('button');
      node.dataset.hcName=node.textContent='Résumé 190 new';
      items.append(node);
    });
    await page.evaluate(()=>filter.refresh());
    assert.equal(await page.locator('output').textContent(),'12 of 200');
    await page.evaluate(()=>{
      [...document.querySelectorAll('#items [data-hc-name]')].find(r=>r.dataset.hcName==='Résumé 190 new').remove();
      [...document.querySelectorAll('#items [data-hc-name]')].find(r=>r.dataset.hcName==='Résumé 19 renamed').dataset.hcName='Résumé 0';
    });
    await page.evaluate(()=>filter.refresh());
    assert.equal(await page.locator('output').textContent(),'10 of 199');
    // Many long rows stay within the bounded batch size and split across calls.
    await resetCalls();
    await page.evaluate(()=>{
      for(let i=0;i<320;i++) {
        const node=document.createElement('button');
        node.dataset.hcName=node.textContent=`Batch item ${i} ${'x'.repeat(80)}`;
        items.append(node);
      }
    });
    await input.fill('batch item 319 '+'x'.repeat(80));
    assert.equal(await page.locator('output').textContent(),'1 of 519');
    calls = await batchCalls();
    assert.ok(calls.length>1);
    assert.ok(calls.every(c=>c[1]<=32768 && c[2]<=256 && c[3]<=32768));
    assert.equal(calls.reduce((n,c)=>n+c[2],0),519);
    await page.evaluate(()=>{
      for(const row of [...document.querySelectorAll('#items [data-hc-name]')])
        if(row.dataset.hcName.startsWith('Batch item ')) row.remove();
    });
    await input.fill('');
    assert.equal(await page.locator('output').textContent(),'199 of 199');
    await input.fill('x');
    await page.evaluate(()=>filter.destroy());
    assert.equal(await page.locator('#items button:visible').count(),199);
    console.log('200 named controls; 4 layouts, keyboard, empty state, incremental/IME/backspace, changed rows, unicode, visibility, bounded batches and teardown OK');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
