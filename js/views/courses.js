/* Courses, the topics inside each course, and the topic (notes) editor. */
(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  const LEVELS = [100, 200, 300, 400, 500, 600];
  const BASE_GROUPS = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Zoology', 'General Studies', 'Computing'];

  function normCode(s) {
    const m = String(s || '').trim().match(/^([A-Za-z]{2,6})\s*(\d{2,4}[A-Za-z]?)$/);
    return m ? m[1].toUpperCase() + ' ' + m[2].toUpperCase() : '';
  }
  function refreshCourseList() {
    OA.data.courses(true).then(function (l) { OA.courseList = l; }).catch(function () {});
  }
  const topicWord = function (n) { return ui.fmt.int(n) + (n === 1 ? ' topic' : ' topics'); };

  // =====================================================================
  // Course list
  // =====================================================================
  OA.views.courses = function (root) {
    let courses = [];
    let counts = {};
    let q = '';
    let level = 'all';
    const out = h('div');
    const count = h('span', { class: 'count', 'aria-live': 'polite' });
    const search = h('input', { type: 'search', placeholder: 'Search by code or title', 'aria-label': 'Search courses', oninput: ui.debounce(function (e) { q = e.target.value.trim().toLowerCase(); render(); }, 150) });
    const levelSel = h('select', { 'aria-label': 'Filter by level', onchange: function (e) { level = e.target.value; render(); } },
      [h('option', { value: 'all' }, 'All levels')].concat(LEVELS.map(function (l) { return h('option', { value: String(l) }, l + ' Level'); })));

    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Courses'), h('p', null, 'Add courses and the topics inside them. Students read the topics in the app, one page per topic.')),
        h('div', { class: 'page-actions' }, h('button', { type: 'button', class: 'btn primary', onclick: function () { courseModal(null, load); } }, ui.icon('plus'), 'Add course')),
      ),
    );
    root.appendChild(h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search), levelSel, count));
    root.appendChild(out);
    out.appendChild(ui.spinner());

    async function load() {
      try {
        const res = await Promise.all([api.listCourses(), api.topicCounts()]);
        courses = res[0];
        counts = {};
        res[1].forEach(function (t) {
          const c = counts[t.course_code] || (counts[t.course_code] = { n: 0, live: 0 });
          c.n++;
          if (t.published) c.live++;
        });
        OA.courseList = courses;
        render();
      } catch (e) {
        ui.clear(out);
        out.appendChild(ui.errorBox(e, function () { ui.clear(out); out.appendChild(ui.spinner()); load(); }));
      }
    }

    function render() {
      ui.clear(out);
      const list = courses.filter(function (c) {
        return (level === 'all' || String(c.level) === level) && (!q || c.code.toLowerCase().indexOf(q) !== -1 || c.title.toLowerCase().indexOf(q) !== -1 || c.grp.toLowerCase().indexOf(q) !== -1);
      });
      count.textContent = ui.fmt.int(list.length) + (list.length === 1 ? ' course' : ' courses');
      if (!list.length) {
        out.appendChild(h('div', { class: 'panel' }, ui.empty(courses.length ? 'No courses match' : 'No courses yet', courses.length ? 'Try a different search.' : 'Click Add course to create the first one.')));
        return;
      }
      LEVELS.forEach(function (lv) {
        const rows = list.filter(function (c) { return c.level === lv; });
        if (!rows.length) return;
        out.appendChild(
          h('section', { class: 'course-level' },
            h('h2', null, lv + ' Level', h('span', { class: 'muted' }, ' ' + rows.length)),
            h('div', { class: 'table-wrap' },
              h('table', null,
                h('thead', null, h('tr', null, h('th', null, 'Course'), h('th', null, 'Subject'), h('th', { class: 'r' }, 'Topics'), h('th', null, 'Status'), h('th', null, h('span', { class: 'sr' }, 'Open')))),
                h('tbody', null, rows.map(function (c) {
                  const k = counts[c.code] || { n: 0, live: 0 };
                  return h('tr', null,
                    h('td', null, h('a', { class: 'name', href: '#/courses/' + encodeURIComponent(c.code), style: { color: 'inherit', textDecoration: 'none' } }, c.code), h('span', { class: 'sub' }, c.title)),
                    h('td', null, c.grp),
                    h('td', { class: 'r num' }, k.n ? k.live + ' of ' + k.n + ' live' : '0'),
                    h('td', null, h('span', { class: 'badge ' + (c.published ? 'ok' : 'warn') }, c.published ? 'Published' : 'Hidden')),
                    h('td', null, h('div', { class: 'actions' }, h('a', { class: 'btn sm', href: '#/courses/' + encodeURIComponent(c.code) }, 'Open'))),
                  );
                })),
              ),
            ),
          ),
        );
      });
    }
    load();
  };

  // ---------- add / edit course ----------
  function courseModal(course, done) {
    const groups = BASE_GROUPS.slice();
    (OA.courseList || []).forEach(function (c) { if (groups.indexOf(c.grp) === -1) groups.push(c.grp); });
    const code = h('input', { type: 'text', id: 'c-code', placeholder: 'e.g. PHY 205', value: course ? course.code : '', disabled: !!course, autocomplete: 'off' });
    const title = h('input', { type: 'text', id: 'c-title', placeholder: 'e.g. Optics and Waves', value: course ? course.title : '', maxlength: 160 });
    const grp = h('input', { type: 'text', id: 'c-grp', list: 'c-groups', value: course ? course.grp : '', placeholder: 'Choose or type a subject', maxlength: 60 });
    const lvl = h('select', { id: 'c-level' }, LEVELS.map(function (l) { return h('option', { value: String(l), selected: course ? course.level === l : l === 100 }, l + ' Level'); }));
    const sem = h('select', { id: 'c-sem' },
      h('option', { value: '' }, 'Not set'), h('option', { value: '1', selected: !!course && course.semester === 1 }, 'First semester'), h('option', { value: '2', selected: !!course && course.semester === 2 }, 'Second semester'));
    const pub = h('input', { type: 'checkbox', id: 'c-pub', checked: course ? course.published : true });
    const err = h('div', { class: 'err', role: 'alert', style: { display: 'none' } });
    const body = h('div', { class: 'stack', style: { gap: '12px' } },
      err,
      h('div', { class: 'field' }, h('label', { for: 'c-code' }, 'Course code'), code, course ? h('span', { class: 'hint' }, 'The code cannot be changed after the course is created.') : null),
      h('div', { class: 'field' }, h('label', { for: 'c-title' }, 'Course title'), title),
      h('div', { class: 'field' }, h('label', { for: 'c-grp' }, 'Subject'), grp, h('datalist', { id: 'c-groups' }, groups.map(function (g) { return h('option', { value: g }); }))),
      h('div', { class: 'grid two', style: { gap: '12px' } }, h('div', { class: 'field' }, h('label', { for: 'c-level' }, 'Level'), lvl), h('div', { class: 'field' }, h('label', { for: 'c-sem' }, 'Semester'), sem)),
      h('label', { class: 'check', for: 'c-pub' }, pub, 'Show this course in the app'),
    );
    ui.modal(course ? 'Edit course' : 'Add course', body, [
      { label: 'Cancel' },
      {
        label: course ? 'Save changes' : 'Add course', primary: true,
        onclick: function (close) {
          err.style.display = 'none';
          const c = course ? course.code : normCode(code.value);
          const fail = function (m, el) { err.textContent = m; err.style.display = ''; if (el) el.focus(); return false; };
          if (!c) return fail('Enter a course code like PHY 205: letters, then numbers.', code);
          if (!title.value.trim()) return fail('Enter the course title.', title);
          if (!grp.value.trim()) return fail('Choose or type a subject.', grp);
          const row = { title: title.value.trim(), grp: grp.value.trim(), level: Number(lvl.value), semester: sem.value ? Number(sem.value) : null, published: pub.checked };
          const p = course ? api.updateCourse(course.code, row) : api.createCourse(Object.assign({ code: c, verified: true }, row));
          p.then(function () {
            ui.toast(course ? 'Course saved.' : 'Course added.');
            close();
            refreshCourseList();
            if (done) done(c);
          }).catch(function (e) { fail(/duplicate key/i.test(e.message) ? 'A course with that code already exists.' : e.message); });
          return false;
        },
      },
    ]);
    setTimeout(function () { (course ? title : code).focus(); }, 30);
  }

  // =====================================================================
  // One course: its topics
  // =====================================================================
  OA.views.courseDetail = function (root, ctx) {
    const code = ctx.param;
    const holder = h('div', null, ui.spinner());
    root.appendChild(holder);
    let course = null;
    let topics = [];
    let quizCount = 0;

    async function load() {
      try {
        const res = await Promise.all([api.listCourses(), api.listTopics(code), OA.data.quizzes(false).catch(function () { return []; })]);
        course = res[0].find(function (c) { return c.code === code; });
        topics = res[1];
        quizCount = res[2].filter(function (z) { return z.course_code === code; }).length;
        OA.courseList = res[0];
        render();
      } catch (e) {
        ui.clear(holder);
        holder.appendChild(ui.errorBox(e, function () { ui.clear(holder); holder.appendChild(ui.spinner()); load(); }));
      }
    }

    async function move(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= topics.length) return;
      const next = topics.slice();
      const t = next[i]; next[i] = next[j]; next[j] = t;
      try {
        await api.reorderTopics(code, next.map(function (x) { return x.id; }));
        await load();
      } catch (e) { ui.toast(e.message, 'bad'); }
    }

    function render() {
      ui.clear(holder);
      if (!course) {
        holder.appendChild(h('div', { class: 'panel' }, ui.empty('Course not found', 'It may have been deleted.'), h('p', { style: { textAlign: 'center' } }, h('a', { class: 'btn', href: '#/courses' }, 'Back to courses'))));
        return;
      }
      const live = topics.filter(function (t) { return t.published; }).length;
      holder.appendChild(h('a', { class: 'back-link', href: '#/courses' }, ui.icon('up', 16), 'All courses'));
      holder.appendChild(
        h('div', { class: 'page-head' },
          h('div', null,
            h('h1', null, course.code),
            h('p', null, course.title + ' · ' + course.grp + ' · ' + course.level + ' Level' + (course.semester ? ' · Semester ' + course.semester : '')),
          ),
          h('div', { class: 'page-actions' },
            h('span', { class: 'badge ' + (course.published ? 'ok' : 'warn') }, course.published ? 'Shown in app' : 'Hidden from app'),
            h('button', { type: 'button', class: 'btn', onclick: function () { courseModal(course, load); } }, ui.icon('edit'), 'Edit course'),
            h('button', { type: 'button', class: 'btn', id: 'make-quiz', onclick: function () { OA.openQuizMaker(course, topics, null); } }, ui.icon('quizzes'), 'Make quiz from notes'),
            h('a', { class: 'btn', href: '#/courses/' + encodeURIComponent(code) + '/import' }, ui.icon('upload'), 'Import from PDF'),
            h('a', { class: 'btn primary', href: '#/courses/' + encodeURIComponent(code) + '/topics/new' }, ui.icon('plus'), 'Add topic'),
          ),
        ),
      );
      holder.appendChild(
        h('section', { class: 'panel' },
          h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Topics'), h('p', null, topics.length ? live + ' of ' + topicWord(topics.length) + ' shown in the app. Students see them in this order.' : 'No topics yet.'))),
          topics.length
            ? h('ol', { class: 'topic-list' }, topics.map(function (t, i) {
              return h('li', { class: t.published ? '' : 'is-draft' },
                h('span', { class: 'tnum num' }, i + 1),
                h('a', { class: 'tname', href: '#/courses/' + encodeURIComponent(code) + '/topics/' + t.id }, t.title, h('span', { class: 'sub' }, t.body ? ui.fmt.int(t.body.length) + ' characters · updated ' + ui.fmt.ago(t.updated_at) : 'No notes yet')),
                h('span', { class: 'badge ' + (t.published ? 'ok' : 'warn') }, t.published ? 'Published' : 'Draft'),
                h('div', { class: 'actions' },
                  h('button', { type: 'button', class: 'btn sm icon ghost', title: 'Move up', 'aria-label': 'Move ' + t.title + ' up', disabled: i === 0, onclick: function () { move(i, -1); } }, ui.icon('up')),
                  h('button', { type: 'button', class: 'btn sm icon ghost', title: 'Move down', 'aria-label': 'Move ' + t.title + ' down', disabled: i === topics.length - 1, onclick: function () { move(i, 1); } }, ui.icon('down')),
                  h('button', { type: 'button', class: 'btn sm', onclick: async function () {
                    try { await api.updateTopic(t.id, { published: !t.published }); ui.toast(t.published ? 'Topic hidden.' : 'Topic published.'); load(); } catch (e) { ui.toast(e.message, 'bad'); }
                  } }, t.published ? 'Unpublish' : 'Publish'),
                  h('button', { type: 'button', class: 'btn sm', title: 'Make a quiz from this topic', onclick: function () { OA.openQuizMaker(course, topics, t.id); } }, 'Quiz'),
                  h('a', { class: 'btn sm', href: '#/courses/' + encodeURIComponent(code) + '/topics/' + t.id }, 'Edit'),
                  h('button', { type: 'button', class: 'btn sm icon ghost danger', title: 'Delete topic', 'aria-label': 'Delete ' + t.title, onclick: async function () {
                    if (!(await ui.confirm('Delete this topic?', '"' + t.title + '" and its notes will be removed from the app. This cannot be undone.', 'Delete topic', true))) return;
                    try { await api.deleteTopic(t.id); ui.toast('Topic deleted.'); load(); } catch (e) { ui.toast(e.message, 'bad'); }
                  } }, ui.icon('trash')),
                ),
              );
            }))
            : h('div', { class: 'empty' }, h('b', null, 'Add the first topic'), 'Each topic is one page in the app. You can paste the notes straight in.', h('p', { style: { marginTop: '12px' } }, h('a', { class: 'btn primary', href: '#/courses/' + encodeURIComponent(code) + '/topics/new' }, ui.icon('plus'), 'Add topic'))),
        ),
      );
      holder.appendChild(
        h('section', { class: 'panel', style: { marginTop: '16px' } },
          h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Remove this course'), h('p', null, 'Deleting a course also deletes its ' + topicWord(topics.length) + '. ' + (quizCount ? quizCount + (quizCount === 1 ? ' quiz uses' : ' quizzes use') + ' this course code and will stay, but will no longer be linked to a course.' : 'No quizzes use this course.'))),
            h('button', { type: 'button', class: 'btn danger', onclick: async function () {
              if (!(await ui.confirm('Delete ' + course.code + '?', 'This removes the course and all ' + topicWord(topics.length) + ' inside it from the app. This cannot be undone.', 'Delete course', true))) return;
              try { await api.deleteCourse(code); ui.toast('Course deleted.'); refreshCourseList(); location.hash = '#/courses'; } catch (e) { ui.toast(e.message, 'bad'); }
            } }, ui.icon('trash'), 'Delete course')),
        ),
      );
    }
    load();
  };

  // =====================================================================
  // Topic editor: write or paste notes, see the preview
  // =====================================================================
  OA.views.topicEditor = function (root, ctx) {
    const code = ctx.param.code;
    const topicId = ctx.param.id || null;
    const holder = h('div', null, ui.spinner());
    root.appendChild(holder);
    let dirty = false;
    let existing = [];

    function markDirty() { dirty = true; OA.dirty = true; }
    function back() { OA.dirty = false; location.hash = '#/courses/' + encodeURIComponent(code); }

    async function init() {
      try {
        const res = await Promise.all([api.listCourses(), api.listTopics(code)]);
        const course = res[0].find(function (c) { return c.code === code; });
        existing = res[1];
        if (!course) { ui.clear(holder); holder.appendChild(h('div', { class: 'panel' }, ui.empty('Course not found', ''), h('a', { class: 'btn', href: '#/courses' }, 'Back to courses'))); return; }
        let t = { title: '', body: '', published: true };
        if (topicId) {
          t = existing.find(function (x) { return x.id === topicId; });
          if (!t) { ui.clear(holder); holder.appendChild(h('div', { class: 'panel' }, ui.empty('Topic not found', 'It may have been deleted.'), h('a', { class: 'btn', href: '#/courses/' + encodeURIComponent(code) }, 'Back to ' + code))); return; }
        }
        build(course, t);
      } catch (e) {
        ui.clear(holder);
        holder.appendChild(ui.errorBox(e, function () { ui.clear(holder); holder.appendChild(ui.spinner()); init(); }));
      }
    }

    function build(course, t) {
      ui.clear(holder);
      const title = h('input', { type: 'text', id: 't-title', value: t.title, maxlength: 200, placeholder: 'e.g. Simple harmonic motion', oninput: function () { markDirty(); } });
      const body = h('textarea', { id: 't-body', rows: 22, spellcheck: 'true', placeholder: 'Type or paste the notes here.\n\nPasting from Word, Google Docs or a web page keeps headings, bold text, lists and tables.' });
      body.value = t.body || '';
      const pub = h('input', { type: 'checkbox', id: 't-pub', checked: t.published, onchange: function () { markDirty(); } });
      const preview = h('div', { class: 'preview', 'aria-live': 'off' });
      const msg = h('div', { class: 'err', role: 'alert', style: { display: 'none' } });
      const size = h('span', { class: 'hint' });

      const redraw = ui.debounce(function () {
        ui.clear(preview);
        preview.appendChild(OA.md.render(body.value));
        size.textContent = ui.fmt.int(body.value.length) + ' characters';
      }, 120);

      function edit(fn) {
        body.focus();
        const s = body.selectionStart, e = body.selectionEnd;
        const r = fn(body.value, s, e);
        body.value = r.text;
        body.setSelectionRange(r.s, r.e);
        markDirty();
        redraw();
      }
      function wrap(pre, post, sample) {
        return function () {
          edit(function (v, s, e) {
            const sel = v.slice(s, e) || sample;
            return { text: v.slice(0, s) + pre + sel + post + v.slice(e), s: s + pre.length, e: s + pre.length + sel.length };
          });
        };
      }
      function prefix(p, sample) {
        return function () {
          edit(function (v, s, e) {
            const ls = v.lastIndexOf('\n', s - 1) + 1;
            let le = v.indexOf('\n', e); if (le === -1) le = v.length;
            const block = v.slice(ls, le) || sample;
            const out = block.split('\n').map(function (l, i) { return (typeof p === 'function' ? p(i) : p) + l.replace(/^\s*(#{1,3}\s+|[-*]\s+|\d+[.)]\s+|>\s?)/, ''); }).join('\n');
            const plen = (typeof p === 'function' ? p(0) : p).length;
            return { text: v.slice(0, ls) + out + v.slice(le), s: ls + plen, e: ls + out.length };
          });
        };
      }
      const tbl = function () {
        edit(function (v, s) {
          const ins = (s > 0 && v[s - 1] !== '\n' ? '\n\n' : '') + '| Heading 1 | Heading 2 | Heading 3 |\n| --- | --- | --- |\n| Cell | Cell | Cell |\n| Cell | Cell | Cell |\n\n';
          return { text: v.slice(0, s) + ins + v.slice(s), s: s + ins.length, e: s + ins.length };
        });
      };
      const tb = function (label, titleText, fn, icon) { return h('button', { type: 'button', class: 'btn sm tool', title: titleText, 'aria-label': titleText, onclick: fn }, icon ? ui.icon(icon, 15) : label); };
      const toolbar = h('div', { class: 'toolbar-tools', role: 'toolbar', 'aria-label': 'Formatting' },
        tb('H', 'Heading', prefix('## ', 'Heading')), tb('h', 'Sub-heading', prefix('### ', 'Sub-heading')),
        h('button', { type: 'button', class: 'btn sm tool b', title: 'Bold', 'aria-label': 'Bold', onclick: wrap('**', '**', 'bold text') }, 'B'),
        h('button', { type: 'button', class: 'btn sm tool i', title: 'Italic', 'aria-label': 'Italic', onclick: wrap('*', '*', 'italic text') }, 'I'),
        tb('• List', 'Bulleted list', prefix('- ', 'List item')), tb('1. List', 'Numbered list', prefix(function (i) { return (i + 1) + '. '; }, 'List item')),
        tb('Note', 'Highlighted note', prefix('> ', 'Note text')), tb('', 'Insert a table', tbl, 'table'),
      );

      body.addEventListener('input', function () { markDirty(); redraw(); });
      body.addEventListener('paste', function (e) {
        const cd = e.clipboardData;
        if (!cd) return;
        const html = cd.getData('text/html');
        if (!html || !/<(table|h[1-6]|ul|ol|li|strong|b|em|i)[\s>]/i.test(html)) return; // plain text: let the browser paste it
        const text = OA.md.fromHtml(html);
        if (!text.trim()) return;
        e.preventDefault();
        edit(function (v, s, en) { return { text: v.slice(0, s) + text + v.slice(en), s: s + text.length, e: s + text.length }; });
        ui.toast('Pasted with headings, bold text and tables kept. Use Ctrl+Shift+V to paste plain text instead.');
      });

      async function save(publishNow) {
        msg.style.display = 'none';
        if (!title.value.trim()) { msg.textContent = 'Give the topic a title.'; msg.style.display = ''; title.focus(); return; }
        const btns = holder.querySelectorAll('[data-save]');
        Array.prototype.forEach.call(btns, function (b) { b.disabled = true; });
        const row = { title: title.value.trim(), body: body.value, published: pub.checked };
        try {
          if (topicId) await api.updateTopic(topicId, row);
          else await api.createTopic(Object.assign({ course_code: code, position: existing.reduce(function (m, x) { return Math.max(m, x.position); }, 0) + 1 }, row));
          OA.dirty = false;
          ui.toast(topicId ? 'Topic saved.' : 'Topic added.');
          location.hash = '#/courses/' + encodeURIComponent(code);
        } catch (e) {
          msg.textContent = e.message; msg.style.display = '';
          Array.prototype.forEach.call(btns, function (b) { b.disabled = false; });
        }
      }

      const guide = h('details', { class: 'guide' },
        h('summary', null, 'How to format the notes'),
        h('div', { class: 'guide-body' },
          h('p', null, 'Pasting from Word, Google Docs or a web page keeps the formatting. You can also type it:'),
          h('ul', null,
            h('li', null, h('code', null, '## Heading'), ' for a section, ', h('code', null, '### Sub-heading'), ' under it'),
            h('li', null, h('code', null, '**bold**'), ' and ', h('code', null, '*italic*')),
            h('li', null, h('code', null, '- item'), ' for bullets, ', h('code', null, '1. item'), ' for numbered steps'),
            h('li', null, h('code', null, '> text'), ' for a highlighted note'),
            h('li', null, 'Tables: ', h('code', null, '| A | B |'), ' then ', h('code', null, '| --- | --- |'), ' then one row per line (the table button adds a starter)'),
            h('li', null, 'A blank line starts a new paragraph'),
          ),
        ),
      );

      holder.appendChild(h('a', { class: 'back-link', href: '#/courses/' + encodeURIComponent(code), onclick: function (e) { /* hashchange guard asks about unsaved changes */ void e; } }, ui.icon('up', 16), course.code + ' · ' + course.title));
      holder.appendChild(
        h('div', { class: 'page-head' },
          h('div', null, h('h1', null, topicId ? 'Edit topic' : 'New topic'), h('p', null, 'Each topic is one page in the app.')),
          h('div', { class: 'page-actions' },
            h('label', { class: 'check', for: 't-pub' }, pub, 'Published'),
            h('button', { type: 'button', class: 'btn', onclick: async function () {
              if (dirty && !(await ui.confirm('Leave without saving?', 'Your changes to this topic will be lost.', 'Leave', true))) return;
              back();
            } }, 'Cancel'),
            h('button', { type: 'button', class: 'btn primary', 'data-save': '1', id: 'save-topic', onclick: function () { save(); } }, topicId ? 'Save changes' : 'Add topic'),
          ),
        ),
      );
      holder.appendChild(
        h('div', { class: 'topic-editor' },
          h('section', { class: 'panel' },
            msg,
            h('div', { class: 'field' }, h('label', { for: 't-title' }, 'Topic title'), title),
            h('div', { class: 'field', style: { marginTop: '14px' } }, h('label', { for: 't-body' }, 'Notes'), toolbar, body, h('div', { class: 'row-between' }, size, guide)),
          ),
          h('section', { class: 'panel preview-panel' }, h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Preview'), h('p', null, 'How it will look in the app'))), preview),
        ),
      );
      redraw();
      if (!topicId) title.focus();
    }
    init();
  };
})((window.OA = window.OA || {}));
