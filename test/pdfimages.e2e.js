// Pictures + number lists in the PDF import. Static server on :8099. Usage: node test/pdfimages.e2e.js <bio101-diagrams.pdf> [shots-dir]
const { chromium } = require('playwright');
const fs = require('fs');
const PDF = process.argv[2]; const SHOTS = process.argv[3] || '/tmp';
const BASE = 'http://127.0.0.1:8099';
const mock = fs.readFileSync(__dirname + '/mock-supabase.js', 'utf8');
const config = "window.OPTIQ_CONFIG={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_test_key_for_the_browser_test_0123456789'};";
let failures = 0; const ok = (c, m) => { if (!c) { failures++; console.log('FAIL:', m); } else console.log('ok:  ', m); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|Failed to load resource|ERR_NAME_NOT_RESOLVED/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: mock }));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: config }));

  await page.goto(BASE + '/index.html#/courses/PHY%20104/import');
  await page.waitForSelector('.dropzone');
  await page.setInputFiles('#pdf-file', PDF);
  await page.waitForSelector('.imp-card', { timeout: 90000 });
  ok((await page.$$('.imp-card')).length === 14, 'found 14 cards (intro + 13 chapters)');
  const pics = await page.$$eval('.imp-meta .badge', (n) => n.map((x) => x.textContent).filter((t) => /picture/.test(t)));
  ok(pics.length === 7, 'seven chapters report pictures: ' + pics.join(', '));
  ok(pics.filter((t) => /^3 pictures/.test(t)).length === 1, 'chapter 7 has 3 pictures');

  // chapter 2: preview shows a real picture with caption
  await page.click('.imp-card:nth-child(3) button:has-text("Preview")');
  await page.waitForSelector('.imp-card:nth-child(3) figure.fig img');
  await page.waitForFunction(() => { const i = document.querySelector('.imp-card:nth-child(3) figure.fig img'); return i && i.complete && i.naturalWidth > 300; });
  const dims = await page.$eval('.imp-card:nth-child(3) figure.fig img', (i) => [i.naturalWidth, i.naturalHeight]);
  ok(dims[0] > 800 && dims[1] > 400, 'picture is cut out at a good size: ' + dims.join('x'));
  ok(/Figure 2\.1/.test(await page.textContent('.imp-card:nth-child(3) figcaption')), 'caption is shown under the picture');
  ok(!/Sourced textbook diagram/.test(await page.textContent('.imp-card:nth-child(3) .preview')), 'the "Source:" line is dropped');
  await page.screenshot({ path: SHOTS + '/img-preview-ch2.png' });
  await page.click('.imp-card:nth-child(3) button:has-text("Hide")');

  // chapter 1: numbered list
  await page.click('.imp-card:nth-child(2) button:has-text("Preview")');
  const li = await page.$$eval('.imp-card:nth-child(2) .preview ol li', (n) => n.length);
  ok(li === 11, 'characteristics of life shown as an 11 item numbered list (' + li + ')');
  await page.screenshot({ path: SHOTS + '/img-preview-ch1.png' });
  await page.click('.imp-card:nth-child(2) button:has-text("Hide")');

  // save: pictures uploaded, addresses swapped
  await page.click('#imp-save');
  await page.waitForFunction(() => /#\/courses\/PHY%20104$/.test(location.hash), null, { timeout: 60000 });
  const up = await page.evaluate(() => window.__mock.uploads || []);
  ok(up.length === 11, '11 pictures uploaded (' + up.length + ')');
  ok(up.every((u) => u.bucket === 'topic-images' && /^phy-104\/[0-9a-f]{8}-p\d+-\d\.jpg$/.test(u.path) && u.type === 'image/jpeg' && u.size > 5000), 'files named under the course folder, as JPEG, with real content');
  const topics = await page.evaluate(() => window.__mock.db.topics.filter((t) => t.course_code === 'PHY 104'));
  const bodies = topics.map((t) => t.body).join('\n');
  ok(!/\(img:/.test(bodies), 'no temporary picture addresses are left in the saved notes');
  ok((bodies.match(/\(https:\/\/abc\.supabase\.co\/storage\/v1\/object\/public\/topic-images\/phy-104\//g) || []).length === 11, 'saved notes point to the stored pictures');

  // upload failure leaves nothing saved
  await page.goto(BASE + '/index.html#/courses/PHY%20104/import');
  await page.evaluate(() => { window.__mock.failUpload = true; window.__mock.db.topics = window.__mock.db.topics.filter((t) => t.course_code !== 'PHY 104'); });
  await page.waitForSelector('.dropzone');
  await page.setInputFiles('#pdf-file', PDF);
  await page.waitForSelector('.imp-card', { timeout: 90000 });
  await page.click('#imp-save');
  await page.waitForSelector('.err:visible');
  ok(/picture storage is not set up/.test(await page.textContent('.err:visible')), 'missing storage gives a clear message');
  ok((await page.evaluate(() => window.__mock.db.topics.filter((t) => t.course_code === 'PHY 104').length)) === 0, 'no topics saved when pictures failed');

  ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
  await browser.close();
  console.log(failures ? 'FAILURES: ' + failures : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
