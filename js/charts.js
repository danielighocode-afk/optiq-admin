/* Hand-drawn SVG charts: thin marks, one axis, quiet grid, hover details, and a table view for every chart. */
(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const svg = ui.svg;
  const charts = (OA.charts = {});

  // ---------- shared tooltip ----------
  let tipEl = null;
  function tip() {
    if (!tipEl) {
      tipEl = h('div', { class: 'tip', role: 'presentation', style: { display: 'none' } });
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }
  function showTip(x, y, head, rows) {
    const t = tip();
    ui.clear(t);
    if (head) t.appendChild(h('div', { class: 't-head' }, head));
    rows.forEach(function (r) {
      t.appendChild(
        h('div', { class: 't-row' },
          r.color ? h('i', { class: 'key-line', style: { background: r.color } }) : null,
          h('b', null, r.value),
          h('span', null, r.name || ''),
        ),
      );
    });
    t.style.display = 'block';
    const w = t.offsetWidth;
    const hh = t.offsetHeight;
    let left = x + 14;
    let top = y - hh - 12;
    if (left + w > window.innerWidth - 8) left = x - w - 14;
    if (top < 8) top = y + 16;
    t.style.left = Math.max(8, left) + 'px';
    t.style.top = top + 'px';
  }
  function hideTip() {
    if (tipEl) tipEl.style.display = 'none';
  }

  // ---------- scales ----------
  // Four equal steps with whole-number tick values (counts are never fractions).
  function ticks(max) {
    const raw = Math.max(1, max) / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / pow;
    let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
    if (step < 1) step = 1;
    const out = [];
    for (let i = 0; i <= 4; i++) out.push(step * i);
    return { top: step * 4, list: out };
  }
  function tickLabel(v) {
    if (v >= 10000) return Math.round(v / 1000) + 'K';
    return String(Math.round(v * 10) / 10);
  }
  function xTickIdx(n, width) {
    const maxLabels = Math.max(2, Math.floor(width / 72));
    const stepN = Math.max(1, Math.ceil(n / maxLabels));
    const idx = [];
    for (let i = n - 1; i >= 0; i -= stepN) idx.unshift(i); // always label the latest day
    return idx;
  }

  // Run draw() whenever the element has a width, and again when it changes.
  // draw(width, first): `first` is true only for the first draw, so a resize never replays the animation.
  function responsive(el, draw) {
    let last = -1;
    let drawn = false;
    function run() {
      const w = Math.floor(el.clientWidth);
      if (w > 0 && w !== last) {
        last = w;
        draw(w, !drawn);
        drawn = true;
      }
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(run).observe(el);
    else window.addEventListener('resize', run);
    setTimeout(run, 0);
  }


  let uid = 0;
  function nextId(p) { return p + (++uid); }
  const reduced = function () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; };

  // Smooth curve through the points that never dips below or above the data (monotone cubic).
  function smooth(pts) {
    const n = pts.length;
    if (n === 0) return '';
    if (n === 1) return 'M' + pts[0][0] + ',' + pts[0][1];
    const dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0]); m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1)); }
    t.push(m[0]);
    for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
    t.push(m[n - 2]);
    for (let i = 0; i < n - 1; i++) {
      if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
      const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
    }
    let d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (let i = 0; i < n - 1; i++) {
      const h3 = dx[i] / 3;
      d += ' C' + (pts[i][0] + h3) + ',' + (pts[i][1] + t[i] * h3) + ' ' + (pts[i + 1][0] - h3) + ',' + (pts[i + 1][1] - t[i + 1] * h3) + ' ' + pts[i + 1][0] + ',' + pts[i + 1][1];
    }
    return d;
  }
  function grad(id, color, top, bottom, vertical) {
    return svg('linearGradient', { id: id, x1: 0, y1: 0, x2: vertical === false ? 1 : 0, y2: vertical === false ? 0 : 1 },
      svg('stop', { offset: '0%', style: 'stop-color:' + color + ';stop-opacity:' + top }),
      svg('stop', { offset: '100%', style: 'stop-color:' + color + ';stop-opacity:' + bottom }),
    );
  }
  function arcPath(cx, cy, r, a0, a1) {
    const p = function (a) { return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const s = p(a0), e = p(a1);
    return 'M' + s[0] + ',' + s[1] + ' A' + r + ',' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + e[0] + ',' + e[1];
  }
  const PALETTE = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];

  function legend(items) {
    return h('div', { class: 'legend' }, items.map(function (s) {
      return h('span', null, h('i', { class: 'key-line', style: { background: s.color } }), s.name);
    }));
  }

  // ---------- line chart (smooth, with a soft filled area and a draw-in) ----------
  // opts: { labels:[iso days], series:[{name,color,values}], height, ariaLabel }
  charts.line = function (opts) {
    const H = opts.height || 240;
    const wrap = h('div');
    const box = h('div', { class: 'chart' });
    if (opts.series.length > 1) wrap.appendChild(legend(opts.series));
    wrap.appendChild(box);
    const n = opts.labels.length;
    const allMax = Math.max.apply(null, [1].concat(opts.series.map(function (s) { return Math.max.apply(null, [0].concat(s.values)); })));

    responsive(box, function (W, first) {
      ui.clear(box);
      const m = { l: 36, r: 14, t: 12, b: 24 };
      const iw = W - m.l - m.r;
      const ih = H - m.t - m.b;
      const sc = ticks(allMax);
      const X = function (i) { return m.l + (n === 1 ? iw / 2 : (iw * i) / (n - 1)); };
      const Y = function (v) { return m.t + ih - (v / sc.top) * ih; };
      const root = svg('svg', { class: first ? '' : 'still', viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img', tabindex: 0, 'aria-label': opts.ariaLabel || 'Line chart' });
      const defs = svg('defs');
      root.appendChild(defs);

      sc.list.forEach(function (t) {
        root.appendChild(svg('line', { class: t === 0 ? 'axisline' : 'gridline', x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }));
        root.appendChild(svg('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, tickLabel(t)));
      });
      xTickIdx(n, iw).forEach(function (i) {
        root.appendChild(svg('text', { x: X(i), y: H - 6, 'text-anchor': i === n - 1 && n > 1 ? 'end' : i === 0 ? 'start' : 'middle' }, ui.fmt.day(opts.labels[i])));
      });

      opts.series.forEach(function (s, si) {
        const pts = s.values.map(function (v, i) { return [X(i), Y(v)]; });
        const d = smooth(pts);
        if (n > 1 && (opts.series.length === 1 || si === 0)) {
          const gid = nextId('ga');
          defs.appendChild(grad(gid, s.color, 0.28, 0.02));
          root.appendChild(svg('path', { class: 'area', d: d + ' L' + X(n - 1) + ',' + Y(0) + ' L' + X(0) + ',' + Y(0) + ' Z', fill: 'url(#' + gid + ')' }));
        }
        root.appendChild(svg('path', { class: 'ln draw', d: d, pathLength: 1, stroke: s.color, style: 'animation-delay:' + si * 120 + 'ms' }));
        const last = n - 1;
        root.appendChild(svg('circle', { class: 'dot pop', cx: X(last), cy: Y(s.values[last]), r: 5, fill: s.color, style: 'animation-delay:' + (700 + si * 120) + 'ms' }));
      });

      const cross = svg('line', { class: 'cross', y1: m.t, y2: m.t + ih, style: 'display:none' });
      root.appendChild(cross);
      const hoverDots = opts.series.map(function (s) {
        const c = svg('circle', { class: 'dot', r: 5, fill: s.color, style: 'display:none' });
        root.appendChild(c);
        return c;
      });
      const hit = svg('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' });
      root.appendChild(hit);

      function at(i, clientX, clientY) {
        i = Math.max(0, Math.min(n - 1, i));
        cross.setAttribute('x1', X(i));
        cross.setAttribute('x2', X(i));
        cross.style.display = '';
        hoverDots.forEach(function (c, k) {
          c.setAttribute('cx', X(i));
          c.setAttribute('cy', Y(opts.series[k].values[i]));
          c.style.display = '';
        });
        let px = clientX;
        let py = clientY;
        if (px === undefined) {
          const r = root.getBoundingClientRect();
          px = r.left + X(i);
          py = r.top + m.t + 20;
        }
        showTip(px, py, ui.fmt.dayLong(opts.labels[i]), opts.series.map(function (s) {
          return { color: s.color, value: ui.fmt.int(s.values[i]), name: s.name };
        }));
      }
      function off() {
        cross.style.display = 'none';
        hoverDots.forEach(function (c) { c.style.display = 'none'; });
        hideTip();
      }
      hit.addEventListener('pointermove', function (e) {
        const r = root.getBoundingClientRect();
        const rel = e.clientX - r.left - m.l;
        at(Math.round((rel / iw) * (n - 1)), e.clientX, e.clientY);
      });
      hit.addEventListener('pointerleave', off);
      let cur = n - 1;
      root.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') cur = Math.max(0, cur - 1);
        else if (e.key === 'ArrowRight') cur = Math.min(n - 1, cur + 1);
        else if (e.key === 'Escape') return off();
        else return;
        e.preventDefault();
        at(cur);
      });
      root.addEventListener('focus', function () { at(cur); });
      root.addEventListener('blur', off);
      box.appendChild(root);
    });
    return wrap;
  };

  // ---------- combo: columns for one measure, a smooth line for another ----------
  // opts: { labels, bars:{name,color,values}, line:{name,color,values}, height }
  charts.combo = function (opts) {
    const H = opts.height || 280;
    const wrap = h('div');
    wrap.appendChild(legend([opts.bars, opts.line]));
    const box = h('div', { class: 'chart' });
    wrap.appendChild(box);
    const n = opts.labels.length;
    const max = Math.max.apply(null, [1].concat(opts.bars.values, opts.line.values));
    responsive(box, function (W, first) {
      ui.clear(box);
      const m = { l: 36, r: 12, t: 12, b: 24 };
      const iw = W - m.l - m.r;
      const ih = H - m.t - m.b;
      const sc = ticks(max);
      const Y = function (v) { return m.t + ih - (v / sc.top) * ih; };
      const slot = iw / n;
      const bw = Math.max(3, Math.min(30, slot * 0.62));
      const cx = function (i) { return m.l + slot * i + slot / 2; };
      const root = svg('svg', { class: first ? '' : 'still', viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img', 'aria-label': opts.ariaLabel || 'Chart' });
      const defs = svg('defs');
      const gid = nextId('gb');
      defs.appendChild(grad(gid, opts.bars.color, 1, 0.55));
      root.appendChild(defs);
      sc.list.forEach(function (t) {
        root.appendChild(svg('line', { class: t === 0 ? 'axisline' : 'gridline', x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }));
        root.appendChild(svg('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, tickLabel(t)));
      });
      xTickIdx(n, iw).forEach(function (i) {
        root.appendChild(svg('text', { x: cx(i), y: H - 6, 'text-anchor': i === n - 1 && n > 1 ? 'end' : i === 0 ? 'start' : 'middle' }, ui.fmt.day(opts.labels[i])));
      });
      const bars = [];
      opts.bars.values.forEach(function (v, i) {
        const x = cx(i) - bw / 2;
        const y = Y(v);
        const hgt = Math.max(0, m.t + ih - y);
        const r = Math.min(bw / 2, 6, hgt);
        const d = hgt === 0 ? '' : 'M' + x + ',' + (y + hgt) + ' V' + (y + r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y + ' H' + (x + bw - r) + ' Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + ' V' + (y + hgt) + ' Z';
        const p = svg('path', { class: 'col grow', d: d, fill: 'url(#' + gid + ')', style: 'animation-delay:' + Math.min(i * 14, 600) + 'ms' });
        bars.push(p);
        if (d) root.appendChild(p); else bars[i] = null;
      });
      const pts = opts.line.values.map(function (v, i) { return [cx(i), Y(v)]; });
      root.appendChild(svg('path', { class: 'ln draw', d: smooth(pts), pathLength: 1, stroke: opts.line.color, style: 'animation-delay:350ms' }));
      if (n <= 45) pts.forEach(function (p, i) {
        root.appendChild(svg('circle', { class: 'dot pop', cx: p[0], cy: p[1], r: 3.5, fill: opts.line.color, style: 'animation-delay:' + (600 + Math.min(i * 14, 600)) + 'ms' }));
      });
      const hoverDot = svg('circle', { class: 'dot', r: 5.5, fill: opts.line.color, style: 'display:none' });
      root.appendChild(hoverDot);
      let on = -1;
      opts.labels.forEach(function (lab, i) {
        const hit = svg('rect', { x: m.l + slot * i, y: m.t, width: slot, height: ih, fill: 'transparent' });
        hit.addEventListener('pointermove', function (e) {
          if (on >= 0 && bars[on]) bars[on].classList.remove('on');
          on = i;
          if (bars[i]) bars[i].classList.add('on');
          hoverDot.setAttribute('cx', pts[i][0]);
          hoverDot.setAttribute('cy', pts[i][1]);
          hoverDot.style.display = '';
          showTip(e.clientX, e.clientY, ui.fmt.dayLong(lab), [
            { color: opts.bars.color, value: ui.fmt.int(opts.bars.values[i]), name: opts.bars.name },
            { color: opts.line.color, value: ui.fmt.int(opts.line.values[i]), name: opts.line.name },
          ]);
        });
        hit.addEventListener('pointerleave', function () {
          if (bars[i]) bars[i].classList.remove('on');
          hoverDot.style.display = 'none';
          hideTip();
        });
        root.appendChild(hit);
      });
      box.appendChild(root);
    });
    return wrap;
  };

  // ---------- column chart ----------
  // opts: { labels:[iso days], values:[n], color, name, height }
  charts.columns = function (opts) {
    const H = opts.height || 200;
    const box = h('div', { class: 'chart' });
    const n = opts.labels.length;
    const max = Math.max.apply(null, [1].concat(opts.values));
    responsive(box, function (W, first) {
      ui.clear(box);
      const m = { l: 36, r: 8, t: 10, b: 24 };
      const iw = W - m.l - m.r;
      const ih = H - m.t - m.b;
      const sc = ticks(max);
      const Y = function (v) { return m.t + ih - (v / sc.top) * ih; };
      const slot = iw / n;
      const bw = Math.max(2, Math.min(24, slot - 2));
      const root = svg('svg', { class: first ? '' : 'still', viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img', 'aria-label': opts.ariaLabel || 'Column chart' });
      const gid = nextId('gc');
      root.appendChild(svg('defs', null, grad(gid, opts.color, 1, 0.55)));
      sc.list.forEach(function (t) {
        root.appendChild(svg('line', { class: t === 0 ? 'axisline' : 'gridline', x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t) }));
        root.appendChild(svg('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, tickLabel(t)));
      });
      xTickIdx(n, iw).forEach(function (i) {
        root.appendChild(svg('text', { x: m.l + slot * i + slot / 2, y: H - 6, 'text-anchor': i === n - 1 && n > 1 ? 'end' : i === 0 ? 'start' : 'middle' }, ui.fmt.day(opts.labels[i])));
      });
      opts.values.forEach(function (v, i) {
        const x = m.l + slot * i + (slot - bw) / 2;
        const y = Y(v);
        const hgt = Math.max(0, m.t + ih - y);
        const r = Math.min(4, bw / 2, hgt);
        // 4px rounded data end, square at the baseline
        const d = hgt === 0 ? '' : 'M' + x + ',' + (y + hgt) + ' V' + (y + r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y + ' H' + (x + bw - r) + ' Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + ' V' + (y + hgt) + ' Z';
        if (d) root.appendChild(svg('path', { class: 'col grow', d: d, fill: 'url(#' + gid + ')', style: 'animation-delay:' + Math.min(i * 14, 600) + 'ms' }));
        const hit = svg('rect', { x: m.l + slot * i, y: m.t, width: slot, height: ih, fill: 'transparent', tabindex: -1 });
        hit.addEventListener('pointermove', function (e) {
          showTip(e.clientX, e.clientY, ui.fmt.dayLong(opts.labels[i]), [{ color: opts.color, value: ui.fmt.int(v), name: opts.name }]);
        });
        hit.addEventListener('pointerleave', hideTip);
        root.appendChild(hit);
      });
      box.appendChild(root);
    });
    return box;
  };

  // ---------- horizontal bars ----------
  // rows: [{label, value, note, tipHead}]; value printed at the bar tip
  charts.hbars = function (rows, opts) {
    opts = opts || {};
    const max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.value; })));
    return h('div', { class: 'chart', role: 'list' }, rows.map(function (r, ri) {
      const target = Math.max(0.5, (r.value / max) * 100) + '%';
      const bar = h('div', { class: 'hb-bar', style: { width: reduced() ? target : '0%', background: opts.color || '' } });
      if (!reduced()) requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.transitionDelay = (ri * 60) + 'ms'; bar.style.width = target; }); });
      const row = h('div', { class: 'hb', role: 'listitem', tabindex: 0 },
        h('div', { class: 'hb-name', title: r.label }, r.label),
        h('div', { class: 'hb-track' }, bar),
        h('div', { class: 'hb-val num' }, ui.fmt.int(r.value), r.note ? h('i', null, r.note) : null),
      );
      function show(e) {
        const b = row.getBoundingClientRect();
        showTip(e && e.clientX ? e.clientX : b.left + b.width / 2, e && e.clientY ? e.clientY : b.top, r.label, [{ value: ui.fmt.int(r.value), name: opts.unit || '' }].concat(r.note ? [{ value: r.note, name: '' }] : []));
      }
      row.addEventListener('pointermove', show);
      row.addEventListener('pointerleave', hideTip);
      row.addEventListener('focus', function () { show(); });
      row.addEventListener('blur', hideTip);
      return row;
    }));
  };

  // ---------- thin segmented bar (one whole, split into parts; figures live beside it) ----------
  charts.segbar = function (parts) {
    const colors = ['var(--s1)', 'var(--s2)'];
    const total = parts.reduce(function (a, p) { return a + p.n; }, 0);
    if (!total) return ui.empty('Nothing to show yet');
    const bar = h('div', { class: 'segbar', role: 'img', 'aria-label': parts.map(function (p) { return p.label + ' ' + p.n; }).join(', ') },
      parts.filter(function (p) { return p.n > 0; }).map(function (p, i) {
        const seg = h('span', { style: { width: (p.n / total) * 100 + '%', background: colors[i % 2] } });
        seg.addEventListener('pointermove', function (e) {
          showTip(e.clientX, e.clientY, p.label, [{ value: ui.fmt.int(p.n), name: Math.round((p.n / total) * 100) + '%' }]);
        });
        seg.addEventListener('pointerleave', hideTip);
        return seg;
      }));
    const key = h('div', { class: 'legend', style: { marginTop: '10px', marginBottom: 0 } }, parts.map(function (p, i) {
      return h('span', null, h('i', { class: 'key-box', style: { background: colors[i % 2] } }), p.label + ': ' + ui.fmt.int(p.n) + ' (' + Math.round((p.n / total) * 100) + '%)');
    }));
    return h('div', null, bar, key);
  };

  // ---------- donut: parts of one whole, with a sweep-in ----------
  // parts: [{label, n}]; opts: { center: text, sub: text }
  charts.donut = function (parts, opts) {
    opts = opts || {};
    const total = parts.reduce(function (a, p) { return a + p.n; }, 0);
    if (!total) return h('div', { class: 'chart-empty' }, 'Nothing to show yet');
    const R = 56, S = 24, C = 80;
    const root = svg('svg', { viewBox: '0 0 160 160', class: 'donut', role: 'img', 'aria-label': parts.map(function (p) { return p.label + ' ' + p.n; }).join(', ') });
    root.appendChild(svg('circle', { cx: C, cy: C, r: R, fill: 'none', 'stroke-width': S, class: 'donut-track' }));
    const g = svg('g', { transform: 'rotate(-90 ' + C + ' ' + C + ')' });
    let acc = 0;
    const gap = parts.filter(function (p) { return p.n > 0; }).length > 1 ? 1.2 : 0;
    parts.forEach(function (p, i) {
      if (p.n <= 0) return;
      const len = (p.n / total) * 100;
      const seg = svg('circle', { class: 'seg-arc sweep', cx: C, cy: C, r: R, fill: 'none', 'stroke-width': S, pathLength: 100,
        stroke: PALETTE[i % PALETTE.length], 'stroke-dasharray': Math.max(0.1, len - gap) + ' ' + (100 - Math.max(0.1, len - gap)), 'stroke-dashoffset': -acc,
        style: 'animation-delay:' + i * 110 + 'ms' });
      seg.addEventListener('pointermove', function (e) {
        showTip(e.clientX, e.clientY, p.label, [{ color: PALETTE[i % PALETTE.length], value: ui.fmt.int(p.n), name: Math.round((p.n / total) * 100) + '%' }]);
      });
      seg.addEventListener('pointerleave', hideTip);
      g.appendChild(seg);
      acc += len;
    });
    root.appendChild(g);
    const centre = h('div', { class: 'donut-mid' }, h('b', { class: 'num' }, ui.fmt.int(total)), h('span', null, opts.sub || 'in total'));
    const b = centre.firstChild;
    ui.countUp(b, total);
    const key = h('ul', { class: 'key-list' }, parts.map(function (p, i) {
      return h('li', null, h('i', { class: 'key-box', style: { background: PALETTE[i % PALETTE.length] } }), h('span', { class: 'kl-name' }, p.label), h('b', { class: 'num' }, ui.fmt.int(p.n)), h('em', null, Math.round((p.n / total) * 100) + '%'));
    }));
    return h('div', { class: 'donut-wrap' }, h('div', { class: 'donut-box' }, root, centre), key);
  };

  // ---------- rings: one ring per category, longest ring = biggest group ----------
  charts.rings = function (rows, opts) {
    opts = opts || {};
    const max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.n; })));
    const total = rows.reduce(function (a, r) { return a + r.n; }, 0);
    const C = 90, step = 14, r0 = 78, W = 9;
    const root = svg('svg', { viewBox: '0 0 180 180', class: 'rings', role: 'img', 'aria-label': rows.map(function (r) { return r.label + ' ' + r.n; }).join(', ') });
    const g = svg('g', { transform: 'rotate(-90 ' + C + ' ' + C + ')' });
    rows.forEach(function (r, i) {
      const rad = r0 - i * step;
      if (rad < 12) return;
      g.appendChild(svg('circle', { cx: C, cy: C, r: rad, fill: 'none', 'stroke-width': W, pathLength: 100, class: 'ring-track', 'stroke-dasharray': '75 100' }));
      const arc = svg('circle', { class: 'ring-arc sweep', cx: C, cy: C, r: rad, fill: 'none', 'stroke-width': W, pathLength: 100, 'stroke-linecap': 'round',
        stroke: PALETTE[i % PALETTE.length], 'stroke-dasharray': Math.max(0.5, (r.n / max) * 75) + ' 100', style: 'animation-delay:' + i * 120 + 'ms' });
      arc.addEventListener('pointermove', function (e) {
        showTip(e.clientX, e.clientY, r.label, [{ color: PALETTE[i % PALETTE.length], value: ui.fmt.int(r.n), name: total ? Math.round((r.n / total) * 100) + '% of students' : '' }]);
      });
      arc.addEventListener('pointerleave', hideTip);
      g.appendChild(arc);
    });
    root.appendChild(g);
    const key = h('ul', { class: 'key-list' }, rows.map(function (r, i) {
      return h('li', null, h('i', { class: 'key-box', style: { background: PALETTE[i % PALETTE.length] } }), h('span', { class: 'kl-name' }, r.label), h('b', { class: 'num' }, ui.fmt.int(r.n)), h('em', null, total ? Math.round((r.n / total) * 100) + '%' : '0%'));
    }));
    return h('div', { class: 'donut-wrap' }, h('div', { class: 'donut-box rings-box' }, root), key);
  };

  // ---------- gauge: one percentage on a ring ----------
  charts.gauge = function (pct, label) {
    const R = 60, C = 80;
    const p = Math.max(0, Math.min(100, pct));
    const id = nextId('gg');
    const root = svg('svg', { viewBox: '0 0 160 160', class: 'gauge', role: 'img', 'aria-label': label + ' ' + Math.round(p) + '%' },
      svg('defs', null, svg('linearGradient', { id: id, x1: 0, y1: 0, x2: 1, y2: 1 },
        svg('stop', { offset: '0%', style: 'stop-color:var(--turq)' }), svg('stop', { offset: '100%', style: 'stop-color:var(--royal)' }))),
      svg('circle', { cx: C, cy: C, r: R, fill: 'none', 'stroke-width': 15, class: 'donut-track' }),
      svg('g', { transform: 'rotate(-90 ' + C + ' ' + C + ')' },
        svg('circle', { class: 'sweep', cx: C, cy: C, r: R, fill: 'none', 'stroke-width': 15, pathLength: 100, 'stroke-linecap': 'round', stroke: 'url(#' + id + ')', 'stroke-dasharray': Math.max(0.01, p) + ' 100' })),
    );
    const num = h('b', { class: 'num' }, '0%');
    ui.countUp(num, Math.round(p), function (v) { return v + '%'; });
    return h('div', { class: 'donut-box gauge-box' }, root, h('div', { class: 'donut-mid' }, num, h('span', null, label)));
  };

  // ---------- chart card with a Table view ----------
  // opts: { title, sub, chart: Element, table: { head:[], rows:[[]] } }
  charts.card = function (opts) {
    const body = h('div');
    body.appendChild(opts.chart);
    let showTable = false;
    const btn = h('button', { type: 'button', class: 'btn tiny', 'aria-pressed': 'false', title: 'Switch between chart and table' }, ui.icon('table', 14), 'Table');
    btn.addEventListener('click', function () {
      showTable = !showTable;
      btn.setAttribute('aria-pressed', String(showTable));
      ui.clear(body);
      if (showTable) {
        body.appendChild(
          h('div', { class: 'mini-wrap' },
            h('table', { class: 'mini-table' },
              h('thead', null, h('tr', null, opts.table.head.map(function (t, i) { return h('th', { class: i ? 'r' : '' }, t); }))),
              h('tbody', null, opts.table.rows.map(function (r) {
                return h('tr', null, r.map(function (c, i) { return h('td', { class: i ? 'r num' : '' }, c); }));
              })),
            ),
          ),
        );
      } else {
        body.appendChild(opts.chart);
      }
    });
    return h('section', { class: 'panel lift' },
      h('div', { class: 'panel-head' }, h('div', null, h('h2', null, opts.title), opts.sub ? h('p', null, opts.sub) : null), opts.table ? btn : null),
      body,
    );
  };
})((window.OA = window.OA || {}));
