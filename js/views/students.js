(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  const PAGE = 100;
  const METHOD = { google: 'Google', email: 'Email and password' };

  function nameOf(u) {
    return (u.full_name && u.full_name.trim()) || (u.email ? u.email.split('@')[0] : 'Student');
  }
  function lastSeen(u) {
    const a = u.last_activity ? new Date(u.last_activity).getTime() : 0;
    const b = u.last_sign_in_at ? new Date(u.last_sign_in_at).getTime() : 0;
    const t = Math.max(a, b);
    return t ? new Date(t).toISOString() : null;
  }
  function cmp(a, b, dir) {
    const an = a === null || a === undefined || a === '';
    const bn = b === null || b === undefined || b === '';
    if (an && bn) return 0;
    if (an) return 1; // blanks always last
    if (bn) return -1;
    const r = typeof a === 'string' ? a.localeCompare(b, undefined, { sensitivity: 'base' }) : a - b;
    return dir === 'asc' ? r : -r;
  }

  OA.views.students = function (root) {
    let users = [];
    let q = '';
    let level = 'all';
    let sort = { key: 'created_at', dir: 'desc' };
    let limit = PAGE;

    const search = h('input', { type: 'search', placeholder: 'Search by name, email or phone', 'aria-label': 'Search students', autocomplete: 'off', oninput: ui.debounce(function (e) { q = e.target.value.trim().toLowerCase(); limit = PAGE; render(); }, 150) });
    const levelSel = h('select', { 'aria-label': 'Filter by level', onchange: function (e) { level = e.target.value; limit = PAGE; render(); } },
      h('option', { value: 'all' }, 'All levels'),
      [100, 200, 300, 400, 500, 600].map(function (l) { return h('option', { value: String(l) }, l + ' level'); }),
      h('option', { value: 'none' }, 'Level not picked'),
    );
    const count = h('span', { class: 'count', 'aria-live': 'polite' });
    const out = h('div');
    const exportBtn = h('button', { type: 'button', class: 'btn', disabled: true, onclick: exportCsv }, ui.icon('download'), 'Export CSV');

    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Students'), h('p', null, 'Everyone who has signed up to the app, with their activity.')),
        h('div', { class: 'page-actions' }, exportBtn),
      ),
    );
    root.appendChild(h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search), levelSel, count));
    root.appendChild(out);
    out.appendChild(ui.spinner());

    async function load() {
      try {
        users = await api.users();
        OA.state.users = users;
        exportBtn.disabled = users.length === 0;
        render();
      } catch (e) {
        ui.clear(out);
        out.appendChild(ui.errorBox(e, function () { ui.clear(out); out.appendChild(ui.spinner()); load(); }));
      }
    }

    function filtered() {
      let list = users.filter(function (u) {
        if (level === 'none' && u.level) return false;
        if (level !== 'all' && level !== 'none' && String(u.level) !== level) return false;
        if (!q) return true;
        return [u.full_name, u.email, u.phone].some(function (v) { return v && String(v).toLowerCase().includes(q); });
      });
      const key = sort.key;
      list = list.slice().sort(function (a, b) {
        const va = key === 'name' ? nameOf(a) : key === 'last_seen' ? lastSeen(a) : a[key];
        const vb = key === 'name' ? nameOf(b) : key === 'last_seen' ? lastSeen(b) : b[key];
        return cmp(va, vb, sort.dir);
      });
      return list;
    }

    function th(label, key, right) {
      const active = sort.key === key;
      return h('th', { class: right ? 'r' : '', 'aria-sort': active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none' },
        h('button', { type: 'button', onclick: function () { sort = { key: key, dir: active && sort.dir === 'desc' ? 'asc' : 'desc' }; render(); } }, label, active ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : ''),
      );
    }

    function render() {
      ui.clear(out);
      const list = filtered();
      count.textContent = ui.plural(list.length, 'student') + (list.length !== users.length ? ' of ' + ui.fmt.int(users.length) : '');
      if (!users.length) {
        out.appendChild(h('div', { class: 'panel' }, ui.empty('No students yet', 'When someone signs up in the app, they will show up here.')));
        return;
      }
      if (!list.length) {
        out.appendChild(h('div', { class: 'panel' }, ui.empty('No one matches', 'Try a different name or clear the level filter.')));
        return;
      }
      const shown = list.slice(0, limit);
      out.appendChild(
        h('div', { class: 'table-wrap' },
          h('table', null,
            h('thead', null, h('tr', null, th('Student', 'name'), th('Level', 'level'), h('th', null, 'Set'), th('Joined', 'created_at'), th('Last seen', 'last_seen'), th('Quizzes taken', 'quizzes_taken', true), th('Average score', 'avg_pct', true))),
            h('tbody', null, shown.map(function (u) {
              const tr = h('tr', { class: 'click', tabindex: 0, 'aria-label': 'Open ' + nameOf(u) },
                h('td', null, h('span', { class: 'name' }, nameOf(u)), ' ', u.is_admin ? h('span', { class: 'badge' }, 'Admin') : null, h('span', { class: 'sub' }, u.email)),
                h('td', null, u.level ? u.level : '–'),
                h('td', null, u.opt_set ? 'OPT ' + u.opt_set : '–'),
                h('td', null, ui.fmt.date(u.created_at)),
                h('td', null, ui.fmt.ago(lastSeen(u))),
                h('td', { class: 'r num' }, ui.fmt.int(u.quizzes_taken)),
                h('td', { class: 'r num' }, u.avg_pct === null || u.avg_pct === undefined ? '–' : Math.round(u.avg_pct) + '%'),
              );
              tr.addEventListener('click', function () { openStudent(u); });
              tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') openStudent(u); });
              return tr;
            })),
          ),
        ),
      );
      if (list.length > shown.length) {
        out.appendChild(h('div', { class: 'more' }, h('button', { type: 'button', class: 'btn', onclick: function () { limit += PAGE; render(); } }, 'Show ' + Math.min(PAGE, list.length - shown.length) + ' more')));
      }
    }

    async function openStudent(u) {
      const body = h('div', { class: 'stack' }, ui.spinner());
      ui.drawer(nameOf(u), body);
      try {
        const results = await api.userResults(u.id);
        const quizzes = await OA.data.quizzes();
        const byId = {};
        quizzes.forEach(function (z) { byId[z.id] = z; });
        ui.clear(body);
        body.appendChild(
          h('dl', { class: 'dl' },
            h('dt', null, 'Email'), h('dd', null, u.email),
            h('dt', null, 'Phone'), h('dd', null, u.phone || 'Not given'),
            h('dt', null, 'Level and set'), h('dd', null, (u.level ? u.level + ' level' : 'Level not picked') + (u.opt_set ? ', OPT ' + u.opt_set : '')),
            h('dt', null, 'Signs in with'), h('dd', null, METHOD[u.provider] || u.provider),
            h('dt', null, 'Joined'), h('dd', null, ui.fmt.date(u.created_at)),
            h('dt', null, 'Last sign-in'), h('dd', null, ui.fmt.date(u.last_sign_in_at)),
            h('dt', null, 'Average score'), h('dd', null, u.avg_pct === null || u.avg_pct === undefined ? 'No scores yet' : Math.round(u.avg_pct) + '% (best attempts)'),
          ),
        );
        body.appendChild(h('h3', null, 'Quiz results'));
        if (!results.length) {
          body.appendChild(h('p', { class: 'muted' }, 'This student has not finished any quiz yet.'));
        } else {
          body.appendChild(
            h('div', { class: 'table-wrap' },
              h('table', { class: 'mini-table' },
                h('thead', null, h('tr', null, h('th', null, 'Quiz'), h('th', { class: 'r' }, 'Best'), h('th', { class: 'r' }, 'Last'), h('th', { class: 'r' }, 'Tries'))),
                h('tbody', null, results.map(function (r) {
                  const z = byId[r.quiz_id];
                  return h('tr', null,
                    h('td', null, z ? z.title : r.quiz_id, h('span', { class: 'sub' }, (z ? z.course_code + ', ' : '') + ui.fmt.date(r.updated_at))),
                    h('td', { class: 'r num' }, r.best + '/' + r.total),
                    h('td', { class: 'r num' }, r.last + '/' + r.total),
                    h('td', { class: 'r num' }, r.attempts),
                  );
                })),
              ),
            ),
          );
        }
      } catch (e) {
        ui.clear(body);
        body.appendChild(ui.errorBox(e));
      }
    }

    function exportCsv() {
      const rows = [['Name', 'Email', 'Phone', 'Level', 'Set', 'Joined', 'Last sign-in', 'Signs in with', 'Quizzes taken', 'Attempts', 'Average best score %']];
      filtered().forEach(function (u) {
        rows.push([nameOf(u), u.email, u.phone || '', u.level || '', u.opt_set || '', u.created_at, u.last_sign_in_at || '', METHOD[u.provider] || u.provider, u.quizzes_taken, u.attempts, u.avg_pct === null || u.avg_pct === undefined ? '' : u.avg_pct]);
      });
      ui.download('optiq-students-' + new Date().toISOString().slice(0, 10) + '.csv', ui.toCsv(rows));
    }

    load();
  };
})((window.OA = window.OA || {}));
