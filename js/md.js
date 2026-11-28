/* Notes format used for topics. A small, safe subset of Markdown:
   ## Heading   ### Sub-heading   **bold**   *italic*   - bullet   1. numbered   > callout   | table | rows |   ![caption](https://picture-address)
   Everything is built with DOM nodes and textContent, never innerHTML, so pasted text can never run as code.
   The app has the same rules in src/markdown.tsx; keep the two in step. */
(function (OA) {
  'use strict';
  const md = (OA.md = {});

  // ---------- inline: **bold**, *italic*, ***both***, `code` ----------
  md.inline = function (s) {
    const out = [];
    let i = 0;
    let buf = '';
    function flush() { if (buf) { out.push({ k: 't', s: buf }); buf = ''; } }
    while (i < s.length) {
      const rest = s.slice(i);
      let m = rest.match(/^\*\*\*([^\s*](?:[^*]*[^\s*])?)\*\*\*/);
      if (m) { flush(); out.push({ k: 'bi', s: m[1] }); i += m[0].length; continue; }
      m = rest.match(/^\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/);
      if (m) { flush(); out.push({ k: 'b', s: m[1] }); i += m[0].length; continue; }
      m = rest.match(/^\*([^\s*](?:[^*]*[^\s*])?)\*/);
      if (m) { flush(); out.push({ k: 'i', s: m[1] }); i += m[0].length; continue; }
      m = rest.match(/^`([^`\n]+)`/);
      if (m) { flush(); out.push({ k: 'c', s: m[1] }); i += m[0].length; continue; }
      if (rest[0] === '\\' && rest.length > 1 && '*`|\\'.indexOf(rest[1]) !== -1) { buf += rest[1]; i += 2; continue; }
      buf += rest[0];
      i += 1;
    }
    flush();
    return out;
  };

  // ---------- blocks ----------
  function splitRow(line) {
    let t = line.trim();
    if (t[0] === '|') t = t.slice(1);
    if (t[t.length - 1] === '|' && t[t.length - 2] !== '\\') t = t.slice(0, -1);
    const cells = [];
    let cur = '';
    for (let i = 0; i < t.length; i++) {
      if (t[i] === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue; }
      if (t[i] === '|') { cells.push(cur.trim()); cur = ''; continue; }
      cur += t[i];
    }
    cells.push(cur.trim());
    return cells;
  }
  const isSep = function (l) { return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l) && l.indexOf('-') !== -1; };
  const isBullet = function (l) { return /^\s*[-*•]\s+\S/.test(l); };
  const isOrdered = function (l) { return /^\s*\d{1,3}[.)]\s+\S/.test(l); };
  const startsBlock = function (l, next) {
    return /^\s*#{1,3}\s+\S/.test(l) || /^\s*>/.test(l) || /^\s*!\[[^\]]*\]\(\S+?\)\s*$/.test(l) || isBullet(l) || isOrdered(l) || /^\s*-{3,}\s*$/.test(l) || (/^\s*\|/.test(l) && next !== undefined && isSep(next));
  };

  md.parse = function (text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      let m = line.match(/^\s*(#{1,3})\s+(.*\S)\s*$/);
      if (m) { blocks.push({ t: 'h', l: m[1].length >= 3 ? 3 : 2, inl: md.inline(m[2].replace(/\s*#+\s*$/, '')) }); i++; continue; }
      if (/^\s*-{3,}\s*$/.test(line)) { blocks.push({ t: 'hr' }); i++; continue; }
      m = line.match(/^\s*!\[([^\]]*)\]\((\S+?)\)\s*$/);
      if (m) { blocks.push({ t: 'img', alt: m[1].trim(), src: m[2] }); i++; continue; }
      if (/^\s*\|/.test(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
        const head = splitRow(line);
        const rows = [];
        i += 2;
        while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
        const n = head.length;
        blocks.push({ t: 'tbl', head: head.map(md.inline), rows: rows.map(function (r) { const x = r.slice(0, n); while (x.length < n) x.push(''); return x.map(md.inline); }) });
        continue;
      }
      if (/^\s*>/.test(line)) {
        const parts = [];
        let cur = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          const c = lines[i].replace(/^\s*>\s?/, '');
          if (!c.trim()) { if (cur.length) parts.push(cur.join(' ')); cur = []; } else cur.push(c.trim());
          i++;
        }
        if (cur.length) parts.push(cur.join(' '));
        blocks.push({ t: 'q', paras: parts.map(md.inline) });
        continue;
      }
      if (isBullet(line) || isOrdered(line)) {
        const ordered = isOrdered(line);
        const items = [];
        let start = ordered ? parseInt(line.match(/^\s*(\d+)/)[1], 10) : 1;
        while (i < lines.length) {
          const l = lines[i];
          if (ordered ? isOrdered(l) : isBullet(l)) {
            items.push(l.replace(ordered ? /^\s*\d{1,3}[.)]\s+/ : /^\s*[-*•]\s+/, '').trim());
            i++;
          } else if (!l.trim()) {
            // one blank line between items of the same list keeps the list going
            let j = i;
            while (j < lines.length && !lines[j].trim()) j++;
            if (j < lines.length && (ordered ? isOrdered(lines[j]) : isBullet(lines[j])) && j - i <= 1) i = j; else break;
          } else if (/^\s{2,}\S/.test(l) && items.length) {
            items[items.length - 1] += ' ' + l.trim();
            i++;
          } else break;
        }
        blocks.push({ t: ordered ? 'ol' : 'ul', start: start, items: items.map(md.inline) });
        continue;
      }
      const para = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i], lines[i + 1])) { para.push(lines[i].trim()); i++; }
      const joined = para.join(' ');
      const lst = OA.inlineList ? OA.inlineList.split(joined) : null;
      if (lst) {
        if (lst.lead) blocks.push({ t: 'p', inl: md.inline(lst.lead) });
        blocks.push({ t: 'ol', start: 1, items: lst.items.map(md.inline) });
        if (lst.tail) blocks.push({ t: 'p', inl: md.inline(lst.tail) });
      } else blocks.push({ t: 'p', inl: md.inline(joined) });
    }
    return blocks;
  };

  // ---------- render to DOM (preview in the dashboard) ----------
  function inlineNodes(parts) {
    return parts.map(function (p) {
      if (p.k === 't') return document.createTextNode(p.s);
      const tag = p.k === 'c' ? 'code' : p.k === 'i' ? 'em' : 'strong';
      const el = document.createElement(tag);
      if (p.k === 'bi') { const e2 = document.createElement('em'); e2.textContent = p.s; el.appendChild(e2); } else el.textContent = p.s;
      return el;
    });
  }
  function el(tag, cls, kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    (kids || []).forEach(function (k) { if (k) e.appendChild(k); });
    return e;
  }
  md.render = function (text) {
    const root = el('div', 'prose');
    md.parse(text).forEach(function (b) {
      if (b.t === 'h') root.appendChild(el('h' + (b.l === 3 ? 4 : 3), null, inlineNodes(b.inl)));
      else if (b.t === 'p') root.appendChild(el('p', null, inlineNodes(b.inl)));
      else if (b.t === 'hr') root.appendChild(el('hr'));
      else if (b.t === 'img') {
        // Only https pictures (and blob: pictures, used for the preview before saving) are shown.
        if (!/^(https:\/\/|blob:)/i.test(b.src)) return;
        const img = document.createElement('img');
        img.src = b.src; img.alt = b.alt; img.loading = 'lazy'; img.decoding = 'async';
        const kids = [img];
        if (b.alt) kids.push(el('figcaption', null, [document.createTextNode(b.alt)]));
        root.appendChild(el('figure', 'fig', kids));
      }
      else if (b.t === 'q') root.appendChild(el('blockquote', 'callout', b.paras.map(function (p) { return el('p', null, inlineNodes(p)); })));
      else if (b.t === 'ul' || b.t === 'ol') {
        const list = el(b.t, null, b.items.map(function (it) { return el('li', null, inlineNodes(it)); }));
        if (b.t === 'ol' && b.start > 1) list.setAttribute('start', String(b.start));
        root.appendChild(list);
      } else if (b.t === 'tbl') {
        root.appendChild(el('div', 'tbl-wrap', [el('table', null, [
          el('thead', null, [el('tr', null, b.head.map(function (c) { return el('th', null, inlineNodes(c)); }))]),
          el('tbody', null, b.rows.map(function (r) { return el('tr', null, r.map(function (c) { return el('td', null, inlineNodes(c)); })); })),
        ])]));
      }
    });
    if (!root.firstChild) root.appendChild(el('p', 'muted', [document.createTextNode('Nothing to preview yet.')]));
    return root;
  };

  // ---------- pasted HTML (Word, Google Docs, web pages) to notes format ----------
  md.fromHtml = function (html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    ['script', 'style', 'meta', 'title', 'link', 'head', 'xml', 'o\\:p'].forEach(function (t) {
      Array.prototype.forEach.call(doc.querySelectorAll(t), function (n) { n.remove(); });
    });
    const out = [];
    function styleOf(n) { return (n.getAttribute && n.getAttribute('style') || '').toLowerCase(); }
    function isBold(n) {
      const t = n.nodeName.toLowerCase();
      const s = styleOf(n);
      if (/font-weight:\s*(normal|400)/.test(s)) return false;
      return t === 'strong' || t === 'b' || /font-weight:\s*(bold|[6-9]00)/.test(s);
    }
    function isItalic(n) {
      const t = n.nodeName.toLowerCase();
      return t === 'em' || t === 'i' || /font-style:\s*italic/.test(styleOf(n));
    }
    function inl(n) {
      if (n.nodeType === 3) return n.nodeValue.replace(/\s+/g, ' ').replace(/([*`|\\])/g, '\\$1');
      if (n.nodeType !== 1) return '';
      const t = n.nodeName.toLowerCase();
      if (t === 'br') return ' ';
      let s = Array.prototype.map.call(n.childNodes, inl).join('');
      if (!s.trim()) return s;
      const lead = s.match(/^\s*/)[0];
      const trail = s.match(/\s*$/)[0];
      const core = s.trim();
      const b = isBold(n);
      const i = isItalic(n);
      const mark = b && i ? '***' : b ? '**' : i ? '*' : '';
      return lead + mark + core + mark + trail;
    }
    function cleanInline(s) {
      return s.replace(/\*\*\s*\*\*/g, ' ').replace(/\s+/g, ' ').replace(/\*\*(\s+)\*\*/g, '$1').trim();
    }
    function table(n) {
      const rows = Array.prototype.map.call(n.querySelectorAll('tr'), function (tr) {
        return Array.prototype.map.call(tr.children, function (c) { return cleanInline(inl(c)).replace(/\|/g, '\\|').replace(/\*\*/g, ''); });
      }).filter(function (r) { return r.some(Boolean); });
      if (!rows.length) return;
      const w = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      rows.forEach(function (r) { while (r.length < w) r.push(''); });
      out.push('| ' + rows[0].join(' | ') + ' |\n| ' + rows[0].map(function () { return '---'; }).join(' | ') + ' |' + rows.slice(1).map(function (r) { return '\n| ' + r.join(' | ') + ' |'; }).join(''));
    }
    function list(n, ordered, depth) {
      let k = 0;
      const lines = [];
      Array.prototype.forEach.call(n.children, function (li) {
        if (li.nodeName.toLowerCase() !== 'li') return;
        k++;
        const own = Array.prototype.filter.call(li.childNodes, function (c) { return !/^(ul|ol)$/i.test(c.nodeName); }).map(inl).join('');
        const text = cleanInline(own);
        if (text) lines.push((ordered ? k + '. ' : '- ') + text);
        Array.prototype.forEach.call(li.children, function (c) {
          if (/^(ul|ol)$/i.test(c.nodeName)) lines.push.apply(lines, list(c, c.nodeName.toLowerCase() === 'ol', depth + 1));
        });
      });
      return lines;
    }
    function block(n) {
      if (n.nodeType === 3) { const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t) out.push(t.replace(/([*`|\\])/g, '\\$1')); return; }
      if (n.nodeType !== 1) return;
      const t = n.nodeName.toLowerCase();
      if (/^h[1-2]$/.test(t)) { const s = cleanInline(inl(n)).replace(/\*\*/g, ''); if (s) out.push('## ' + s); return; }
      if (/^h[3-6]$/.test(t)) { const s = cleanInline(inl(n)).replace(/\*\*/g, ''); if (s) out.push('### ' + s); return; }
      if (t === 'table') return table(n);
      if (t === 'ul' || t === 'ol') { const l = list(n, t === 'ol', 0); if (l.length) out.push(l.join('\n')); return; }
      if (t === 'blockquote') { const s = cleanInline(inl(n)); if (s) out.push('> ' + s); return; }
      if (t === 'hr') { out.push('---'); return; }
      if (t === 'p' || t === 'pre') { const s = cleanInline(inl(n)); if (s) out.push(s); return; }
      if (t === 'li') { const s = cleanInline(inl(n)); if (s) out.push('- ' + s); return; }
      // div, body, span, section, font, a ... : look inside; if it only holds inline content, it is one paragraph
      const hasBlock = Array.prototype.some.call(n.childNodes, function (c) { return c.nodeType === 1 && /^(p|div|h[1-6]|ul|ol|table|blockquote|pre|hr|li|section|article)$/i.test(c.nodeName); });
      if (!hasBlock) { const s = cleanInline(inl(n)); if (s) out.push(s); return; }
      Array.prototype.forEach.call(n.childNodes, block);
    }
    block(doc.body);
    return out.join('\n\n');
  };
})((window.OA = window.OA || {}));
