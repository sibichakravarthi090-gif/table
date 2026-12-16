const { chromium, devices } = require('playwright-core');
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'output');
require('fs').mkdirSync(OUT, { recursive: true });
const SHOTS = path.join(OUT, 'shots');
const { pathToFileURL } = require('url');
const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const launchOpts = Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

const results = [];
const check = (n, c, d) => { results.push({ n, ok: !!c, d }); console.log((c ? '  PASS ' : '  FAIL ') + n + (!c && d ? '  -> ' + d : '')); };

async function overflowReport(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const doc = document.documentElement.scrollWidth;
    const offenders = [];
    document.querySelectorAll('#view *, .topbar *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && !el.closest('.table-wrap, .seg, .slot-strip, .notif-list')) {
        // ignore things inside an intentionally scrollable container
        let p = el.parentElement, scrollable = false;
        while (p && p.id !== 'view') { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') { scrollable = true; break; } p = p.parentElement; }
        if (!scrollable && offenders.length < 4) offenders.push(el.tagName + '.' + String(el.className).slice(0, 40) + ' right=' + Math.round(r.right));
      }
    });
    return { vw, doc, offenders };
  });
}

(async () => {
  const browser = await chromium.launch(launchOpts);
  const errors = [];
  for (const [label, vp] of [['phone-390', { width: 390, height: 844 }], ['small-phone-320', { width: 320, height: 640 }], ['tablet-820', { width: 820, height: 1180 }]]) {
    console.log('\n== ' + label + ' ==');
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: vp.width < 700 });
    const page = await ctx.newPage();
    page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(label + ' [' + m.type() + '] ' + m.text()); });
    page.on('pageerror', e => errors.push(label + ' [pageerror] ' + e.message));
    await page.goto(URL);
    await page.waitForSelector('#authScreen:not([hidden])');
    await page.waitForTimeout(700);
    let o = await overflowReport(page);
    check(label + ': login screen has no horizontal overflow', o.doc <= o.vw, 'scrollWidth=' + o.doc + ' vw=' + o.vw);
    if (label === 'phone-390') await page.screenshot({ path: path.join(SHOTS, 'm-login.png') });
    await page.fill('#loginUser', 'admin'); await page.fill('#loginPass', 'admin123'); await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#appShell:not([hidden])'); await page.waitForTimeout(500);

    if (vp.width <= 1000) {
      const hamburger = await page.isVisible('.hamburger');
      check(label + ': hamburger visible', hamburger);
      const sbX = await page.$eval('#sidebar', e => e.getBoundingClientRect().right);
      check(label + ': sidebar hidden off-screen by default', sbX <= 1, 'right=' + sbX);
      await page.tap('.hamburger'); await page.waitForTimeout(450);
      const open = await page.$eval('#sidebar', e => e.getBoundingClientRect().left >= 0);
      check(label + ': hamburger opens sidebar', open);
      if (label === 'phone-390') await page.screenshot({ path: path.join(SHOTS, 'm-nav-open.png') });
      await page.tap('.nav-link[data-nav="bookings"]'); await page.waitForTimeout(500);
      check(label + ': nav link navigates and closes menu', (await page.textContent('#pageTitle')) === 'Bookings' && !(await page.evaluate(() => document.body.classList.contains('nav-open'))));
      await page.tap('.hamburger'); await page.waitForTimeout(350); await page.tap('.scrim', { position: { x: vp.width - 10, y: 300 } }); await page.waitForTimeout(450);
      check(label + ': tapping the scrim closes menu', !(await page.evaluate(() => document.body.classList.contains('nav-open'))));
    }

    for (const p of ['dashboard', 'bookings', 'calendar', 'availability', 'waitlist', 'floorplan', 'tables', 'customers', 'reports', 'users']) {
      await page.evaluate(h => { location.hash = h; }, '#/' + p);
      await page.waitForTimeout(450);
      o = await overflowReport(page);
      check(label + ' /' + p + ': no horizontal overflow', o.doc <= o.vw && o.offenders.length === 0, 'scrollWidth=' + o.doc + ' vw=' + o.vw + ' ' + o.offenders.join(' ; '));
      if (label === 'phone-390') await page.screenshot({ path: path.join(SHOTS, 'm-' + p + '.png') });
      if (label === 'tablet-820' && ['dashboard', 'floorplan'].includes(p)) await page.screenshot({ path: path.join(SHOTS, 't-' + p + '.png') });
    }
    // modal on this viewport
    await page.evaluate(() => TB.actions['bk-new']({})); await page.waitForSelector('.modal'); await page.waitForTimeout(400);
    o = await overflowReport(page);
    const modalBox = await page.$eval('.modal', e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, b: r.bottom, vh: innerHeight }; });
    check(label + ': booking modal fits the viewport width', modalBox.l >= -1 && modalBox.r <= vp.width + 1, JSON.stringify(modalBox));
    const btnVisible = await page.$eval('button[type=submit][form=bookingForm]', e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; });
    check(label + ': modal submit button is on screen', btnVisible);
    if (label === 'phone-390') await page.screenshot({ path: path.join(SHOTS, 'm-modal.png') });
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    // notifications dropdown fits
    await page.evaluate(() => { location.hash = '#/dashboard'; }); await page.waitForTimeout(300);
    await page.tap('[data-action="notif-toggle"]'); await page.waitForTimeout(300);
    const np = await page.$eval('#notifPanel', e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right }; });
    check(label + ': notification panel fits the screen', np.l >= -1 && np.r <= vp.width + 1, JSON.stringify(np));
    if (label === 'phone-390') await page.screenshot({ path: path.join(SHOTS, 'm-notif.png') });
    await ctx.close();
  }
  const uniq = Array.from(new Set(errors));
  check('no console errors on mobile/tablet runs', uniq.length === 0, uniq.join(' || '));
  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log('\n==== ' + (results.length - failed.length) + '/' + results.length + ' mobile checks passed ====');
  failed.forEach(f => console.log(' - ' + f.n + ' -> ' + f.d));
  fs.writeFileSync(path.join(OUT, 'mobile-results.json'), JSON.stringify(results, null, 2));
})().catch(e => { console.error('CRASH', e); process.exit(2); });
