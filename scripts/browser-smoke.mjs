// Run against a production preview, optionally with BASE_URL pointing at a deployed site.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const browser = await chromium.launch({channel:"chrome",headless:!process.env.DEMO});
try {
  const page = await browser.newPage({ viewport: {width: 320, height: 720}, reducedMotion: 'reduce' });
  await page.goto(base + '/demo.html');
  await page.locator('#next').click();
  assert.equal(await page.locator('progress').getAttribute('value'), '2');
  await page.locator('#prev').click();
  assert.equal(await page.locator('progress').getAttribute('value'), '1');
  await page.evaluate(async () => {
    const existing = await caches.open('other-app-test');
    await existing.put('/sentinel', new Response('ok'));
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const path of ["/","/trainer","/accuracy"]) {
    await page.goto(base + path);
    await page.waitForFunction(() => document.body.innerText.trim().length > 30, null, {timeout:12000});
    await page.evaluate(() => document.fonts.ready.then(()=>true));
    console.log(path, await page.title(), await page.evaluate(()=>document.documentElement.scrollWidth));
    if (process.env.DEMO) await page.waitForTimeout(5000);
  }
  await page.evaluate(async () => {
    await Promise.race([navigator.serviceWorker.ready, new Promise((_,reject)=>setTimeout(()=>reject(Error('Service worker unavailable')),10000))]);

  });
  await page.reload();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(() => document.body.innerText.trim().length > 30, null, {timeout:12000});
  assert.ok(await page.evaluate(()=>caches.has('other-app-test')));
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
