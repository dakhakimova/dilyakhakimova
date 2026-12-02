const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [n, sub, ...files] = process.argv.slice(2);
  const dir = `shad/stats2026/${n}/colab/img`; fs.mkdirSync(dir, {recursive: true});
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 860, height: 1000}, deviceScaleFactor: 2});
  const mfp = `${dir}/manifest.json`; const man = fs.existsSync(mfp) ? JSON.parse(fs.readFileSync(mfp)) : {};
  for (const f of files) {
    await p.goto(`http://localhost:8765/shad/stats2026/${n}/${sub}/${f}`, {waitUntil: 'networkidle'});
    await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
    await p.waitForTimeout(500);
    const stem = f.replace('.html', '');
    const cards = await p.$$('section.card');
    for (let ci = 0; ci < cards.length; ci++) {
      const c = cards[ci];
      await p.evaluate(i => { const cs = [...document.querySelectorAll('section.card')]; cs.forEach(x => x.classList.remove('on')); cs[i].classList.add('on'); cs[i].querySelectorAll('details').forEach(d => d.open = true); cs[i].querySelectorAll('[hidden]').forEach(e => { if (!e.closest('.game') || e.classList.contains('game')) e.removeAttribute('hidden'); }); window.scrollTo(0, 0); window.dispatchEvent(new Event('resize')); }, ci);
      await p.waitForTimeout(900);
      const title = await c.getAttribute('data-title');
      for (const [sel, kind] of [['table', 't'], ['.game', 'g']]) {
        const els = await c.$$(sel);
        let k = 0;
        for (const e of els) {
          if (kind === 't' && await e.evaluate(x => !!x.closest('.game, .tnote'))) continue;
          const idx = k++;
          if (!(await e.isVisible())) continue;
          const name = `${stem}-${ci}-${kind}${idx}.png`;
          if (kind === 'g') { await e.evaluate(g => { const b = [...g.querySelectorAll('button')].find(b => /^\s*(\+\s?1[\s\u00a0\u202f]?000|\+100|Провести.*)\s*$/.test(b.textContent)); if (b) b.click(); }); await p.waitForTimeout(2500); }
          try { await e.scrollIntoViewIfNeeded({timeout: 3000}); await p.waitForTimeout(kind === 'g' ? 700 : 50);
                await e.screenshot({path: `${dir}/${name}`, timeout: 5000}); man[`${stem}|${title}|${kind}${idx}`] = name; } catch (err) {}
        }
      }
    }
  }
  fs.writeFileSync(`${dir}/manifest.json`, JSON.stringify(man, null, 1));
  console.log(Object.keys(man).length);
  await b.close();
})();
