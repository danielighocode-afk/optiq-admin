global.window = {};
require('../js/parse.js');
const p = window.OA.parseQuestions;
let fails = 0;
function eq(name, a, b) { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', name, '\n  got', JSON.stringify(a), '\n  exp', JSON.stringify(b)); } else console.log('ok  ', name); }

let r = p(`1. What is the powerhouse of the cell?
A) Nucleus
B) Mitochondrion *
C) Ribosome
D) Vacuole
Explanation: It makes ATP.

2. The pH of a neutral solution is
a. 0
b. 7
c. 14
Answer: B`);
eq('two questions', r.questions.length, 2);
eq('q1', r.questions[0], { text: 'What is the powerhouse of the cell?', options: ['Nucleus','Mitochondrion','Ribosome','Vacuole'], answer: 1, explanation: 'It makes ATP.' });
eq('q2', r.questions[1], { text: 'The pH of a neutral solution is', options: ['0','7','14'], answer: 1 });
eq('no warnings', r.warnings, []);

// multi-line question + option, unnumbered, Q: style
r = p(`Q: Solve
for x: 3x + 5 = 20
A) 3
B) 5 *
C) a very long
option text
D) 15

Q: Second one?
A) yes
B) no
C) maybe`);
eq('multi-line count', r.questions.length, 2);
eq('multi-line q1', r.questions[0], { text: 'Solve for x: 3x + 5 = 20', options: ['3','5','a very long option text','15'], answer: 1 });
eq('missing answer warns', r.warnings.length, 1);
eq('missing answer value', r.questions[1].answer, -1);

// numbered without blank lines
r = p(`1) First?
A. x
B. y*
2) Second?
A. p *
B. q
3) Third?
(A) m
(B) n *`);
eq('numbered no blanks', r.questions.map(q => q.answer), [1,0,1]);
eq('numbered texts', r.questions.map(q => q.text), ['First?','Second?','Third?']);

// too few options
r = p(`1. Only one?\nA) lonely`);
eq('skipped', [r.questions.length, r.warnings.length], [0,1]);

// question text containing a number like "2. " inside should not break after options start
r = p(`1. What is 2+2?
A) 3
B) 4 *
C) 5
2. Next
A) a
B) b *`);
eq('next number after options', r.questions.length, 2);
eq('empty input', p('').questions, []);
// injection-ish content stays plain text
r = p(`1. <img src=x onerror=alert(1)>?\nA) <b>x</b> *\nB) y`);
eq('html stays text', r.questions[0].options[0], '<b>x</b>');
process.exit(fails ? 1 : 0);
