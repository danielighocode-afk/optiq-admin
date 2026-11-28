(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  OA.views.scores = function (root) {
    let rows = [];
    let openId = null;
    const out = h('div');
    const exportBtn = h('button', { type: 'button', class: 'btn', disabled: true, onclick: exportAll }, ui.icon('download'), 'Export all scores');

    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Scores'), h('p', null, 'How students are doing on each quiz. Scores use each student’s best attempt.')),
        h('div', { class: 'page-actions' }, exportBtn),
      ),
    );
    root.appendChild(out);
    out.appendChild(ui.spinner());

    async function load() {
      try {
        const res = await Promise.all([OA.data.quizzes(true), api.quizStats()]);
        const titles = {};
        res[0].forEach(function (z) { titles[z.id] = z; });
        const seen = {};
        rows = res[1].map(function (s) {
          seen[s.quiz_id] = true;
          const z = titles[s.quiz_id];
          return { id: s.quiz_id, title: z ? z.title : s.quiz_id + ' (removed)', code: z ? z.course_code : '', students: s.students, attempts: s.attempts, avg: s.avg_pct, perfect: s.perfect };
        });
        rows.sort(function (a, b) { return b.students - a.students; });
        exportBtn.disabled = rows.length === 0;
        render();
      } catch (e) {
        ui.clear(out);
        out.appendChild(ui.errorBox(e, function () { ui.clear(out); out.appendChild(ui.spinner()); load(); }));
      }
    }

    function render() {
      ui.clear(out);
      if (!rows.length) {
        out.appendChild(h('div', { class: 'panel' }, ui.empty('No scores yet', 'Scores appear here as soon as students finish a quiz in the app.')));
        return;
      }
      const best = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.students; })));
      void best;
      out.appendChild(
        h('div', { class: 'table-wrap' },
          h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Quiz'), h('th', { class: 'r' }, 'Students'), h('th', { class: 'r' }, 'Attempts'), h('th', { class: 'r' }, 'Average score'), h('th', { class: 'r' }, 'Perfect scores'), h('th', null, h('span', { class: 'sr' }, 'Top students')))),
            h('tbody', null, rows.map(function (r) {
              const open = openId === r.id;
              const tr = h('tr', { class: 'click', tabindex: 0, 'aria-expanded': String(open) },
                h('td', null, h('span', { class: 'name' }, r.title), h('span', { class: 'sub' }, r.code)),
                h('td', { class: 'r num' }, ui.fmt.int(r.students)),
                h('td', { class: 'r num' }, ui.fmt.int(r.attempts)),
                h('td', { class: 'r num' }, r.avg === null ? '–' : Math.round(r.avg) + '%'),
                h('td', { class: 'r num' }, ui.fmt.int(r.perfect)),
                h('td', { class: 'r' }, h('span', { class: 'btn tiny' }, open ? 'Hide top students' : 'Top students')),
              );
              const toggle = function () { openId = open ? null : r.id; render(); };
              tr.addEventListener('click', toggle);
              tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') toggle(); });
              const frag = [tr];
              if (open) {
                const cell = h('td', { colspan: 6 }, ui.spinner());
                frag.push(h('tr', null, cell));
                leaders(r.id, cell);
              }
              return frag;
            })),
          ),
        ),
      );
    }

    async function leaders(id, cell) {
      try {
        const list = await api.quizLeaders(id);
        ui.clear(cell);
        if (!list.length) {
          cell.appendChild(h('p', { class: 'muted' }, 'No scores for this quiz yet.'));
          return;
        }
        cell.appendChild(
          h('div', { class: 'mini-wrap' },
            h('table', { class: 'mini-table' },
              h('thead', null, h('tr', null, h('th', null, 'Rank'), h('th', null, 'Student'), h('th', null, 'Level'), h('th', { class: 'r' }, 'Best score'), h('th', { class: 'r' }, 'Tries'))),
              h('tbody', null, list.map(function (s, i) {
                return h('tr', null,
                  h('td', { class: 'num' }, i + 1),
                  h('td', null, s.full_name, h('span', { class: 'sub' }, s.email)),
                  h('td', null, s.level || '–'),
                  h('td', { class: 'r num' }, s.best + '/' + s.total + ' (' + Math.round((100 * s.best) / Math.max(1, s.total)) + '%)'),
                  h('td', { class: 'r num' }, s.attempts),
                );
              })),
            ),
          ),
        );
      } catch (e) {
        ui.clear(cell);
        cell.appendChild(h('div', { class: 'err' }, e.message));
      }
    }

    async function exportAll() {
      exportBtn.disabled = true;
      try {
        const res = await Promise.all([api.allResults(), api.users(), OA.data.quizzes()]);
        const users = {};
        res[1].forEach(function (u) { users[u.id] = u; });
        const quizzes = {};
        res[2].forEach(function (z) { quizzes[z.id] = z; });
        const lines = [['Student', 'Email', 'Level', 'Set', 'Course', 'Quiz', 'Best score', 'Out of', 'Best %', 'Last score', 'Attempts', 'Last taken']];
        res[0].forEach(function (r) {
          const u = users[r.user_id] || {};
          const z = quizzes[r.quiz_id] || {};
          lines.push([u.full_name || '', u.email || '', u.level || '', u.opt_set || '', z.course_code || '', z.title || r.quiz_id, r.best, r.total, Math.round((100 * r.best) / Math.max(1, r.total)), r.last, r.attempts, r.updated_at]);
        });
        ui.download('optiq-scores-' + new Date().toISOString().slice(0, 10) + '.csv', ui.toCsv(lines));
      } catch (e) {
        ui.toast(e.message, 'bad');
      } finally {
        exportBtn.disabled = false;
      }
    }
    load();
  };
})((window.OA = window.OA || {}));
