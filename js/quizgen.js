/* Makes draft quiz questions from topic notes, with simple rules (no AI, no cost, works offline).

   It looks for four things in the notes:
     terms    "**Prophase** — chromosomes condense ..." and "The nucleus is the control centre ..."
     blanks   a sentence that mentions one of those terms (the term is hidden)
     lists    "1. ... 2. ... 3. ..." or bullet lists, including "(1) ... (2) ..." written inline
     tables   a pipe table: "what is the Ribosome size of a prokaryotic cell?"
   The questions are drafts. An admin reads and fixes them before publishing.

   OA.quizgen.generate(topics, { count, options, types, seed })
     topics   [{ title, body }]
     count    how many questions to make (1 to 50)
     options  how many answers each question has (2 to 6)
     types    any of 'term', 'define', 'blank', 'list', 'table'
   Returns { questions, wanted, notes } where each question is { text, options, answer, explanation }. */
(function (OA) {
  'use strict';

  const TYPES = ['term', 'define', 'blank', 'list', 'table'];
  const NOT_SUBJECT = /^(it|this|that|these|those|there|they|both|each|some|many|most|all|one|here|such|its|their|his|her|we|you|in|on|at|for|if|when|while|as|an?|the|not|no|any|which|what|how|why|who|only|also|other|another|every|either|neither|negative|positive)$/i;

  // ---------- helpers ----------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function plain(s) {
    return String(s || '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\\([*`|\\])/g, '$1')
      .replace(/\*+|`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  const key = function (s) { return plain(s).toLowerCase(); };
  const escRe = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  const clip = function (s, n) { return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
  const upFirst = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  const lowFirst = function (s) { return /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; };

  // Cut at the first sentence end ("... end. Next ...") without splitting abbreviations.
  const ABBREV = /(?:\b[a-z]|e\.g|i\.e|vs|etc|fig|approx|cf|no|Dr|Mr|Mrs)$/i;
  function sentences(text) {
    const out = [];
    const re = /[.!?]\s+(?=[A-Z(*"“])/g;
    let start = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m[0][0] === '.' && ABBREV.test(text.slice(start, m.index))) continue;
      out.push(text.slice(start, m.index + 1).trim());
      start = m.index + m[0].length;
    }
    const rest = text.slice(start).trim();
    if (rest) out.push(rest);
    return out;
  }
  function firstSentence(text) {
    const s = sentences(text);
    return s.length ? s[0] : text;
  }
  const trimEnd = function (s) { return s.replace(/[\s;,.:]+$/, '').trim(); };

  // ---------- read the notes ----------
  function cleanTerm(raw) {
    let t = plain(raw);
    const k = t.lastIndexOf('. ');
    if (k >= 0) t = t.slice(k + 2);
    t = t.replace(/^\d+(\.\d+)*\s+/, '').replace(/[.:]+$/, '').trim();
    if (!t || t.length > 60 || t.split(/\s+/).length > 6 || /^\d+$/.test(t)) return '';
    return t;
  }

  function readTopic(topic, index) {
    const title = plain(topic.title);
    const lines = String(topic.body || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = []; // { t: 'p'|'list'|'table', ... }
    let i = 0;
    const isSep = function (l) { return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l) && l.indexOf('-') >= 0; };
    const itemRe = /^\s*(?:[-*•]|\d{1,3}[.)])\s+(\S.*)$/;
    function cells(line) {
      let t = line.trim();
      if (t[0] === '|') t = t.slice(1);
      if (t[t.length - 1] === '|') t = t.slice(0, -1);
      const parts = [];
      let cur = '';
      for (let k = 0; k < t.length; k++) {
        if (t[k] === '\\' && t[k + 1] === '|') { cur += '|'; k++; continue; }
        if (t[k] === '|') { parts.push(cur); cur = ''; continue; }
        cur += t[k];
      }
      parts.push(cur);
      return parts.map(function (c) { return plain(c); });
    }
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim() || /^\s*!\[/.test(line) || /^\s*#{1,3}\s/.test(line) || /^\s*>/.test(line) || /^\s*-{3,}\s*$/.test(line)) { i++; continue; }
      if (/^\s*\|/.test(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
        const head = cells(line);
        const rows = [];
        i += 2;
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
        blocks.push({ t: 'table', head: head, rows: rows });
        continue;
      }
      if (itemRe.test(line)) {
        const items = [];
        while (i < lines.length && itemRe.test(lines[i])) { items.push(plain(lines[i].match(itemRe)[1])); i++; }
        blocks.push({ t: 'list', items: items });
        continue;
      }
      const para = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() && !itemRe.test(lines[i]) && !/^\s*(\||#|>|!\[)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
      blocks.push({ t: 'p', raw: para.join(' ') });
    }

    // Written-out "(1) ... (2) ... (3) ..." inside a paragraph counts as a list.
    if (OA.inlineList) {
      for (let b = 0; b < blocks.length; b++) {
        if (blocks[b].t !== 'p') continue;
        const r = OA.inlineList.split(blocks[b].raw);
        if (!r) continue;
        const repl = [];
        if (r.lead) repl.push({ t: 'p', raw: r.lead });
        repl.push({ t: 'list', items: r.items.map(plain) });
        if (r.tail) repl.push({ t: 'p', raw: r.tail });
        blocks.splice.apply(blocks, [b, 1].concat(repl));
        b += repl.length - 1;
      }
    }

    const out = { title: title, index: index, glossary: [], defs: [], sentences: [], lists: [], tables: [] };
    blocks.forEach(function (b, n) {
      if (b.t === 'table') { out.tables.push(b); return; }
      if (b.t === 'list') {
        const prev = blocks[n - 1];
        let lead = '';
        if (prev && prev.t === 'p') {
          const pt = plain(prev.raw);
          if (/:$/.test(pt)) {
            const lastS = sentences(pt).pop().replace(/:$/, '');
            if (lastS.length <= 70) lead = lastS;
          } else if (pt.length <= 80) lead = pt.replace(/^\d+(\.\d+)*\s+/, '').replace(/[.:]+$/, '');
        }
        // A bullet list written as "Term: explanation" is a glossary, not a list to memorise.
        const gl = b.items.map(function (it) {
          const m3 = it.match(/^([^:—–]{2,50}?)\s*(?::|—|–|\s-\s)\s+(\S.{11,})$/);
          const term = m3 ? cleanTerm(m3[1]) : '';
          return term && !/^\d/.test(term) ? { term: term, desc: trimEnd(firstSentence(m3[2])), topic: index } : null;
        });
        if (b.items.length >= 3 && gl.filter(Boolean).length >= b.items.length * 0.6) {
          gl.forEach(function (g) { if (g && g.desc.length >= 12 && g.desc.length <= 260) out.glossary.push(g); });
          return;
        }
        if (lead) out.lists.push({ lead: lead, items: b.items.filter(function (x) { return x && x.length <= 160; }), topic: index });
        return;
      }
      // paragraph: glossary entries first ("**Term** — description")
      const raw = b.raw;
      const re = /\*\*([^*]{1,90}?)\*\*\s*(?:[—–:]|-\s)\s*/g;
      let m;
      const hits = [];
      while ((m = re.exec(raw))) hits.push({ term: cleanTerm(m[1]), from: m.index, to: re.lastIndex });
      const re2 = /\*\*([^*]{1,60}?):\*\*\s*/g;
      while ((m = re2.exec(raw))) hits.push({ term: cleanTerm(m[1]), from: m.index, to: re2.lastIndex });
      hits.forEach(function (h0, k) {
        if (!h0.term) return;
        let end = raw.indexOf('**', h0.to);
        if (end < 0) end = raw.length;
        const desc = trimEnd(firstSentence(plain(raw.slice(h0.to, end))));
        if (desc.length >= 12 && desc.length <= 260) out.glossary.push({ term: h0.term, desc: desc, topic: index });
      });
      plain(raw).split(/\s*(?:•)\s*/).forEach(function (chunk) {
        sentences(chunk).forEach(function (s) {
          if (s.length < 25 || s.length > 260) return;
          out.sentences.push({ text: s, topic: index });
          const m2 = s.match(/^(?:(?:The|A|An)\s+)?([A-Z][A-Za-z0-9'’\- ]{1,40}?)\s+(?:is|are|refers to|means|is called|is termed|is known as)\s+(?:(?:the|a|an)\s+)?(.{12,200}?)\.?$/);
          if (!m2) return;
          const subj = m2[1].trim();
          const words = subj.split(/\s+/);
          if (words.length > 4 || /\b(and|or)\b|,/i.test(subj) || NOT_SUBJECT.test(words[0]) || /^(figure|table|chapter)$/i.test(words[0])) return;
          if (m2[2].length >= 20) out.defs.push({ term: subj, desc: trimEnd(m2[2]), topic: index, sentence: s, weak: true });
        });
      });
    });
    return out;
  }

  // ---------- build options ----------
  // Picks wrong answers: same topic first, then the rest, similar in length to the right one.
  function pickWrong(correct, sameTopic, others, n, rand) {
    const seen = {};
    seen[key(correct)] = true;
    const take = function (list) {
      const out = [];
      shuffle(list, rand)
        .sort(function (a, b) { return Math.round(Math.abs(a.length - correct.length) / 10) - Math.round(Math.abs(b.length - correct.length) / 10); })
        .forEach(function (x) {
          const k = key(x);
          if (!x || seen[k]) return;
          seen[k] = true;
          out.push(x);
        });
      return out;
    };
    const first = take(sameTopic);
    const second = take(others);
    const all = first.concat(second);
    return all.length >= n ? all.slice(0, n) : null;
  }
  function finish(q, wrong, rand) {
    const opts = shuffle(wrong.concat([q.correct]), rand);
    return { text: q.text, options: opts, answer: opts.indexOf(q.correct), explanation: q.explanation || '' };
  }

  // ---------- generate ----------
  function generate(topics, opt) {
    opt = opt || {};
    const wanted = Math.max(1, Math.min(50, parseInt(opt.count, 10) || 10));
    const nOpt = Math.max(2, Math.min(6, parseInt(opt.options, 10) || 4));
    const types = (opt.types && opt.types.length ? opt.types : TYPES).filter(function (t) { return TYPES.indexOf(t) >= 0; });
    const rand = rng(opt.seed === undefined ? (Date.now() & 0x7fffffff) : opt.seed);
    const read = topics.map(readTopic);
    const notes = [];

    // term pool: glossary terms + "X is Y" subjects (glossary wins on a repeat)
    const facts = [];
    const seenTerm = {};
    read.forEach(function (t) {
      t.glossary.concat(t.defs).forEach(function (f) {
        const k = key(f.term);
        if (seenTerm[k] || f.term.length < 3) return;
        seenTerm[k] = true;
        facts.push(f);
      });
    });
    const termsAll = facts.map(function (f) { return f.term; });
    const termsOf = function (topic) { return facts.filter(function (f) { return f.topic === topic; }).map(function (f) { return f.term; }); };
    const descsOf = function (topic) { return facts.filter(function (f) { return f.topic === topic && f.desc.length <= 130; }).map(function (f) { return f.desc; }); };
    const descsAll = facts.filter(function (f) { return f.desc.length <= 130; }).map(function (f) { return f.desc; });

    const pools = { term: [], define: [], blank: [], list: [], table: [] };
    let shortOfAnswers = 0;
    const add = function (type, make) { pools[type].push(make); };

    // --- term / define ---
    facts.forEach(function (f) {
      const topicTitle = read[f.topic].title;
      if (f.desc.length <= 240) {
        add('term', function () {
          let desc = f.desc;
          const re = new RegExp('\\b' + escRe(f.term) + '(?:s|es)?\\b', 'ig');
          desc = desc.replace(re, '_____');
          const w = pickWrong(f.term, termsOf(f.topic).map(upFirst), termsAll.map(upFirst), nOpt - 1, rand);
          if (!w) { shortOfAnswers++; return null; }
          return finish({ text: 'Which term is described here? “' + upFirst(desc) + '”', correct: upFirst(f.term), explanation: upFirst(f.term) + ': ' + f.desc + '. (From “' + topicTitle + '”.)' }, w, rand);
        });
      }
      if (f.desc.length <= 130 && !f.weak) {
        add('define', function () {
          const w = pickWrong(upFirst(f.desc), descsOf(f.topic).map(upFirst), descsAll.map(upFirst), nOpt - 1, rand);
          if (!w) { shortOfAnswers++; return null; }
          return finish({ text: 'Which of these best describes ' + f.term + '?', correct: upFirst(f.desc), explanation: upFirst(f.term) + ': ' + f.desc + '. (From “' + topicTitle + '”.)' }, w, rand);
        });
      }
    });

    // --- blanks: a sentence that contains a known term ---
    const termsByLen = termsAll.filter(function (t) { return t.length >= 4 && t.length <= 40; }).sort(function (a, b) { return b.length - a.length; });
    read.forEach(function (t) {
      t.sentences.forEach(function (s) {
        if (s.text.length < 40 || s.text.length > 220) return;
        for (let k = 0; k < termsByLen.length; k++) {
          const term = termsByLen[k];
          const re = new RegExp('\\b' + escRe(term) + '\\b', 'i');
          const m = s.text.match(re);
          if (!m) continue;
          // do not blank the term that the sentence itself defines ("The X is ...") - that is a "term" question
          if (new RegExp('^(?:(?:The|A|An)\\s+)?' + escRe(term) + '\\s+(?:is|are)\\b', 'i').test(s.text)) continue;
          const shown = m[0];
          const stem = s.text.replace(new RegExp('\\b' + escRe(term) + '\\b', 'ig'), '_____');
          if (stem.indexOf('_____') < 0 || stem.split('_____').length > 3 || /^_____\s*[—–:-]/.test(stem.trim())) continue;
          add('blank', function () {
            const lower = lowFirst(shown) === shown && !/^[A-Z]/.test(shown);
            const fix = function (x) { return lower ? lowFirst(x) : upFirst(x); };
            const blocked = s.text.toLowerCase();
            const same = termsOf(t.index).filter(function (x) { return blocked.indexOf(x.toLowerCase()) < 0; }).map(fix);
            const rest = termsAll.filter(function (x) { return blocked.indexOf(x.toLowerCase()) < 0; }).map(fix);
            const w = pickWrong(shown, same, rest, nOpt - 1, rand);
            if (!w) { shortOfAnswers++; return null; }
            return finish({ text: 'Fill in the blank: ' + stem, correct: shown, explanation: s.text + ' (From “' + t.title + '”.)' }, w, rand);
          });
          break; // one blank per sentence
        }
      });
    });

    // --- lists ---
    const allLists = [];
    read.forEach(function (t) { t.lists.forEach(function (l) { if (l.items.length >= 3) allLists.push({ lead: l.lead, items: l.items, topic: t.index, id: allLists.length }); }); });
    allLists.forEach(function (l) {
      const topicTitle = read[l.topic].title;
      const others = [];
      allLists.forEach(function (o) { if (o.id !== l.id) o.items.forEach(function (x) { if (!l.items.some(function (y) { return key(y) === key(x); })) others.push(x); }); });
      const sameTopic = [];
      allLists.forEach(function (o) { if (o.id !== l.id && o.topic === l.topic) o.items.forEach(function (x) { sameTopic.push(x); }); });
      const why = 'The list “' + l.lead + '”: ' + clip(l.items.join('; '), 300) + ' (From “' + topicTitle + '”.)';
      const leadText = lowFirst(l.lead);
      l.items.forEach(function (item) {
        add('list', function () {
          const w = pickWrong(item, sameTopic.filter(function (x) { return l.items.indexOf(x) < 0; }), others, nOpt - 1, rand);
          if (!w) { shortOfAnswers++; return null; }
          return finish({ text: 'Which of these belongs to “' + leadText + '”?', correct: item, explanation: why }, w, rand);
        });
      });
      if (l.items.length >= nOpt - 1 && others.length) {
        add('list', function () {
          const inside = shuffle(l.items, rand).slice(0, nOpt - 1);
          const out = shuffle(others, rand)[0];
          const opts = shuffle(inside.concat([out]), rand);
          return { text: 'Which of these is NOT part of “' + leadText + '”?', options: opts, answer: opts.indexOf(out), explanation: why };
        });
      }
    });

    // --- tables: "what is the <column> for <row>?" ---
    read.forEach(function (t) {
      t.tables.forEach(function (tb) {
        if (tb.head.length < 2 || tb.rows.length < 2) return;
        tb.rows.forEach(function (row, r) {
          for (let c = 1; c < tb.head.length; c++) {
            const val = row[c];
            if (!val || val.length > 110 || /^[–—-]+$/.test(val) || !row[0] || !tb.head[c]) continue;
            add('table', function () {
              const sameRow = row.slice(1).filter(function (x, j) { return j + 1 !== c && x; });
              const sameCol = tb.rows.map(function (rr) { return rr[c]; }).filter(function (x, j) { return j !== r && x; });
              const w = pickWrong(val, sameRow, sameCol, nOpt - 1, rand);
              if (!w) { shortOfAnswers++; return null; }
              const stem = tb.head[0] && !/^(feature|property|characteristic|item|parameter)$/i.test(tb.head[0])
                ? 'For “' + row[0] + '”, what is the entry under “' + tb.head[c] + '”?'
                : tb.head[c] + ': what is its “' + row[0] + '”?';
              return finish({ text: stem, correct: val, explanation: tb.head[c] + ' — ' + row[0] + ': ' + val + '. (From “' + t.title + '”.)' }, w, rand);
            });
          }
        });
      });
    });

    // ---------- choose: mix the kinds, spread over topics ----------
    const queues = types.map(function (type) { return shuffle(pools[type], rand); });
    const made = [];
    const seenStem = {};
    let progress = true;
    while (made.length < wanted && progress) {
      progress = false;
      for (let qi = 0; qi < queues.length && made.length < wanted; qi++) {
        while (queues[qi].length) {
          const q = queues[qi].pop()();
          if (!q) continue;
          const k = key(q.text);
          if (seenStem[k]) continue;
          seenStem[k] = true;
          made.push(q);
          progress = true;
          break;
        }
      }
    }
    const final = shuffle(made, rand);
    if (final.length < wanted) {
      notes.push('Only ' + final.length + ' ' + (final.length === 1 ? 'question' : 'questions') + ' could be made from these notes, not ' + wanted + '.' +
        (shortOfAnswers ? ' Some were skipped because there were not enough different answers to fill ' + nOpt + ' options. Try fewer options.' : ' Notes with bold terms, lists and tables give the most questions.'));
    }
    return { questions: final, wanted: wanted, notes: notes };
  }

  OA.quizgen = { generate: generate, TYPES: TYPES };
})((typeof window !== 'undefined' ? (window.OA = window.OA || {}) : (globalThis.OA = globalThis.OA || {})));
