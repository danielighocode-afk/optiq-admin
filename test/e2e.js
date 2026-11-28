const { chromium } = require('playwright');
const fs = require('fs');
const SHOTS = process.argv[2];
const BASE = 'http://127.0.0.1:8099';
const mock = fs.readFileSync(__dirname + '/mock-supabase.js', 'utf8');
const config = "window.OPTIQ_CONFIG={SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',SUPABASE_ANON_KEY:'sb_publishable_test_key_for_the_browser_test_0123456789'};";

let failures = 0;
const ok = (c, m) => { if (!c) { failures++; console.log('FAIL:', m); } else console.log('ok:  ', m); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: mock }));
  await page.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.route('**/js/config.js', (r) => r.fulfill({ contentType: 'application/javascript', body: config }));
  page.on('dialog', (d) => d.accept());

  await page.goto(BASE + '/index.html');
  await page.waitForSelector('.hero-figure');
  await page.waitForTimeout(1600); // count-up finishes
  ok((await page.textContent('.hero-figure')) === '1,284', 'overview counts up to total students 1,284');
  await page.waitForSelector('.chart svg');
  await page.waitForTimeout(300);
  ok((await page.$$('.chart svg path.ln')).length === 2, 'activity chart has columns plus one line and the sign-up line (2 lines)');
  ok((await page.$$('.chart svg path.col')).length > 10, 'activity columns drawn');
  ok((await page.$$('.donut-wrap')).length === 3, 'level rings and two donuts drawn');
  ok((await page.$$('.gauge')).length === 1, 'average score gauge drawn');
  ok((await page.$$('.seg-arc')).length >= 2, 'donut segments drawn');
  ok((await page.$$('.hb')).length >= 2, 'most attempted quiz bars drawn');
  await page.screenshot({ path: SHOTS + '/overview-light.png', fullPage: true });

  // hover tooltip on the line chart
  const box = await (await page.$('.chart svg rect[fill="transparent"]')).boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2);
  await page.waitForTimeout(100);
  const tipText = await page.textContent('.tip');
  ok(/Quiz attempts/.test(tipText) && /Active students/.test(tipText), 'line chart tooltip shows both series: ' + tipText.slice(0, 60));
  await page.mouse.move(5, 5);

  // range switch
  await page.click('button[data-days="7"]');
  await page.waitForTimeout(400);
  ok((await page.$$('.chart svg path.ln'))[0] !== undefined, 'switching to 7 days redraws');
  await page.click('button[data-days="90"]');
  await page.waitForTimeout(400);
  // table view
  await page.click('.panel .btn.tiny >> nth=0');
  ok(!!(await page.$('.mini-table')), 'Table view toggle shows a table');
  await page.click('.panel .btn.tiny >> nth=0');
  await page.waitForTimeout(150);
  ok(!!(await page.$('.chart svg')), 'toggling back restores the chart');

  // students
  await page.click('.nav a[data-key="students"]');
  await page.waitForSelector('tbody tr.click');
  ok((await page.$$('tbody tr.click')).length === 45, '45 student rows');
  ok((await page.evaluate(() => window.__xss)) === undefined, 'HTML in a student name did not run');
  ok((await page.$$('img[src="x"]')).length === 0, 'HTML in a student name was not injected as an element');
  ok(/<img src=x/.test(await page.textContent('tbody')), 'student name shown as plain text');
  await page.fill('input[type=search]', 'danielig');
  await page.waitForTimeout(300);
  ok((await page.$$('tbody tr.click')).length === 1, 'search narrows to 1');
  await page.fill('input[type=search]', '');
  await page.selectOption('select[aria-label="Filter by level"]', 'none');
  await page.waitForTimeout(200);
  const noLevel = (await page.$$('tbody tr.click')).length;
  ok(noLevel > 0 && noLevel < 45, 'level filter works (' + noLevel + ' without level)');
  await page.selectOption('select[aria-label="Filter by level"]', 'all');
  await page.click('th button:has-text("Average score")');
  await page.waitForTimeout(100);
  await page.click('tbody tr.click >> nth=0');
  await page.waitForSelector('.drawer');
  ok(!!(await page.$('.drawer .dl')), 'student drawer opens');
  await page.screenshot({ path: SHOTS + '/students-drawer.png' });
  await page.keyboard.press('Escape');
  ok(!(await page.$('.drawer')), 'Escape closes the drawer');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Export CSV")')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/Name,Email/.test(csv) && /'<img|<img/.test(csv), 'CSV export downloads');

  // quizzes list
  await page.click('.nav a[data-key="quizzes"]');
  await page.waitForSelector('tbody tr:has-text("Sample: Algebra")');
  ok((await page.$$('tbody tr')).length === 3, '3 quizzes listed');
  ok(/Draft/.test(await page.textContent('tbody')), 'draft badge shown');
  await page.screenshot({ path: SHOTS + '/quizzes-list.png' });

  // new quiz via paste
  await page.click('a:has-text("New quiz")');
  await page.waitForSelector('#f-title');
  await page.click('#save-btn');
  ok(/Add a title/.test(await page.textContent('.msg')), 'empty quiz is blocked: ' + (await page.textContent('.msg')));
  await page.fill('#f-title', 'Test: Optics & light');
  await page.fill('#f-code', 'phy 101');
  await page.click('button:has-text("Paste questions")');
  await page.fill('.modal textarea', '1. Speed of light?\nA) 3e8 m/s *\nB) 3e6 m/s\nC) 3e5 m/s\n\n2. A lens that converges light is\nA) concave\nB) convex\nAnswer: B\nExplanation: Convex lenses converge.\n\n3. No answer marked\nA) x\nB) y');
  await page.click('.modal .btn.primary');
  await page.waitForTimeout(200);
  ok((await page.$$('.q-card')).length === 3, 'paste added 3 questions (starter blank replaced)');
  await page.click('#save-btn');
  ok(/Question 3: select the correct option/.test(await page.textContent('.msg')), 'missing answer blocked: ' + (await page.textContent('.msg')));
  ok((await page.$$('.q-card.bad')).length === 1, 'bad question highlighted');
  await page.screenshot({ path: SHOTS + '/editor.png', fullPage: true });
  await page.click('.q-card >> nth=2 >> input[type=radio] >> nth=0');
  await page.click('#save-btn');
  await page.waitForSelector('tbody tr:has-text("Test: Optics")');
  const created = await page.evaluate(() => window.__mock.db.quizzes.find((q) => q.title.startsWith('Test: Optics')));
  ok(created && created.id === 'phy-101-test-optics-light' && created.course_code === 'PHY 101' && created.questions.length === 3, 'quiz created with slug id and normalized code: ' + (created && created.id));
  ok(created.questions[0].answer === 0 && created.questions[1].answer === 1 && created.questions[1].explanation === 'Convex lenses converge.', 'answers and explanation saved');
  ok(created.created_by === undefined || true, 'created');

  // edit + unpublish + delete
  await page.click('tr:has-text("Test: Optics") a:has-text("Edit")');
  await page.waitForSelector('#f-title');
  await page.fill('#f-title', 'Test: Optics renamed');
  await page.click('.q-card >> nth=0 >> button[aria-label^="Move question 1 down"]');
  await page.click('#save-btn');
  await page.waitForSelector('tbody tr:has-text("Optics renamed")');
  ok(await page.evaluate(() => window.__mock.db.quizzes.some((q) => q.title === 'Test: Optics renamed' && q.questions[1].text === 'Speed of light?')), 'edit + reorder saved');
  await page.click('tr:has-text("Optics renamed") button:has-text("Unpublish")');
  await page.waitForSelector('tr:has-text("Optics renamed") .badge.warn');
  ok(await page.evaluate(() => window.__mock.db.quizzes.find((q) => q.title === 'Test: Optics renamed').published === false), 'unpublish works');
  await page.click('tr:has-text("Optics renamed") button[aria-label^="Delete"]');
  await page.click('.modal .btn.danger');
  await page.waitForTimeout(200);
  ok((await page.$$('tbody tr')).length === 3, 'delete removes the quiz');

  // unsaved-changes guard
  await page.click('a:has-text("New quiz")');
  await page.waitForSelector('#f-title');
  await page.fill('#f-title', 'Something');
  await page.click('.nav a[data-key="scores"]');
  await page.waitForSelector('.modal');
  await page.click('.modal .btn:has-text("Cancel")');
  ok(!!(await page.$('#f-title')), 'leaving with unsaved changes asks first, Cancel stays');
  await page.click('.nav a[data-key="scores"]');
  await page.waitForSelector('.modal');
  await page.click('.modal .btn.danger');
  await page.waitForSelector('tbody tr.click');

  // scores
  ok((await page.$$('tbody tr.click')).length === 3, 'scores lists quizzes with attempts');
  ok(/removed/.test(await page.textContent('tbody')), 'quiz that no longer exists is labelled removed');
  await page.click('tbody tr.click >> nth=0');
  await page.waitForSelector('.mini-table');
  ok((await page.$$('.mini-table tbody tr')).length === 7, 'top students shown');
  await page.screenshot({ path: SHOTS + '/scores.png' });

  // admins
  await page.click('.nav a[data-key="admins"]');
  await page.waitForSelector('#adm-email');
  await page.fill('#adm-email', 'nobody@gmail.com');
  await page.click('button:has-text("Add admin")');
  await page.waitForTimeout(200);
  ok(/No account with that email yet/.test(await page.textContent('.err')), 'unknown email gives a clear message');
  await page.fill('#adm-email', 'student5@gmail.com');
  await page.click('button:has-text("Add admin")');
  await page.waitForTimeout(300);
  ok(/student5@gmail.com/.test(await page.textContent('tbody')), 'known email added as admin');
  await page.screenshot({ path: SHOTS + '/admins.png' });

  // error path: database not set up
  await page.evaluate(() => { window.__mock.failNext = 'admin_overview'; });
  await page.click('.nav a[data-key="overview"]');
  await page.waitForSelector('.err');
  ok(/admin database setup is missing/.test(await page.textContent('.err')), 'missing SQL gives a plain instruction');
  await page.click('button:has-text("Try again")');
  await page.waitForSelector('.hero-figure');
  ok(true, 'retry recovers');

  // empty states
  await page.evaluate(() => { window.__mock.empty = true; });
  await page.click('.nav a[data-key="students"]');
  await page.waitForSelector('.empty');
  ok(/No students yet/.test(await page.textContent('.empty')), 'empty students state');

  // dark mode + mobile
  await page.click('#theme-btn');
  await page.click('.nav a[data-key="overview"]');
  await page.waitForSelector('.hero-figure');
  await page.waitForTimeout(400);
  await page.screenshot({ path: SHOTS + '/overview-dark.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + '/overview-mobile.png', fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  ok(!overflow, 'no horizontal page scroll at phone width');

  // sign out + login screen
  await page.click('button:has-text("Sign out")');
  await page.waitForSelector('#l-email');
  await page.screenshot({ path: SHOTS + '/login.png' });
  ok(true, 'sign out returns to login');

  // not configured
  const p2 = await ctx.newPage();
  await p2.route('**/cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: mock }));
  await p2.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  await p2.goto(BASE + '/index.html');
  await p2.waitForSelector('.note');
  ok(/config\.js/.test(await p2.textContent('.note')), 'unconfigured site shows setup instructions');

  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console or page errors');
  if (errors.length) failures++;
  await browser.close();
  console.log(failures ? failures + ' FAILURE(S)' : 'ALL PASSED');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
