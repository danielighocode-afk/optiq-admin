/* Finds a list written inside a paragraph, like "Living things show: (1) cells; (2) growth; (3) reproduction. They ..."
   and returns it as separate items so it can be shown as a neat numbered list.
   Only a run of three or more consecutive numbers starting at (1) counts, so a lone "(1)" or "see (2)" is left alone.
   The app has the same rules in src/markdown.tsx; keep the two in step. */
(function (OA) {
  'use strict';
  const ABBREV = /(?:\b[a-z]|e\.g|i\.e|vs|etc|fig|approx|cf|no)$/i;

  function evenBold(s) { return ((s.match(/\*\*/g) || []).length % 2) === 0; }

  // Cut "Last item. Next sentence." into the item and the sentence that follows the list.
  function cutTail(s) {
    const re = /\.\s+(?=[A-Z(*])/g;
    let m;
    while ((m = re.exec(s))) {
      if (ABBREV.test(s.slice(0, m.index))) continue;
      return { item: s.slice(0, m.index), tail: s.slice(m.index + 1).trim() };
    }
    return { item: s, tail: '' };
  }

  function split(text) {
    text = String(text || '');
    if (text.indexOf('(1)') < 0) return null;
    const re = /(^|[\s;:,.])\((\d{1,2})\)\s+/g;
    const marks = [];
    let m;
    while ((m = re.exec(text))) marks.push({ n: parseInt(m[2], 10), start: m.index + m[1].length, end: re.lastIndex });
    const first = marks.findIndex(function (x) { return x.n === 1; });
    if (first < 0) return null;
    const run = [marks[first]];
    for (let j = first + 1; j < marks.length; j++) if (marks[j].n === run.length + 1) run.push(marks[j]);
    if (run.length < 3) return null;

    const lead = text.slice(0, run[0].start).trim();
    const items = [];
    for (let k = 0; k < run.length; k++) {
      const end = k + 1 < run.length ? run[k + 1].start : text.length;
      items.push(text.slice(run[k].end, end).trim());
    }
    let tail = '';
    const last = cutTail(items[items.length - 1]);
    items[items.length - 1] = last.item;
    tail = last.tail;
    for (let k = 0; k < items.length; k++) {
      items[k] = items[k].replace(/\s*[;,]\s*(?:(?:and|or)\s*)?$/i, '').replace(/\s+(?:and|or)$/i, '').replace(/\.$/, '').trim();
      if (!items[k] || items[k].length > 600) return null;
    }
    if (![lead, tail].concat(items).every(evenBold)) return null;
    return { lead: lead, items: items, tail: tail };
  }

  OA.inlineList = { split: split };
})((typeof window !== 'undefined' ? (window.OA = window.OA || {}) : (globalThis.OA = globalThis.OA || {})));
