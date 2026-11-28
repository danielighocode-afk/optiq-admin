(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  OA.views.overview = function (root) {
    let days = OA.state.days || 30;
    const content = h('div', { class: 'stack' }, ui.spinner());
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Date range' }, [7, 30, 90].map(function (d) {
      return h('button', { type: 'button', 'data-days': d, 'aria-pressed': String(d === days), onclick: function () { pick(d); } }, 'Last ' + d + ' days');
    }));
    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Overview'), h('p', null, 'How many students are using OPTIQ and what they are doing.')),
        h('div', { class: 'page-actions' }, seg),
      ),
    );
    root.appendChild(content);

    function pick(d) {
      days = d;
      OA.state.days = d;
      Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-days')) === d)); });
      load(false);
    }

    async function load(first) {
      if (!first) content.classList.add('refetching');
      try {
        const data = await api.overview(days);
        if (!root.isConnected) return;
        ui.clear(content);
        draw(data);
      } catch (e) {
        ui.clear(content);
        content.appendChild(ui.errorBox(e, function () { ui.clear(content); content.appendChild(ui.spinner()); load(true); }));
      } finally {
        content.classList.remove('refetching');
      }
    }

    function kpi(value, label) {
      const v = h('div', { class: 'v num' }, '');
      if (typeof value === 'number') ui.countUp(v, value);
      else v.textContent = value;
      return h('div', { class: 'kpi' }, v, h('div', { class: 'l' }, label));
    }

    function draw(d) {
      const period = 'last ' + d.days + ' days';
      content.appendChild(
        h('section', { class: 'panel hero' },
          h('div', { class: 'hero-main' },
            h('i', { class: 'blob b1', 'aria-hidden': 'true' }),
            h('i', { class: 'blob b2', 'aria-hidden': 'true' }),
            (function () { const f = h('div', { class: 'hero-figure num' }, ''); ui.countUp(f, d.total_users); return f; })(),
            h('div', { class: 'hero-label' }, d.total_users === 1 ? 'student signed up' : 'students signed up'),
            h('div', { class: 'hero-note' }, ui.fmt.int(d.new_users_7d) + ' joined in the last 7 days. ' + ui.fmt.int(d.finished_setup) + ' have picked their level and set.'),
          ),
          h('div', { class: 'kpis' },
            kpi(d.active_users_today, 'Students who took a quiz today'),
            kpi(d.active_users_7d, 'Students who took a quiz this week'),
            kpi(d.attempts_period, 'Quiz attempts, ' + period),
            d.avg_score_pct === null
              ? kpi('No scores yet', 'Average score, ' + period)
              : h('div', { class: 'kpi gauge-kpi' }, OA.charts.gauge(d.avg_score_pct, 'average score'), h('div', { class: 'l' }, 'Average score, ' + period)),
          ),
        ),
      );

      const dayLabels = d.activity_by_day.map(function (r) { return r.day; });
      const attempts = d.activity_by_day.map(function (r) { return r.attempts; });
      const students = d.activity_by_day.map(function (r) { return r.students; });
      const noActivity = attempts.every(function (v) { return v === 0; });
      content.appendChild(
        OA.charts.card({
          title: 'Quiz activity',
          sub: 'Attempts and active students per day, ' + period,
          chart: noActivity
            ? h('div', { class: 'chart-empty' }, 'No quiz attempts in this period yet. They will show up here as students finish quizzes.')
            : OA.charts.combo({
                labels: dayLabels,
                bars: { name: 'Quiz attempts', color: 'var(--s1)', values: attempts },
                line: { name: 'Active students', color: 'var(--s2)', values: students },
                ariaLabel: 'Quiz attempts as columns and active students as a line, per day. Use the Table button for the numbers.',
              }),
          table: { head: ['Day', 'Attempts', 'Active students'], rows: d.activity_by_day.map(function (r) { return [ui.fmt.dayLong(r.day), ui.fmt.int(r.attempts), ui.fmt.int(r.students)]; }).reverse() },
        }),
      );

      const topRows = d.top_quizzes.map(function (q) { return { label: q.title, value: q.attempts, note: q.avg_pct === null ? '' : Math.round(q.avg_pct) + '% avg' }; });
      content.appendChild(
        h('div', { class: 'grid two' },
          OA.charts.card({
            title: 'New students',
            sub: 'Sign-ups per day, ' + period,
            chart: OA.charts.line({ labels: d.signups_by_day.map(function (r) { return r.day; }), series: [{ name: 'New students', color: 'var(--turq)', values: d.signups_by_day.map(function (r) { return r.n; }) }], height: 220, ariaLabel: 'New student sign-ups per day' }),
            table: { head: ['Day', 'New students'], rows: d.signups_by_day.map(function (r) { return [ui.fmt.dayLong(r.day), ui.fmt.int(r.n)]; }).reverse() },
          }),
          OA.charts.card({
            title: 'Most attempted quizzes',
            sub: 'Attempts, ' + period,
            chart: topRows.length ? OA.charts.hbars(topRows, { unit: 'attempts' }) : h('div', { class: 'chart-empty' }, 'No quiz attempts in this period yet.'),
            table: { head: ['Quiz', 'Attempts', 'Students', 'Average score'], rows: d.top_quizzes.map(function (q) { return [q.title, ui.fmt.int(q.attempts), ui.fmt.int(q.students), q.avg_pct === null ? '' : Math.round(q.avg_pct) + '%']; }) },
          }),
        ),
      );

      content.appendChild(
        h('div', { class: 'grid two' },
          OA.charts.card({
            title: 'Students by level',
            sub: 'From the level each student chose',
            chart: OA.charts.rings(d.by_level),
            table: { head: ['Level', 'Students'], rows: d.by_level.map(function (r) { return [r.label, ui.fmt.int(r.n)]; }) },
          }),
          OA.charts.card({
            title: 'Students by set',
            sub: 'From the set each student chose',
            chart: OA.charts.donut(d.by_set, { sub: 'students' }),
            table: { head: ['Set', 'Students'], rows: d.by_set.map(function (r) { return [r.label, ui.fmt.int(r.n)]; }) },
          }),
        ),
      );

      const list = h('ul', { class: 'newest' }, d.newest_users.map(function (u) {
        return h('li', null,
          h('div', null, h('div', { class: 'name' }, u.name || u.email), h('div', { class: 'muted', style: { fontSize: '13px' } }, u.level ? u.level + ' level' : 'Level not picked yet')),
          h('div', { class: 'muted', style: { fontSize: '13px', whiteSpace: 'nowrap' } }, ui.fmt.ago(u.created_at)),
        );
      }));
      content.appendChild(
        h('div', { class: 'grid two' },
          OA.charts.card({
            title: 'How students sign in',
            sub: 'Across all students',
            chart: OA.charts.donut(d.by_provider, { sub: 'students' }),
            table: { head: ['Method', 'Students'], rows: d.by_provider.map(function (r) { return [r.label, ui.fmt.int(r.n)]; }) },
          }),
          h('section', { class: 'panel' },
            h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Newest students'), h('p', null, 'The six most recent sign-ups')), h('a', { class: 'btn tiny', href: '#/students' }, 'See all students')),
            d.newest_users.length ? list : ui.empty('No students yet', 'New sign-ups will appear here.'),
          ),
        ),
      );
    }

    load(true);
  };
})((window.OA = window.OA || {}));
