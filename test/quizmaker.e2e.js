// Make quiz from notes, in a real browser. Static server on :8099. Usage: node test/quizmaker.e2e.js <bio-chapters.json> [shots-dir]
const { chromium } = require('playwright');
const fs = require('fs');
const CH = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const SHOTS = process.argv[3] || '/tmp';
const BASE = 'http://127.0.0.1:8099';
const mock = fs.readFileSync(__dirname + '/mock-supabase.js', 'utf8');
const config = "window.OPTIQ_CONFIG={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_test_key_for_the_browser_test_0123456789'};";
let failures = 0; const ok = (c, m) => { if (!c) { failures++; console.log('FAIL:', m); } else console.log('ok:  ', m); };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 1000 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: mock }));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: config }));

  await page.goto(BASE + '/index.html#/courses/PHY%20101');
  await page.waitForSelector('#make-quiz');
  // give PHY 101 two real topics, one empty topic
  await page.evaluate((chs) => {
    const db = window.__mock.db;
    db.topics = db.topics.filter((t) => t.course_code !== 'PHY 101');
    chs.slice(1, 4).forEach((c, i) => db.topics.push({ id: 'qt' + i, course_code: 'PHY 101', title: c.title, body: c.body, position: i + 1, published: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }));
    db.topics.push({ id: 'qt-empty', course_code: 'PHY 101', title: 'Empty topic', body: '', position: 9, published: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  }, CH);
  await page.goto(BASE + '/index.html#/quizzes');
  await page.waitForSelector('h1');
  await page.goto(BASE + '/index.html#/courses/PHY%20101');
  await page.waitForSelector('#make-quiz');
  ok(true, 'course page has Make quiz from notes');

  // open the window, set 6 questions with 5 answers
  await page.click('#make-quiz');
  await page.waitForSelector('#qm-count');
  ok((await page.$$eval('[aria-label="Topics to use"] input', (n) => n.length)) === 3, 'only topics that have notes are offered (3, not the empty one)');
  await page.screenshot({ path: SHOTS + '/quizmaker-window.png' });
  await page.fill('#qm-count', '6');
  await page.selectOption('#qm-opts', '5');
  await page.click('.modal button:has-text("Make questions")');
  await page.waitForFunction(() => location.hash === '#/quizzes/new');
  await page.waitForSelector('.q-card');
  ok(/Made automatically/.test(await page.textContent('.note-auto')), 'editor shows the "made automatically, please check" notice');
  const cards = await page.$$('.q-card');
  ok(cards.length === 6, 'six questions drafted (' + cards.length + ')');
  const optCounts = await page.$$eval('.q-card', (cs) => cs.map((c) => c.querySelectorAll('.opt').length));
  ok(optCounts.every((n) => n === 5), 'every question has 5 answers (' + optCounts.join(',') + ')');
  const marked = await page.$$eval('.q-card', (cs) => cs.map((c) => c.querySelectorAll('.opt input[type=radio]:checked').length));
  ok(marked.every((n) => n === 1), 'every question has exactly one correct answer marked');
  ok((await page.inputValue('#f-code')) === 'PHY 101', 'course is filled in');
  ok(!(await page.isChecked('.editor input[type=checkbox]')), 'quiz starts hidden from students (draft)');
  await page.screenshot({ path: SHOTS + '/quizmaker-editor.png' });
  // save it
  await page.click('#save-btn');
  await page.waitForFunction(() => location.hash === '#/quizzes');
  const saved = await page.evaluate(() => window.__mock.db.quizzes.find((q) => /practice quiz/.test(q.title)));
  ok(saved && saved.questions.length === 6 && saved.published === false, 'saved as a draft quiz with 6 questions');
  ok(saved.questions.every((q) => q.options.length === 5 && q.answer >= 0 && q.answer < 5), 'saved answers are valid');

  // from a single topic, settings remembered
  await page.goto(BASE + '/index.html#/quizzes'); await page.waitForSelector('h1');
  await page.goto(BASE + '/index.html#/courses/PHY%20101');
  await page.waitForSelector('button[title="Make a quiz from this topic"]');
  await page.click('.topic-list li:nth-child(1) button[title="Make a quiz from this topic"]');
  await page.waitForSelector('#qm-count');
  ok((await page.inputValue('#qm-count')) === '6' && (await page.inputValue('#qm-opts')) === '5', 'last settings are remembered');
  const ticked = await page.$$eval('[aria-label="Topics to use"] input', (n) => n.map((x) => x.checked));
  ok(ticked.join() === 'true,false,false', 'only that topic is ticked');
  await page.fill('#qm-count', '50');
  await page.selectOption('#qm-opts', '6');
  await page.click('.modal button:has-text("Make questions")');
  await page.waitForSelector('.q-card');
  const n2 = (await page.$$('.q-card')).length;
  ok(n2 >= 1 && n2 <= 50, 'asking for more than the notes allow gives what is possible (' + n2 + ')');
  if (n2 < 50) ok(/Only \d+ question/.test(await page.textContent('.note-auto')), 'says that fewer questions could be made');

  // nothing ticked
  await page.evaluate(() => { OA.dirty = false; });
  await page.goto(BASE + '/index.html#/quizzes'); await page.waitForSelector('h1');
  await page.goto(BASE + '/index.html#/courses/PHY%20101');
  await page.waitForSelector('#make-quiz'); await page.click('#make-quiz'); await page.waitForSelector('#qm-count');
  for (const b of await page.$$('[aria-label="Kinds of question"] input')) await b.uncheck();
  await page.click('.modal button:has-text("Make questions")');
  ok(/at least one kind/.test(await page.textContent('.modal')), 'asks for at least one kind of question');
  ok(errors.length === 0, 'no page errors ' + errors.join(' | '));
  await browser.close();
  console.log(failures ? 'FAILURES: ' + failures : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
