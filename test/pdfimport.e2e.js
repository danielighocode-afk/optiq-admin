// PDF import in a real browser. Run with the static server on :8099. Usage: node test/pdfimport.e2e.js <phy104.pdf> [shots-dir]
const { chromium } = require('playwright');
const fs = require('fs');
const PDF = process.argv[2];
const SHOTS = process.argv[3] || '/tmp';
const BASE = 'http://127.0.0.1:8099';
const mock = fs.readFileSync(__dirname + '/mock-supabase.js', 'utf8');
const config = "window.OPTIQ_CONFIG={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_test_key_for_the_browser_test_0123456789'};";
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL:', m); } else console.log('ok:  ', m); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: mock }));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: config }));

  await page.goto(BASE + '/index.html#/courses/PHY%20104');
  await page.waitForSelector('a:has-text("Import from PDF")');
  ok(true, 'course page has an Import from PDF button');
  await page.click('a:has-text("Import from PDF")');
  await page.waitForSelector('.dropzone');
  ok(/#\/courses\/PHY%20104\/import/.test(page.url()), 'import route opens');

  // wrong file type
  fs.writeFileSync('/tmp/not-a-pdf.txt', 'hello');
  await page.setInputFiles('#pdf-file', '/tmp/not-a-pdf.txt');
  await page.waitForSelector('.err');
  ok(/not a PDF/.test(await page.textContent('.err')), 'a non-PDF is refused with a clear message');

  // real PDF
  await page.setInputFiles('#pdf-file', PDF);
  await page.waitForSelector('.imp-card', { timeout: 60000 });
  const cards = await page.$$('.imp-card');
  ok(cards.length === 12, 'found intro + 11 chapters (' + cards.length + ')');
  const first = await page.$eval('.imp-card:nth-child(1) input[type=checkbox]', (e) => e.checked);
  ok(first === false, 'introduction is not selected by default');
  ok(/Simple Harmonic Motion/.test(await page.$eval('.imp-card:nth-child(2) .imp-title input', (e) => e.value)), 'chapter 1 title found');
  ok(/Found 12 chapters|Found 12/.test(await page.textContent('.panel-head')), 'summary shows the count');
  await page.screenshot({ path: SHOTS + '/import-review.png', fullPage: false });

  // preview a chapter with a table (chapter 2 has one)
  await page.click('.imp-card:nth-child(3) button:has-text("Preview")');
  await page.waitForSelector('.imp-card:nth-child(3) .preview table');
  ok(true, 'preview shows the table as a table');
  await page.screenshot({ path: SHOTS + '/import-preview.png', fullPage: false });

  // rename one, untick one, save
  await page.fill('.imp-card:nth-child(2) .imp-title input', 'SHM and Vibrations');
  await page.uncheck('.imp-card:nth-child(12) input[type=checkbox]');
  ok(/Save 10 topics/.test(await page.textContent('#imp-save')), 'save button counts the selected topics (10)');
  await page.click('#imp-save');
  await page.waitForFunction(() => /#\/courses\/PHY%20104$/.test(location.hash), null, { timeout: 15000 });
  const rows = await page.evaluate(() => window.__mock.db.topics.filter((t) => t.course_code === 'PHY 104'));
  ok(rows.length === 10, '10 topics saved to PHY 104 (' + rows.length + ')');
  ok(rows[0].title === 'SHM and Vibrations' && rows[0].position === 1, 'first topic renamed and positioned first');
  ok(rows.every((r) => r.published === true), 'saved as published');
  ok(rows.every((r) => r.body.length > 300), 'every topic has its notes');
  ok(rows.map((r) => r.position).join() === '1,2,3,4,5,6,7,8,9,10', 'positions run 1 to 10');

  // replace mode on a course that already has topics
  await page.goto(BASE + '/index.html#/courses/PHY%20101/import');
  await page.waitForSelector('.dropzone');
  await page.setInputFiles('#pdf-file', PDF);
  await page.waitForSelector('.imp-card', { timeout: 60000 });
  ok(/Replace the 3 topics already in PHY 101/.test(await page.textContent('body')), 'offers to replace the 3 existing topics');
  await page.check('input[name=imp-mode] >> nth=1');
  await page.click('#imp-save');
  await page.waitForSelector('.modal button:has-text("Replace")');
  await page.click('.modal button:has-text("Replace")');
  await page.waitForFunction(() => /#\/courses\/PHY%20101$/.test(location.hash), null, { timeout: 15000 });
  const after = await page.evaluate(() => window.__mock.db.topics.filter((t) => t.course_code === 'PHY 101'));
  ok(after.length === 11 && !after.some((t) => t.id === 't1'), 'old topics replaced by 11 new ones (' + after.length + ')');
  ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
  await browser.close();
  console.log(failures ? 'FAILURES: ' + failures : 'ALL PASSED');
  process.exit(failures ? 1 : 0);
})();
