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
      const ops = await page.getOperatorList(); // loads the fonts, so their names (and so bold) can be read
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
      const pw = page.view[2] - page.view[0];
      const ph = page.view[3] - page.view[1];
      pages.push({ n: n, w: pw, h: ph, items: items, images: imageRects(ops, pdfjs.OPS, n, pw * ph), pdfPage: page });
      if (onProgress) onProgress(n, doc.numPages);
    }
    return pages;
  }

  // Where each picture sits on the page (PDF units, origin bottom-left). Pictures inside other pictures' frames, tiny icons and
  // full-page backgrounds are ignored.
  function mul(A, B) {
    return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3],
      A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  }
  function imageRects(ops, OPS, pageNo, pageArea) {
    const found = [];
    if (!OPS) return found;
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const a = ops.argsArray[i];
      if (fn === OPS.save) stack.push(ctm.slice());
      else if (fn === OPS.restore) { if (stack.length) ctm = stack.pop(); }
      else if (fn === OPS.transform) ctm = mul(ctm, a);
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm.slice()); if (a && a[0]) ctm = mul(ctm, a[0]); }
      else if (fn === OPS.paintFormXObjectEnd) { if (stack.length) ctm = stack.pop(); }
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
        const xs = [], ys = [];
        [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c) {
          xs.push(ctm[0] * c[0] + ctm[2] * c[1] + ctm[4]);
          ys.push(ctm[1] * c[0] + ctm[3] * c[1] + ctm[5]);
        });
        const x = Math.min.apply(null, xs), y = Math.min.apply(null, ys);
        const w = Math.max.apply(null, xs) - x, h = Math.max.apply(null, ys) - y;
        if (w < 48 || h < 48 || w * h > pageArea * 0.85) continue;
        const dup = found.some(function (f) { return Math.abs(f.x - x) < 4 && Math.abs(f.y - y) < 4 && Math.abs(f.w - w) < 6 && Math.abs(f.h - h) < 6; });
        if (!dup) found.push({ x: x, y: y, w: w, h: h, top: y + h });
      }
    }
    found.sort(function (p, q) { return q.top - p.top; });
    found.forEach(function (f, k) { f.id = 'p' + pageNo + '-' + k; });
    return found;
  }

  // Browser only: draws each page that has pictures and cuts the pictures out as JPEG files.
  // Returns { id: { blob, w, h } }. A page that cannot be drawn simply loses its pictures.
  async function renderImages(pages, onProgress) {
    const map = {};
    const withPics = pages.filter(function (p) { return p.images && p.images.length && p.pdfPage; });
    const SCALE = 2.4;
    function toBlob(canvas, q) { return new Promise(function (res) { canvas.toBlob(res, 'image/jpeg', q); }); }
    for (let n = 0; n < withPics.length; n++) {
      const p = withPics[n];
      try {
        const vp = p.pdfPage.getViewport({ scale: SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await p.pdfPage.render({ canvasContext: ctx, canvas: canvas, viewport: vp }).promise;
        const keep = [];
        for (const im of p.images) {
          const t = vp.transform; // [a b c d e f] maps PDF units to canvas pixels
          const px = function (X, Y) { return [t[0] * X + t[2] * Y + t[4], t[1] * X + t[3] * Y + t[5]]; };
          const a = px(im.x, im.y), b = px(im.x + im.w, im.y + im.h);
          const r = [a[0], a[1], b[0], b[1]];
          const x = Math.max(0, Math.floor(Math.min(r[0], r[2])));
          const y = Math.max(0, Math.floor(Math.min(r[1], r[3])));
          const w = Math.min(canvas.width - x, Math.ceil(Math.abs(r[2] - r[0])));
          const h = Math.min(canvas.height - y, Math.ceil(Math.abs(r[3] - r[1])));
          if (w < 40 || h < 40) continue;
          const crop = document.createElement('canvas');
          crop.width = w; crop.height = h;
          const cx = crop.getContext('2d');
          cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h);
          cx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
          let blob = await toBlob(crop, 0.85);
          if (blob && blob.size > 1500000) blob = await toBlob(crop, 0.65);
          if (blob) { map[im.id] = { blob: blob, w: w, h: h }; keep.push(im); }
          crop.width = 0;
        }
        p.images = keep;
        canvas.width = 0;
      } catch (e) {
        if (typeof console !== 'undefined') console.warn('picture render failed', e && e.message);
        p.images = [];
      }
      if (onProgress) onProgress(n + 1, withPics.length);
    }
    return map;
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
      const pageLines = [];
      buildLines(p).forEach(function (l) {
        const text = l.real.map(function (i) { return i.s; }).join('').trim();
        const foot = (l.size < body * 0.88 && (l.y < 70 || l.y > p.h - 50)) || /\|\s*Page\s*\d+\s*$/i.test(text);
        if (!foot) { l.pageH = p.h; l.text = text; pageLines.push(l); }
      });
      (p.images || []).forEach(function (im) {
        pageLines.push({ isImg: true, img: im, page: p.n, y: im.top, x0: im.x, x1: im.x + im.w, size: 0, text: '', real: [], items: [], allBold: false, pageH: p.h });
      });
      pageLines.sort(function (a, b) { return b.y - a.y; });
      pageLines.forEach(function (l) { lines.push(l); });
    });
    const maxRight = Math.max.apply(null, lines.filter(function (l) { return !l.isImg && l.size <= body * 1.05; }).map(function (l) { return l.x1; }).concat([0]));
    const leftMargin = Math.min.apply(null, lines.filter(function (l) { return !l.isImg && l.size <= body * 1.05; }).map(function (l) { return l.x0; }).concat([9999]));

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
      if (l.consumed) return;
      if (l.isImg) {
        if (cur.intro) return; // logos and decoration on the title page
        closeTable(); list = null;
        if (cur.pages.indexOf(l.page) < 0) cur.pages.push(l.page);
        // the caption sits right under the picture: "Figure 2.1 - ...", then a small "Source: ..." line
        let caption = '';
        let k = idx + 1;
        const cap0 = lines[k];
        if (cap0 && !cap0.isImg && cap0.page === l.page && /^(?:Fig\.?|Figure)\s*\d/i.test(cap0.text)) {
          const parts = [];
          let prevCap = null;
          while (k < lines.length) {
            const c = lines[k];
            if (c.isImg || c.page !== l.page) break;
            const isSource = /^Source\b/i.test(c.text);
            const continues = prevCap ? Math.abs(c.size - prevCap.size) < 0.6 && prevCap.y - c.y < c.size * 2.2 && !isSource && !c.isChapter && !c.isBig : true;
            if (isSource && prevCap) { c.consumed = true; k++; break; }
            if (!continues) break;
            parts.push(c.text); c.consumed = true; prevCap = c; k++;
          }
          caption = parts.join(' ');
        }
        push({ t: 'img', id: l.img.id, alt: caption, line: l });
        return;
      }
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
        else if (b.t === 'img') {
          const alt = clean(b.alt || 'Diagram').replace(/\[/g, '(').replace(/\]/g, ')');
          out.push('\n![' + alt + '](img:' + b.id + ')\n');
        } else if (b.t === 'p') {
          const text = clean(b.text);
          const lst = !CALLOUT.test(b.text) && OA.inlineList ? OA.inlineList.split(text) : null;
          if (lst) {
            if (lst.lead) out.push('\n' + lst.lead + '\n');
            out.push('\n' + lst.items.map(function (it, k) { return (k + 1) + '. ' + it; }).join('\n') + '\n');
            if (lst.tail) out.push('\n' + lst.tail + '\n');
          } else out.push('\n' + (CALLOUT.test(b.text) ? '> ' : '') + text + '\n');
        }
        if (b.t === 'table') {
          const esc = function (s) { return String(s).replace(/\|/g, '\\|'); };
          const head = b.rows[0];
          out.push('\n| ' + head.map(esc).join(' | ') + ' |\n| ' + head.map(function () { return '---'; }).join(' | ') + ' |\n' + b.rows.slice(1).map(function (r) { return '| ' + r.map(esc).join(' | ') + ' |'; }).join('\n') + '\n');
        }
      });
      c.body = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '');
      c.flags = [];
      c.images = (c.body.match(/\]\(img:/g) || []).length;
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

  OA.pdfparse = { extractPages: extractPages, renderImages: renderImages, parse: parse };
})((typeof window !== 'undefined' ? (window.OA = window.OA || {}) : (globalThis.OA = globalThis.OA || {})));
