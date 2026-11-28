// Run: node test/md.test.js   (checks the notes parser against the three converted courses)
const fs = require('fs');
global.window = {};
new Function('window', fs.readFileSync(__dirname + '/../js/md.js', 'utf8') + '')(global.window);
const md = global.window.OA.md;
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('FAIL: ' + m); } else console.log('ok:   ' + m); };

const inl = md.inline('a **bold** and *it* and ***both*** and 2 * 3 * 4 and `c` and \\*lit\\*');
ok(inl.map((p) => p.k).join(',') === 't,b,t,i,t,bi,t,c,t', 'inline kinds: ' + inl.map((p) => p.k).join(','));
ok(inl.some((p) => p.s.includes('*lit*') || p.s === '*lit*'), 'escaped stars stay literal');

const b = md.parse('## H\n\npara one\nwraps\n\n- a\n- b\n\n1. x\n\n2. y\n\n> **Quick Check:** go\n\n| A | B |\n| --- | --- |\n| 1 | 2 \\| 3 |\n');
ok(b.map((x) => x.t).join(',') === 'h,p,ul,ol,q,tbl', 'block kinds: ' + b.map((x) => x.t).join(','));
ok(b[1].inl[0].s === 'para one wraps', 'soft wrap joins');
ok(b[3].items.length === 2 && b[3].start === 1, 'ordered list survives one blank line');
ok(b[5].rows[0][1][0].s === '2 | 3', 'escaped pipe in a cell');

const topics = JSON.parse(fs.readFileSync(process.env.TOPICS || '/home/claude/work/topics.json', 'utf8'));
let n = 0, leftovers = 0, tables = 0;
for (const [code, list] of Object.entries(topics)) for (const t of list) {
  const blocks = md.parse(t.body); n++;
  if (!blocks.length) { fail++; console.log('FAIL: empty parse ' + code + ' ' + t.title); }
  const walk = (inls) => inls.forEach((p) => { if (/\*\*/.test(p.s)) leftovers++; });
  blocks.forEach((x) => { if (x.inl) walk(x.inl); if (x.items) x.items.forEach(walk); if (x.t === 'tbl') { tables++; x.rows.forEach((r) => r.forEach(walk)); } });
}
ok(n === 39, n + ' topics parse');
ok(leftovers === 0, 'no stray ** left in text (' + leftovers + ')');
ok(tables > 20, tables + ' tables parsed');
console.log(fail ? fail + ' FAILURE(S)' : 'ALL PASSED');
process.exit(fail ? 1 : 0);
