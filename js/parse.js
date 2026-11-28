/* Turns pasted text into quiz questions.

   Accepted layout (blank lines between questions are optional):

     1. What is the powerhouse of the cell?
     A) Nucleus
     B) Mitochondrion *
     C) Ribosome
     D) Vacuole
     Answer: B                      <- optional if you already marked the option with *
     Explanation: It makes ATP.     <- optional

   Options may use A) A. A: (A) or a-f. A trailing * (or a leading *) marks the correct option. */
(function (OA) {
  'use strict';
  const QSTART = /^\s*(?:q(?:uestion)?\s*)?(\d{1,3})\s*[.):\-]\s*(\S.*)$/i;
  const QSTART2 = /^\s*q(?:uestion)?\s*[:.]\s*(\S.*)$/i;
  const OPT = /^\s*\(?([a-fA-F])\s*[.):\]\-]\s*(\S.*)$/;
  const ANS = /^\s*(?:answer|ans|correct(?:\s+answer)?)\s*[:\-=]\s*\(?([a-fA-F])\)?\s*\.?\s*$/i;
  const EXP = /^\s*(?:explanation|reason|why|note)\s*[:\-]\s*(.*)$/i;

  function clean(s) {
    return s.replace(/\s+/g, ' ').trim();
  }

  OA.parseQuestions = function (text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const out = [];
    const warnings = [];
    let q = null;
    let target = null; // what a continuation line extends: 'text' | 'opt' | 'exp'

    function finish() {
      if (!q) return;
      const nonEmpty = q.options.filter(function (o) { return o.length > 0; });
      if (!q.text) {
        warnings.push('A block with no question text was skipped.');
      } else if (nonEmpty.length < 2) {
        warnings.push('"' + q.text.slice(0, 50) + '" needs at least two options, so it was skipped.');
      } else {
        const answer = q.answer;
        if (answer < 0 || answer >= q.options.length) {
          warnings.push('"' + q.text.slice(0, 50) + '" has no correct answer marked. Pick it after adding.');
        }
        const item = { text: q.text, options: q.options, answer: answer };
        if (q.explanation) item.explanation = q.explanation;
        out.push(item);
      }
      q = null;
      target = null;
    }
    function begin(text) {
      finish();
      q = { text: clean(text), options: [], answer: -1, explanation: '' };
      target = 'text';
    }

    lines.forEach(function (raw) {
      const line = raw.trim();
      if (!line) return;
      let m;
      if ((m = line.match(ANS)) && q && q.options.length) {
        q.answer = m[1].toUpperCase().charCodeAt(0) - 65;
        target = null;
        return;
      }
      if ((m = line.match(EXP)) && q && q.options.length) {
        q.explanation = clean(m[1]);
        target = 'exp';
        return;
      }
      if ((m = line.match(OPT)) && q) {
        let t = m[2];
        let correct = false;
        if (/\*\s*$/.test(t)) {
          correct = true;
          t = t.replace(/\s*\*+\s*$/, '');
        } else if (/^\*\s*/.test(t)) {
          correct = true;
          t = t.replace(/^\*\s*/, '');
        }
        const idx = q.options.length;
        // Options must come in order; a stray "A." inside question text is treated as text.
        if (m[1].toUpperCase().charCodeAt(0) - 65 === idx) {
          q.options.push(clean(t));
          if (correct) q.answer = idx;
          target = 'opt';
          return;
        }
      }
      if ((m = line.match(QSTART2))) return begin(m[1]);
      if ((m = line.match(QSTART)) && (!q || q.options.length > 0 || !q.text)) return begin(m[2]);
      if (!q) return begin(line);
      if (target === 'text') q.text = clean(q.text + ' ' + line);
      else if (target === 'opt') q.options[q.options.length - 1] = clean(q.options[q.options.length - 1] + ' ' + line);
      else if (target === 'exp') q.explanation = clean(q.explanation + ' ' + line);
      else if (q.options.length > 0) begin(line); // new question without a number
    });
    finish();
    return { questions: out, warnings: warnings };
  };
})((window.OA = window.OA || {}));
