/* Small UI toolkit. Everything that shows student-supplied text goes through h() / textContent,
   never innerHTML, so a student cannot inject markup into the dashboard. */
(function (OA) {
  'use strict';
  const ui = (OA.ui = {});
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function apply(el, attrs) {
    if (!attrs) return;
    for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  function add(el, kids) {
    for (const c of kids) {
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) add(el, c);
      else if (c instanceof Node) el.appendChild(c);
      else el.appendChild(document.createTextNode(String(c)));
    }
  }
  ui.h = function (tag, attrs) {
    const el = document.createElement(tag);
    apply(el, attrs);
    add(el, Array.prototype.slice.call(arguments, 2));
    return el;
  };
  ui.svg = function (tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) for (const k of Object.keys(attrs)) if (attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, String(attrs[k]));
    add(el, Array.prototype.slice.call(arguments, 2));
    return el;
  };
  ui.clear = function (el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  };

  // ---------- icons (24px stroke icons) ----------
  const ICONS = {
    overview: 'M4 13h6V4H4v9zm0 7h6v-5H4v5zm10 0h6v-9h-6v9zm0-16v5h6V4h-6z',
    students: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
    courses: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M9 8h7M9 12h5',
    quizzes: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
    scores: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    admins: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
    out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    plus: 'M12 5v14M5 12h14',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
    up: 'M18 15l-6-6-6 6',
    down: 'M6 9l6 6 6-6',
    copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
    download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    upload: 'M12 15V3M7 8l5-5 5 5M4 21h16',
    x: 'M18 6L6 18M6 6l12 12',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    paste: 'M9 4h6v3H9zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12h6M9 16h4',
    table: 'M3 5h18v14H3zM3 10h18M9 5v14',
  };
  ui.icon = function (name, size) {
    const s = size || 18;
    return ui.svg('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }, ui.svg('path', { d: ICONS[name] || '' }));
  };

  // ---------- formatting ----------
  ui.fmt = {
    int: function (n) {
      return n === null || n === undefined || isNaN(n) ? '0' : Number(n).toLocaleString('en-US');
    },
    pct: function (n) {
      return n === null || n === undefined || isNaN(n) ? 'No scores yet' : Math.round(Number(n)) + '%';
    },
    date: function (iso) {
      if (!iso) return 'Never';
      const d = new Date(iso);
      return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    },
    day: function (iso) {
      // 'YYYY-MM-DD' (no timezone shifting)
      const p = String(iso).split('-');
      const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    },
    dayLong: function (iso) {
      const p = String(iso).split('-');
      const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
      return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    },
    ago: function (iso) {
      if (!iso) return 'Never';
      const ms = Date.now() - new Date(iso).getTime();
      if (isNaN(ms)) return '';
      const m = Math.floor(ms / 60000);
      if (m < 1) return 'Just now';
      if (m < 60) return m + ' min ago';
      const h = Math.floor(m / 60);
      if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
      const d = Math.floor(h / 24);
      if (d < 30) return d + (d === 1 ? ' day ago' : ' days ago');
      return ui.fmt.date(iso);
    },
  };
  ui.plural = function (n, one, many) {
    return ui.fmt.int(n) + ' ' + (n === 1 ? one : many || one + 's');
  };

  ui.debounce = function (fn, ms) {
    let t;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(null, args);
      }, ms);
    };
  };

  // ---------- toast ----------
  ui.toast = function (message, kind) {
    let box = document.querySelector('.toasts');
    if (!box) {
      box = ui.h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(box);
    }
    const t = ui.h('div', { class: 'toast' + (kind === 'bad' ? ' bad' : '') }, message);
    box.appendChild(t);
    setTimeout(function () {
      t.remove();
    }, kind === 'bad' ? 6000 : 3000);
  };

  // ---------- dialogs ----------
  function openLayer(content, opts) {
    const prev = document.activeElement;
    const scrim = ui.h('div', { class: 'scrim' + (opts && opts.center ? ' modal-wrap' : '') }, content);
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      scrim.remove();
      if (prev && prev.focus) prev.focus();
      if (opts && opts.onClose) opts.onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    scrim.addEventListener('mousedown', function (e) {
      if (e.target === scrim) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(scrim);
    const first = content.querySelector('[autofocus], input, textarea, select, button');
    if (first) first.focus();
    return close;
  }
  ui.modal = function (title, body, buttons, onClose) {
    let close;
    const row = ui.h('div', { class: 'row' });
    const box = ui.h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, ui.h('h2', null, title), body, row);
    buttons.forEach(function (b) {
      row.appendChild(
        ui.h('button', {
          type: 'button',
          class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''),
          onclick: function () {
            if (b.onclick) {
              const r = b.onclick(close);
              if (r === false) return;
            }
            close();
          },
        }, b.label),
      );
    });
    close = openLayer(box, { center: true, onClose: onClose });
    return close;
  };
  ui.confirm = function (title, text, confirmLabel, danger) {
    return new Promise(function (resolve) {
      let answered = false;
      const done = function (v) {
        if (!answered) {
          answered = true;
          resolve(v);
        }
      };
      ui.modal(
        title,
        ui.h('p', { class: 'muted' }, text),
        [
          { label: 'Cancel', onclick: function () { done(false); } },
          { label: confirmLabel || 'Confirm', primary: !danger, danger: !!danger, onclick: function () { done(true); } },
        ],
        function () { done(false); }, // Escape or clicking away counts as Cancel
      );
    });
  };
  ui.drawer = function (title, body) {
    let close;
    const box = ui.h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      ui.h('div', { class: 'panel-head' }, ui.h('h2', null, title), ui.h('button', { type: 'button', class: 'btn sm icon ghost', 'aria-label': 'Close', onclick: function () { close(); } }, ui.icon('x'))),
      body,
    );
    close = openLayer(box, {});
    return close;
  };

  // ---------- CSV ----------
  // Cells that start with = + - @ are prefixed so a spreadsheet never runs them as formulas.
  function cell(v) {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  ui.toCsv = function (rows) {
    return rows.map(function (r) { return r.map(cell).join(','); }).join('\r\n');
  };
  ui.download = function (filename, text) {
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = ui.h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  // Count a number up from 0 when it appears. Skips the motion when the person asked for less of it.
  ui.countUp = function (el, to, format) {
    format = format || ui.fmt.int;
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || !(to > 0)) { el.textContent = format(to); return; }
    el.textContent = format(0);
    const start = performance.now();
    const dur = Math.min(1200, 500 + Math.log10(to + 1) * 180);
    function tick(now) {
      const k = Math.min(1, (now - start) / dur);
      el.textContent = format(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1 && el.isConnected !== false) requestAnimationFrame(tick);
      else el.textContent = format(to);
    }
    requestAnimationFrame(tick);
  };

  ui.spinner = function () {
    return ui.h('div', { class: 'spin', role: 'status', 'aria-label': 'Loading' });
  };
  ui.empty = function (title, text) {
    return ui.h('div', { class: 'empty' }, ui.h('b', null, title), text || '');
  };
  ui.errorBox = function (err, retry) {
    return ui.h('div', { class: 'panel' },
      ui.h('div', { class: 'err' }, (err && err.message) || 'Something went wrong.'),
      retry ? ui.h('p', { style: { marginTop: '12px' } }, ui.h('button', { type: 'button', class: 'btn', onclick: retry }, 'Try again')) : null,
    );
  };
})((window.OA = window.OA || {}));
