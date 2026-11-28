// Courses, topics and the topic editor. Run with the static server on :8099 (see test/e2e.js).
const { chromium } = require('playwright');
const fs = require('fs');
const SHOTS = process.argv[2] || '/tmp';
const BASE = 'http://127.0.0.1:8099';
const mock = fs.readFileSync(__dirname + '/mock-supabase.js', 'utf8');
const config = "window.OPTIQ_CONFIG={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_test_key_for_the_browser_test_0123456789'};";
let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL:', m); } else console.log('ok:  ', m); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: mock }));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: config }));
  page.on('dialog', (d) => d.accept());

  await page.goto(BASE + '/index.html#/courses');
  await page.waitForSelector('.course-level');
  ok((await page.$$('.course-level tbody tr')).length === 3, 'three courses listed');
  ok(/PHY 101/.test(await page.textContent('.course-level')), 'PHY 101 shown');
  await page.screenshot({ path: SHOTS + '/courses-list.png', fullPage: true });

  // add a course
  await page.click('button:has-text("Add course")');
  await page.fill('#c-code', 'bad');
  await page.click('.modal button:has-text("Add course")');
  ok(/PHY 205|course code/i.test(await page.textContent('.modal .err')), 'bad code is refused with a plain message');
  await page.fill('#c-code', 'phy 205');
  await page.fill('#c-title', 'Optics and Waves');
  await page.fill('#c-grp', 'Physics');
  await page.selectOption('#c-level', '200');
  await page.click('.modal button:has-text("Add course")');
  await page.waitForSelector('text=Course added.');
  await page.waitForTimeout(300);
  ok(/PHY 205/.test(await page.textContent('.main')) && /200 Level/.test(await page.textContent('.main')), 'new 200 Level course appears');
  await page.click('button:has-text("Add course")');
  await page.fill('#c-code', 'PHY 205'); await page.fill('#c-title', 'x'); await page.fill('#c-grp', 'Physics');
  await page.click('.modal button:has-text("Add course")');
  await page.waitForTimeout(200);
  ok(/already exists/.test(await page.textContent('.modal .err')), 'duplicate code gives a clear message');
  await page.click('.modal button:has-text("Cancel")');

  // course page
  await page.goto(BASE + '/index.html#/courses/PHY%20101');
  await page.waitForSelector('.topic-list');
  ok((await page.$$('.topic-list li')).length === 3, 'three topics listed');
  ok(/2 of 3 topics shown/.test(await page.textContent('.panel-head p')), 'live count shown: ' + (await page.textContent('.panel-head p')));
  await page.screenshot({ path: SHOTS + '/course-detail.png', fullPage: true });
  // move topic 2 up
  await page.click('button[aria-label="Move Motion up"]');
  await page.waitForTimeout(400);
  ok((await page.textContent('.topic-list li:first-child .tname')).startsWith('Motion'), 'Move up reorders topics');
  // unpublish / publish
  await page.click('.topic-list li:nth-child(2) button:has-text("Unpublish")');
  await page.waitForTimeout(400);
  ok((await page.$$('.topic-list li.is-draft')).length === 2, 'unpublish marks the topic as a draft');

  // editor: preview is safe and formatted
  await page.click('.topic-list li:nth-child(2) a:has-text("Edit")');
  await page.waitForSelector('#t-body');
  await page.waitForTimeout(300);
  ok((await page.$$('.preview table')).length === 1 && (await page.$$('.preview strong')).length >= 2, 'preview shows table and bold text');
  ok((await page.$$('.preview blockquote.callout')).length === 1, 'preview shows the highlighted note');
  ok((await page.evaluate(() => window.__xss2)) === undefined && (await page.$$('.preview img')).length === 0, 'html in notes is shown as text, never run');
  await page.screenshot({ path: SHOTS + '/topic-editor.png' });

  // toolbar + typing
  await page.fill('#t-body', '');
  await page.click('button[aria-label="Heading"]');
  await page.keyboard.type('Waves');
  await page.waitForTimeout(250);
  ok((await page.textContent('.preview h3')).includes('Waves'), 'Heading button writes a heading');
  await page.click('button[aria-label="Insert a table"]');
  await page.waitForTimeout(250);
  ok((await page.$$('.preview table')).length === 1, 'Table button inserts a table');

  // paste from Word / web: html with a table and heading
  await page.fill('#t-body', '');
  await page.evaluate(() => {
    const ta = document.getElementById('t-body'); ta.focus();
    const dt = new DataTransfer();
    dt.setData('text/html', '<h2>Pasted heading</h2><p>Some <b>bold</b> text and <i>italic</i>.</p><ul><li>one</li><li>two</li></ul><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><script>window.__xss3=1</script>');
    dt.setData('text/plain', 'plain fallback');
    ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(300);
  const val = await page.inputValue('#t-body');
  ok(/## Pasted heading/.test(val) && /\*\*bold\*\*/.test(val) && /- one/.test(val) && /\| A \| B \|/.test(val), 'pasted html becomes notes format: ' + JSON.stringify(val.slice(0, 80)));
  ok(!/plain fallback/.test(val) && (await page.evaluate(() => window.__xss3)) === undefined, 'script in pasted html is dropped');
  // plain paste is left alone
  await page.evaluate(() => {
    const ta = document.getElementById('t-body'); ta.value = ''; ta.focus();
    const dt = new DataTransfer(); dt.setData('text/plain', 'just plain text');
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    window.__plainPrevented = !ta.dispatchEvent(ev);
  });
  ok((await page.evaluate(() => window.__plainPrevented)) === false, 'plain-text paste is left to the browser');

  // save: needs a title; leaving asks first
  await page.fill('#t-title', '');
  await page.click('#save-topic');
  ok(/title/i.test(await page.textContent('.topic-editor .err')), 'empty title is refused');
  await page.fill('#t-title', 'Waves and sound');
  await page.fill('#t-body', '## Intro\n\nA wave carries energy.');
  await page.click('#save-topic');
  await page.waitForSelector('.topic-list');
  ok((await page.textContent('.topic-list')).includes('Waves and sound'), 'edited topic saved with its new title');

  // new topic
  await page.click('a:has-text("Add topic")');
  await page.waitForSelector('#t-title');
  await page.fill('#t-title', 'Brand new topic');
  await page.fill('#t-body', 'Hello **world**');
  await page.click('#save-topic');
  await page.waitForSelector('.topic-list');
  ok((await page.$$('.topic-list li')).length === 4 && (await page.textContent('.topic-list li:last-child')).includes('Brand new topic'), 'new topic is added at the end');

  // dirty guard: dialog accepted by the harness, so check the flag instead
  await page.click('a:has-text("Add topic")');
  await page.waitForSelector('#t-title');
  await page.fill('#t-title', 'x');
  ok((await page.evaluate(() => OA.dirty)) === true, 'typing marks the editor as unsaved');
  await page.click('button:has-text("Cancel")');
  await page.waitForSelector('.modal');
  await page.click('.modal button:has-text("Leave")');
  await page.waitForSelector('.topic-list');

  // delete topic and course
  await page.click('button[aria-label="Delete Brand new topic"]');
  await page.click('.modal button:has-text("Delete topic")');
  await page.waitForTimeout(400);
  ok((await page.$$('.topic-list li')).length === 3, 'topic deleted');
  await page.click('button:has-text("Delete course")');
  await page.click('.modal button:has-text("Delete course")');
  await page.waitForSelector('.course-level');
  await page.waitForTimeout(300);
  ok(!/PHY 101/.test(await page.textContent('.main')), 'course deleted and gone from the list');

  // quiz editor now suggests courses from the live list
  const codes = await page.evaluate(() => (OA.courseList || []).map((c) => c.code));
  ok(codes.includes('PHY 205') && !codes.includes('PHY 101'), 'quiz course picker uses the live course list');

  // phone width
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE + '/index.html#/courses/PHY%20104');
  await page.waitForTimeout(500);
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), 'no horizontal scroll on a course page at phone width');
  await page.goto(BASE + '/index.html#/courses/MTH%20101/topics/new');
  await page.waitForSelector('#t-body');
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), 'no horizontal scroll in the topic editor at phone width');

  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console or page errors');
  if (errors.length) failures++;
  await browser.close();
  console.log(failures ? failures + ' FAILURE(S)' : 'ALL PASSED');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
