/* Turns a text PDF into chapters of notes (Markdown). Free, runs in the browser, nothing is uploaded.
   Built for notes laid out like the OPTIQ note PDFs: "Chapter N: Title" headings, numbered sections,
   bullets, bold lead-ins, callouts and tables. Anything it is unsure about is flagged for review. */
(function (OA) {
  'use strict';

  // ---------- 1. read the PDF with pdf.js (any pdf.js build, browser or Node) ----------
  // pdfjs: the pdf.js module. data: Uint8Array. Returns pages of positioned text pieces.
  async function extractPages(pdfjs, data, onProgress) {
    const doc = await pdfjs.getDocument({ data: data, useSystemFonts: true }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      await page.getOperatorList(); // loads the fonts, so their names (and so bold) can be read
      const names = {};
      const items = [];
      tc.items.forEach(function (it) {
        if (typeof it.str !== 'string' || it.str === '') return;
        const t = it.transform;
        if (Math.abs(t[1]) > 0.01 || Math.abs(t[2]) > 0.01) return; // rotated text (stamps, margins)
        if (!(it.fontName in names)) {
          try { names[it.fontName] = String(page.commonObjs.get(it.fontName).name || ''); } catch (e) { names[it.fontName] = ''; }
        }
        items.push({ s: it.str, x: t[4], y: t[5], size: Math.abs(t[3]), w: it.width, bold: /bold|black|heavy|semibold|demi|,bd|-bd/i.test(names[it.fontName]) });
      });
      pages.push({ n: n, w: page.view[2] - page.view[0], h: page.view[3] - page.view[1], items: items });
      if (onProgress) onProgress(n, doc.numPages);
    }
    return pages;
  }

  // ---------- 2. lines ----------
  function round1(v) { return Math.round(v * 10) / 10; }

  function mostCommonSize(pages) {
    const tally = {};
    pages.forEach(function (p) {
      p.items.forEach(function (it) {
        if (!it.s.trim()) return;
        const k = round1(it.size);
        tally[k] = (tally[k] || 0) + it.s.length;
      });
    });
    let best = 11, bestN = 0;
    Object.keys(tally).forEach(function (k) { if (tally[k] > bestN) { bestN = tally[k]; best = parseFloat(k); } });
    return best;
  }

  function buildLines(page) {
    const items = page.items.filter(function (it) { return it.s.length > 0; }).slice().sort(function (a, b) { return b.y - a.y || a.x - b.x; });
    const rows = [];
    items.forEach(function (it) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(last.y - it.y) <= Math.max(2, it.size * 0.3)) last.items.push(it);
      else rows.push({ y: it.y, items: [it] });
    });
    return rows.map(function (r) {
      r.items.sort(function (a, b) { return a.x - b.x; });
      const real = r.items.filter(function (i) { return i.s.trim(); });
      if (!real.length) return null;
      const size = Math.max.apply(null, real.map(function (i) { return i.size; }));
      const x0 = real[0].x;
      const last = real[real.length - 1];
      return {
        page: page.n, y: r.y, x0: x0, x1: last.x + last.w, size: size, items: r.items, real: real,
        allBold: real.every(function (i) { return i.bold; }),
      };
    }).filter(Boolean);
  }

  // Text of a run of pieces, with **bold** around the bold stretches.
  function inlineText(items) {
    let out = '';
    let open = false;
    let pendingSpace = '';
    items.forEach(function (it, idx) {
      const prev = items[idx - 1];
      let s = it.s;
      if (prev && !/^\s/.test(s) && !/\s$/.test(prev.s) && it.x - (prev.x + prev.w) > it.size * 0.12) s = ' ' + s;
      const lead = s.match(/^\s*/)[0];
      const trail = s.match(/\s*$/)[0];
      const core = s.trim();
      if (!core) { pendingSpace += s ? ' ' : ''; return; }
      if (it.bold && !open) { out += pendingSpace + lead + '**'; open = true; }
      else if (!it.bold && open) { out = out.replace(/\s+$/, '') + '**' + (/\s$/.test(out) ? ' ' : ' '); open = false; out += pendingSpace + lead; }
      else out += pendingSpace + lead;
      pendingSpace = '';
      out += core;
      pendingSpace = trail;
    });
    if (open) out = out.replace(/\s+$/, '') + '**';
    return out.replace(/\*\*\s*\*\*/g, '').replace(/\s{2,}/g, ' ').replace(/\*\*(\s+)/g, '**$1').trim();
  }

  function cellsOf(line) {
    const gap = Math.max(14, line.size * 1.3);
    const cells = [];
    let cur = null;
    line.real.forEach(function (it, i) {
      const prev = line.real[i - 1];
      if (!cur || it.x - (prev.x + prev.w) > gap) { cur = { x: it.x, items: [] }; cells.push(cur); }
      cur.items.push(it);
    });
    return cells.map(function (c) { return { x: c.x, text: inlineText(c.items).replace(/\*\*/g, ''), bold: c.items.every(function (i) { return i.bold || !i.s.trim(); }) }; });
  }

  const CALLOUT = /^\*\*\s*(Optometry Link|Clinical Link|Clinical Note|Quick Check|Common Mistakes?|Exam Trick|Exam Tip|Exam Tips|Worked Examples?|Remember|Warning|Note|Key Point|Key Points|Tip|Summary)\b[^*]*\*\*/i;

  // ---------- 3. blocks ----------
  function parse(pages) {
    const body = mostCommonSize(pages);
    const warnings = [];
    let lines = [];
    pages.forEach(function (p) {
      buildLines(p).forEach(function (l) {
        const text = l.real.map(function (i) { return i.s; }).join('').trim();
        const foot = (l.size < body * 0.88 && (l.y < 70 || l.y > p.h - 50)) || /\|\s*Page\s*\d+\s*$/i.test(text);
        if (!foot) { l.pageH = p.h; l.text = text; lines.push(l); }
      });
    });
    const maxRight = Math.max.apply(null, lines.filter(function (l) { return l.size <= body * 1.05; }).map(function (l) { return l.x1; }).concat([0]));
    const leftMargin = Math.min.apply(null, lines.filter(function (l) { return l.size <= body * 1.05; }).map(function (l) { return l.x0; }).concat([9999]));

    const isChapter = function (l) { return /^Chapter\s+\d+\s*[:.\-–]/i.test(l.text) && l.size >= body * 1.3 && l.allBold; };
    const anyChapterWord = lines.some(isChapter);
    const isBigHeading = function (l) { return l.allBold && l.size >= body * 1.45; };

    // merge wrapped heading lines (a long chapter title wraps onto a second line)
    const merged = [];
    lines.forEach(function (l) {
      const prev = merged[merged.length - 1];
      const head = anyChapterWord ? isChapter(l) : isBigHeading(l);
      const prevHead = prev && (anyChapterWord ? prev.isChapter : prev.isBig);
      if (prev && prevHead && l.allBold && Math.abs(l.size - prev.size) < 0.6 && l.page === prev.page && prev.y - l.y < l.size * 1.8 && !head) {
        prev.text += ' ' + l.text; prev.real = prev.real.concat(l.real); prev.items = prev.items.concat(l.items); prev.y = l.y; return;
      }
      if (anyChapterWord) l.isChapter = isChapter(l); else l.isBig = isBigHeading(l);
      merged.push(l);
    });
    lines = merged;

    const chapters = [];
    let cur = { title: 'Introduction', intro: true, blocks: [], pages: [] };
    chapters.push(cur);
    let prevLine = null;
    let table = null; // { cols:[x], rows:[[text]], header:[...] }
    let list = null;  // the bullet currently being filled

    function closeTable() {
      if (!table) return;
      const rows = [];
      let prev = null;
      table.lines.forEach(function (ln) {
        const startsRow = !prev || prev.page !== ln.page || prev.y - ln.y >= body * 1.8;
        if (startsRow) rows.push(table.cols.map(function () { return ''; }));
        const row = rows[rows.length - 1];
        splitByColumns(ln.line, table.cols).forEach(function (text, k) {
          if (text) row[k] = (row[k] + ' ' + text).trim();
        });
        prev = ln;
      });
      cur.blocks.push({ t: 'table', rows: rows });
      cur.hasTable = true;
      table = null;
    }
    function lastBlock() { return cur.blocks[cur.blocks.length - 1]; }
    function push(b) { closeTable(); cur.blocks.push(b); prevLine = b.line || prevLine; }

    lines.forEach(function (l, idx) {
      const big = anyChapterWord ? l.isChapter : l.isBig;
      if (big) {
        closeTable(); list = null;
        const title = l.text.replace(/^Chapter\s+\d+\s*[:.\-–]\s*/i, '').replace(/\s+/g, ' ').trim();
        const num = (l.text.match(/^Chapter\s+(\d+)/i) || [])[1];
        cur = { title: title, num: num ? parseInt(num, 10) : null, blocks: [], pages: [l.page] };
        chapters.push(cur);
        prevLine = null;
        return;
      }
      if (cur.intro && (l.size >= body * 1.3 || /^Contents$/i.test(l.text) || /^Chapter\s+\d+\s*[:.\-–]/i.test(l.text))) return; // title page and contents list
      if (cur.pages.indexOf(l.page) < 0) cur.pages.push(l.page);

      // tables: several pieces lined up in columns. Cells that wrap sit on their own lines, so rows are built when the table ends.
      const cells = cellsOf(l);
      const aligned = function (xs, cols) { return xs.every(function (x) { return cols.some(function (c) { return Math.abs(c - x) <= 3; }); }); };
      if (table) {
        // a line belongs to the table when it starts exactly at one of the columns
        if (aligned([l.x0], table.cols)) {
          table.lines.push({ y: l.y, page: l.page, line: l });
          prevLine = l;
          return;
        }
        closeTable();
      }
      if (cells.length >= 2) {
        const next = lines[idx + 1];
        const nextCells = next && next.page === l.page ? cellsOf(next) : [];
        const cols = cells.map(function (c) { return c.x; });
        if (nextCells.length && aligned(nextCells.map(function (c) { return c.x; }), cols)) {
          closeTable(); list = null;
          table = { cols: cols, lines: [{ y: l.y, page: l.page, line: l }] };
          prevLine = l;
          return;
        }
      }

      // headings inside a chapter
      if (l.allBold && l.size >= body * 1.12) {
        closeTable(); list = null;
        push({ t: 'h', text: l.text.replace(/\*\*/g, ''), line: l });
        return;
      }
      if (l.allBold && l.size >= body * 1.03 && l.text.length < 90 && l.real.length <= 8) {
        closeTable(); list = null;
        push({ t: 'h', text: l.text.replace(/\*\*/g, ''), line: l });
        return;
      }

      const text = inlineText(l.items);
      const bulletM = text.match(/^(?:[\u2022\u25CF\u25AA\u25E6\u2023\u2043]|[*\-\u2013\u2014](?=\s))\s*(.*)$/);
      const orderedM = !bulletM && l.x0 > leftMargin + 6 && text.match(/^(\d{1,2})[.)]\s+(.*)$/);
      if (bulletM || orderedM) {
        closeTable();
        const item = { t: 'li', text: bulletM ? bulletM[1] : text, x0: l.x0, line: l, ordered: false };
        push(item);
        list = item;
        return;
      }

      // continuation of a bullet: indented under it
      const lb = lastBlock();
      const gapY = prevLine && prevLine.page === l.page ? prevLine.y - l.y : null;
      if (list && lb === list && l.x0 >= list.x0 - 1 && l.x0 <= list.x0 + 3 && gapY !== null && gapY < body * 1.75) {
        list.text = (list.text + ' ' + text).replace(/\s+/g, ' ');
        list.line = l; prevLine = l;
        return;
      }
      list = null;

      // continuation of a paragraph (same page, tight spacing; or across a page break when the line above ran to the margin)
      if (lb && lb.t === 'p' && Math.abs(l.x0 - lb.x0) <= 4 && !CALLOUT.test(text)) {
        const sameLook = Math.abs(l.size - lb.line.size) < 0.6;
        const tight = gapY !== null && gapY < body * 1.75;
        const acrossPage = gapY === null && lb.line.x1 >= maxRight - 14 && !/[.!?:]$/.test(lb.text);
        if (sameLook && (tight || acrossPage)) {
          lb.text = (lb.text + ' ' + text).replace(/\s+/g, ' ');
          lb.line = l; prevLine = l;
          return;
        }
      }
      push({ t: 'p', text: text, x0: l.x0, line: l });
    });
    closeTable();

    // ---------- 4. Markdown ----------
    chapters.forEach(function (c) {
      const out = [];
      let inList = false;
      c.blocks.forEach(function (b) {
        const clean = function (s) { return s.replace(/\s+/g, ' ').trim(); };
        if (b.t === 'li') { out.push((inList ? '' : '\n') + '- ' + clean(b.text)); inList = true; return; }
        inList = false;
        if (b.t === 'h') out.push('\n## ' + clean(b.text) + '\n');
        else if (b.t === 'p') out.push('\n' + (CALLOUT.test(b.text) ? '> ' : '') + clean(b.text) + '\n');
        else if (b.t === 'table') {
          const esc = function (s) { return String(s).replace(/\|/g, '\\|'); };
          const head = b.rows[0];
          out.push('\n| ' + head.map(esc).join(' | ') + ' |\n| ' + head.map(function () { return '---'; }).join(' | ') + ' |\n' + b.rows.slice(1).map(function (r) { return '| ' + r.map(esc).join(' | ') + ' |'; }).join('\n') + '\n');
        }
      });
      c.body = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '');
      c.flags = [];
      if (c.hasTable) c.flags.push('Contains a table. Check that the columns look right.');
      if (c.body.length < 400 && !c.intro) c.flags.push('Very short. It may have been split by mistake.');
      if (!c.title) c.flags.push('No title found.');
    });
    const intro = chapters[0];
    const real = chapters.slice(1);
    if (!real.length) warnings.push('No chapters were found. This PDF may be scanned (pictures of pages) or laid out differently. You can still add topics by pasting the text.');
    if (intro.body && real.length) { intro.title = 'Introduction'; intro.skipByDefault = true; real.unshift(intro); }
    return { chapters: real, warnings: warnings, bodySize: body };
  }

  // Put each piece of a line into the table column it starts in, whatever the gaps between words are.
  function splitByColumns(line, cols) {
    const groups = cols.map(function () { return []; });
    line.real.forEach(function (it) {
      let k = 0;
      cols.forEach(function (c, i) { if (it.x >= c - 3) k = i; });
      groups[k].push(it);
    });
    return groups.map(function (g) { return g.length ? inlineText(g).replace(/\*\*/g, '') : ''; });
  }

  function nearest(cols, x) {
    let best = 0;
    cols.forEach(function (c, i) { if (Math.abs(c - x) < Math.abs(cols[best] - x)) best = i; });
    return best;
  }

  OA.pdfparse = { extractPages: extractPages, parse: parse };
})((typeof window !== 'undefined' ? (window.OA = window.OA || {}) : (globalThis.OA = globalThis.OA || {})));
