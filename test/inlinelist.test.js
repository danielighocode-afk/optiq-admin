global.window = {};
require('../js/inlinelist.js');
const s = window.OA.inlineList.split;
let f = 0;
function eq(n, a, b) { const ok = JSON.stringify(a) === JSON.stringify(b); console.log((ok ? 'ok   ' : 'FAIL ') + n); if (!ok) { f++; console.log('  got', JSON.stringify(a), '\n  exp', JSON.stringify(b)); } }

eq('characteristics of life', s('Living organisms exhibit: (1) Cellular organisation — one or more cells; (2) Metabolism — chemical reactions; (3) Homeostasis — stable internal environment; (4) Growth. A virus exhibits none of these outside a host cell.'),
  { lead: 'Living organisms exhibit:', items: ['Cellular organisation — one or more cells', 'Metabolism — chemical reactions', 'Homeostasis — stable internal environment', 'Growth'], tail: 'A virus exhibits none of these outside a host cell.' });
eq('and/or before last marker', s('Rules: (1) a; (2) b; and (3) c').items, ['a', 'b', 'c']);
eq('two only is left alone', s('(1) one; (2) two'), null);
eq('single reference left alone', s('See Figure (1) for the cell.'), null);
eq('must start at 1', s('(2) a; (3) b; (4) c'), null);
eq('e.g. is not a sentence end', s('Examples: (1) fruit, e.g. Apple; (2) veg; (3) nuts.').items, ['fruit, e.g. Apple', 'veg', 'nuts']);
eq('starts with marker', s('(1) alpha (2) beta (3) gamma').lead, '');
eq('function call like f(1) ignored', s('f(1) and f(2) and f(3)'), null);
eq('unbalanced bold skipped', s('x: (1) **a (2) b** (3) c'), null);
eq('numbered with out-of-order noise', s('A: (1) a; (3) skip; (2) b; (3) c').items.length, 3);
console.log(f ? 'FAILURES ' + f : 'ALL PASSED'); process.exit(f ? 1 : 0);
