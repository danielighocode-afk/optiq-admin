(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  const MAX_OPTIONS = 6;

  function normCode(s) {
    const t = String(s || '').trim();
    const m = t.match(/^([A-Za-z]{2,5})\s*(\d{3}[A-Za-z]?)$/);
    return m ? m[1].toUpperCase() + ' ' + m[2].toUpperCase() : t.toUpperCase();
  }
  function slug(s) {
    const x = String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/g, '');
    return x.length >= 2 ? x : 'quiz';
  }
  const courseSource = function () { return OA.courseList && OA.courseList.length ? OA.courseList : (OA.COURSES || []); };
  const knownCodes = function () { return courseSource().map(function (c) { return c.code; }); };

  // =====================================================================
  // List
  // =====================================================================
  OA.views.quizzes = function (root) {
    let quizzes = [];
    let stats = {};
    let q = '';
    let status = 'all';
    const out = h('div');
    const count = h('span', { class: 'count', 'aria-live': 'polite' });
    const search = h('input', { type: 'search', placeholder: 'Search by title or course code', 'aria-label': 'Search quizzes', oninput: ui.debounce(function (e) { q = e.target.value.trim().toLowerCase(); render(); }, 150) });
    const statusSel = h('select', { 'aria-label': 'Filter by status', onchange: function (e) { status = e.target.value; render(); } },
      h('option', { value: 'all' }, 'All quizzes'), h('option', { value: 'live' }, 'Published'), h('option', { value: 'draft' }, 'Drafts'));

    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Quizzes'), h('p', null, 'Add, edit and publish the quizzes and tests students see in the app. Changes show up in the app the next time a student opens it.')),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn primary', href: '#/quizzes/new' }, ui.icon('plus'), 'New quiz')),
      ),
    );
    root.appendChild(h('div', { class: 'toolbar' }, h('div', { class: 'grow' }, search), statusSel, count));
    root.appendChild(out);
    out.appendChild(ui.spinner());

    async function load() {
      try {
        const res = await Promise.all([OA.data.quizzes(true), api.quizStats().catch(function () { return []; })]);
        quizzes = res[0];
        stats = {};
        res[1].forEach(function (s) { stats[s.quiz_id] = s; });
        render();
      } catch (e) {
        ui.clear(out);
        out.appendChild(ui.errorBox(e, function () { ui.clear(out); out.appendChild(ui.spinner()); load(); }));
      }
    }

    function render() {
      ui.clear(out);
      const list = quizzes.filter(function (z) {
        if (status === 'live' && !z.published) return false;
        if (status === 'draft' && z.published) return false;
        return !q || z.title.toLowerCase().includes(q) || z.course_code.toLowerCase().includes(q);
      });
      count.textContent = ui.plural(list.length, 'quiz', 'quizzes');
      if (!quizzes.length) {
        out.appendChild(h('div', { class: 'panel' }, ui.empty('No quizzes yet', 'Click New quiz to add the first one.')));
        return;
      }
      if (!list.length) {
        out.appendChild(h('div', { class: 'panel' }, ui.empty('No quiz matches', 'Try a different search or filter.')));
        return;
      }
      out.appendChild(
        h('div', { class: 'table-wrap' },
          h('table', null,
            h('thead', null, h('tr', null, h('th', null, 'Quiz'), h('th', null, 'Status'), h('th', { class: 'r' }, 'Questions'), h('th', { class: 'r' }, 'Students'), h('th', { class: 'r' }, 'Average score'), h('th', null, 'Updated'), h('th', null, h('span', { class: 'sr' }, 'Actions')))),
            h('tbody', null, list.map(function (z) {
              const s = stats[z.id];
              return h('tr', null,
                h('td', null, h('a', { class: 'name', href: '#/quizzes/edit/' + encodeURIComponent(z.id), style: { color: 'inherit', textDecoration: 'none' } }, z.title), h('span', { class: 'sub' }, z.course_code)),
                h('td', null, h('span', { class: 'badge ' + (z.published ? 'ok' : 'warn') }, z.published ? 'Published' : 'Draft')),
                h('td', { class: 'r num' }, z.questions.length),
                h('td', { class: 'r num' }, s ? ui.fmt.int(s.students) : '0'),
                h('td', { class: 'r num' }, s && s.avg_pct !== null ? Math.round(s.avg_pct) + '%' : '–'),
                h('td', null, ui.fmt.date(z.updated_at)),
                h('td', null,
                  h('div', { class: 'actions' },
                    h('a', { class: 'btn sm', href: '#/quizzes/edit/' + encodeURIComponent(z.id) }, ui.icon('edit', 15), 'Edit'),
                    h('button', { type: 'button', class: 'btn sm', onclick: function () { togglePublish(z); } }, z.published ? 'Unpublish' : 'Publish'),
                    h('button', { type: 'button', class: 'btn sm icon danger', 'aria-label': 'Delete ' + z.title, onclick: function () { remove(z); } }, ui.icon('trash', 15)),
                  ),
                ),
              );
            })),
          ),
        ),
      );
    }

    async function togglePublish(z) {
      const next = !z.published;
      try {
        await api.updateQuiz(z.id, { published: next });
        z.published = next;
        OA.data.reset();
        ui.toast(z.published ? 'Published. Students can see it now.' : 'Unpublished. Students no longer see it.');
        render();
      } catch (e) {
        ui.toast(e.message, 'bad');
      }
    }
    async function remove(z) {
      const taken = stats[z.id] ? stats[z.id].students : 0;
      const ok = await ui.confirm('Delete this quiz?', '"' + z.title + '" will be removed for everyone.' + (taken ? ' ' + ui.plural(taken, 'student has', 'students have') + ' taken it; their past scores stay on record.' : '') + ' This cannot be undone.', 'Delete quiz', true);
      if (!ok) return;
      try {
        await api.deleteQuiz(z.id);
        quizzes = quizzes.filter(function (x) { return x.id !== z.id; });
        OA.data.reset();
        ui.toast('Quiz deleted.');
        render();
      } catch (e) {
        ui.toast(e.message, 'bad');
      }
    }
    load();
  };

  // =====================================================================
  // Editor (new + edit)
  // =====================================================================
  OA.views.quizEditor = function (root, ctx) {
    const editingId = ctx.param || null;
    let draft = null;
    let existingIds = [];
    let takenBy = 0;
    let autoNotice = '';
    let dirty = false;
    const holder = h('div', null, ui.spinner());
    root.appendChild(holder);

    function markDirty() {
      dirty = true;
      OA.dirty = true;
    }
    function leave() {
      OA.dirty = false;
      location.hash = '#/quizzes';
    }

    async function init() {
      try {
        const quizzes = await OA.data.quizzes(true);
        existingIds = quizzes.map(function (z) { return z.id; });
        if (editingId) {
          const z = quizzes.find(function (x) { return x.id === editingId; });
          if (!z) {
            ui.clear(holder);
            holder.appendChild(h('div', { class: 'panel' }, ui.empty('Quiz not found', 'It may have been deleted.'), h('p', { style: { textAlign: 'center' } }, h('a', { class: 'btn', href: '#/quizzes' }, 'Back to quizzes'))));
            return;
          }
          draft = {
            id: z.id,
            title: z.title,
            course_code: z.course_code,
            published: z.published,
            questions: z.questions.map(function (qq) { return { text: qq.text, options: qq.options.slice(), answer: qq.answer, explanation: qq.explanation || '' }; }),
          };
          try {
            const st = await api.quizStats();
            const s = st.find(function (x) { return x.quiz_id === z.id; });
            takenBy = s ? s.students : 0;
          } catch (e) { /* stats are optional here */ }
        } else {
          if (OA.pendingQuiz) {
            const pq = OA.pendingQuiz;
            OA.pendingQuiz = null;
            draft = { id: null, title: pq.title, course_code: pq.course_code, published: !!pq.published, questions: pq.questions.map(function (qq) { return { text: qq.text, options: qq.options.slice(), answer: qq.answer, explanation: qq.explanation || '' }; }) };
            autoNotice = pq.notice || '';
            markDirty();
          } else {
            draft = { id: null, title: '', course_code: '', published: true, questions: [blankQuestion()] };
          }
        }
        build();
      } catch (e) {
        ui.clear(holder);
        holder.appendChild(ui.errorBox(e));
      }
    }

    function blankQuestion() {
      return { text: '', options: ['', '', '', ''], answer: -1, explanation: '' };
    }

    const qList = h('div', { class: 'stack' });
    const msg = h('div', { class: 'msg', role: 'alert' });

    function build() {
      ui.clear(holder);
      const codeList = h('datalist', { id: 'course-codes' }, courseSource().map(function (c) { return h('option', { value: c.code }, c.title); }));
      const codeHint = h('p', { class: 'hint' }, 'Pick a course code from the list, for example MTH 101.');
      const codeInput = h('input', { type: 'text', id: 'f-code', list: 'course-codes', value: draft.course_code, placeholder: 'MTH 101', autocomplete: 'off', oninput: function (e) { draft.course_code = e.target.value; markDirty(); checkCode(); } });
      function checkCode() {
        const c = normCode(draft.course_code);
        if (c && knownCodes().indexOf(c) === -1) codeHint.textContent = 'That code is not in the app’s course list yet, so students will only find this quiz under Quizzes, not under a course.';
        else {
          const course = courseSource().find(function (x) { return x.code === c; });
          codeHint.textContent = course ? course.title : 'Pick a course code from the list, for example MTH 101.';
        }
      }
      holder.appendChild(
        h('div', { class: 'page-head' },
          h('div', null, h('h1', null, editingId ? 'Edit quiz' : 'New quiz'), h('p', null, 'Mark the correct option on every question. Students see questions in the order shown here.')),
          h('div', { class: 'page-actions' }, h('button', { type: 'button', class: 'btn', onclick: cancel }, 'Back to quizzes')),
        ),
      );
      holder.appendChild(
        h('div', { class: 'editor' },
          autoNotice ? h('div', { class: 'note note-auto', role: 'status' }, autoNotice) : null,
          takenBy ? h('div', { class: 'note' }, ui.plural(takenBy, 'student has', 'students have') + ' already taken this quiz. Changing questions will not change their old scores.') : null,
          h('section', { class: 'panel' },
            h('div', { class: 'form-grid' },
              h('div', { class: 'field' }, h('label', { for: 'f-title' }, 'Title'), h('input', { type: 'text', id: 'f-title', value: draft.title, maxlength: 120, placeholder: 'Mid-semester test', oninput: function (e) { draft.title = e.target.value; markDirty(); } })),
              h('div', { class: 'field' }, h('label', { for: 'f-code' }, 'Course'), codeInput, codeHint, codeList),
            ),
            h('div', { class: 'field', style: { marginTop: '14px' } },
              h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft.published, onchange: function (e) { draft.published = e.target.checked; markDirty(); } }), 'Visible to students'),
              h('p', { class: 'hint' }, 'Turn this off to keep the quiz as a draft while you finish it.'),
            ),
          ),
          qList,
          h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
            h('button', { type: 'button', class: 'btn', onclick: function () { draft.questions.push(blankQuestion()); markDirty(); renderQs(); focusLast(); } }, ui.icon('plus'), 'Add question'),
            h('button', { type: 'button', class: 'btn', onclick: openPaste }, ui.icon('paste'), 'Paste questions'),
          ),
          h('div', { class: 'savebar' },
            msg,
            h('button', { type: 'button', class: 'btn', onclick: cancel }, 'Cancel'),
            h('button', { type: 'button', class: 'btn primary', id: 'save-btn', onclick: save }, editingId ? 'Save changes' : 'Create quiz'),
          ),
        ),
      );
      checkCode();
      renderQs();
    }

    function focusLast() {
      const cards = qList.querySelectorAll('.q-card textarea');
      const t = cards[cards.length - 1];
      if (t) { t.focus(); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }

    function renderQs() {
      ui.clear(qList);
      draft.questions.forEach(function (qq, i) { qList.appendChild(qCard(qq, i)); });
    }

    function qCard(qq, i) {
      const n = draft.questions.length;
      const optsBox = h('div', { class: 'opts', role: 'radiogroup', 'aria-label': 'Options for question ' + (i + 1) + '. Select the correct one.' });
      function drawOpts() {
        ui.clear(optsBox);
        qq.options.forEach(function (o, j) {
          optsBox.appendChild(
            h('div', { class: 'opt' },
              h('input', { type: 'radio', name: 'ans-' + i, checked: qq.answer === j, 'aria-label': 'Option ' + String.fromCharCode(65 + j) + ' is correct', title: 'Mark as the correct answer', onchange: function () { qq.answer = j; markDirty(); card.classList.remove('bad'); } }),
              h('input', { type: 'text', value: o, placeholder: 'Option ' + String.fromCharCode(65 + j), 'aria-label': 'Option ' + String.fromCharCode(65 + j), oninput: function (e) { qq.options[j] = e.target.value; markDirty(); } }),
              h('button', { type: 'button', class: 'btn sm icon ghost', 'aria-label': 'Remove option ' + String.fromCharCode(65 + j), disabled: qq.options.length <= 2, onclick: function () {
                qq.options.splice(j, 1);
                if (qq.answer === j) qq.answer = -1;
                else if (qq.answer > j) qq.answer -= 1;
                markDirty();
                drawOpts();
              } }, ui.icon('x', 15)),
            ),
          );
        });
        if (qq.options.length < MAX_OPTIONS) {
          optsBox.appendChild(h('div', null, h('button', { type: 'button', class: 'btn sm', onclick: function () { qq.options.push(''); markDirty(); drawOpts(); } }, ui.icon('plus', 15), 'Add option')));
        }
      }
      const card = h('div', { class: 'q-card', 'data-index': i },
        h('div', { class: 'q-top' },
          h('h3', null, 'Question ' + (i + 1)),
          h('div', { class: 'actions' },
            h('button', { type: 'button', class: 'btn sm icon ghost', 'aria-label': 'Move question ' + (i + 1) + ' up', disabled: i === 0, onclick: function () { swap(i, i - 1); } }, ui.icon('up', 16)),
            h('button', { type: 'button', class: 'btn sm icon ghost', 'aria-label': 'Move question ' + (i + 1) + ' down', disabled: i === n - 1, onclick: function () { swap(i, i + 1); } }, ui.icon('down', 16)),
            h('button', { type: 'button', class: 'btn sm icon ghost', 'aria-label': 'Duplicate question ' + (i + 1), onclick: function () { draft.questions.splice(i + 1, 0, { text: qq.text, options: qq.options.slice(), answer: qq.answer, explanation: qq.explanation }); markDirty(); renderQs(); } }, ui.icon('copy', 16)),
            h('button', { type: 'button', class: 'btn sm icon ghost danger', 'aria-label': 'Delete question ' + (i + 1), onclick: function () { draft.questions.splice(i, 1); if (!draft.questions.length) draft.questions.push(blankQuestion()); markDirty(); renderQs(); } }, ui.icon('trash', 16)),
          ),
        ),
        h('div', { class: 'field' }, h('label', null, 'Question'), h('textarea', { rows: 2, value: qq.text, placeholder: 'Type the question', oninput: function (e) { qq.text = e.target.value; markDirty(); } })),
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Options'), optsBox, h('p', { class: 'opts-hint' }, 'Select the circle beside the correct option.')),
        h('div', { class: 'field' }, h('label', null, 'Explanation (optional)'), h('input', { type: 'text', value: qq.explanation, placeholder: 'Shown to the student after they answer', oninput: function (e) { qq.explanation = e.target.value; markDirty(); } })),
      );
      drawOpts();
      return card;
    }

    function swap(a, b) {
      const t = draft.questions[a];
      draft.questions[a] = draft.questions[b];
      draft.questions[b] = t;
      markDirty();
      renderQs();
    }

    function openPaste() {
      const ta = h('textarea', { rows: 12, placeholder: '1. What is the powerhouse of the cell?\nA) Nucleus\nB) Mitochondrion *\nC) Ribosome\nD) Vacuole\nExplanation: It makes ATP.\n\n2. ...', 'aria-label': 'Paste questions here' });
      const info = h('p', { class: 'hint' }, 'Mark the correct option with * at the end, or add a line like "Answer: B".');
      ta.addEventListener('input', function () {
        const r = OA.parseQuestions(ta.value);
        info.textContent = ta.value.trim() ? 'Found ' + ui.plural(r.questions.length, 'question') + (r.warnings.length ? '. ' + r.warnings[0] : '.') : 'Mark the correct option with * at the end, or add a line like "Answer: B".';
      });
      ui.modal('Paste questions', h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Paste a typed list of questions. Number each question and start each option with A) B) C) D).'), ta, info), [
        { label: 'Cancel' },
        {
          label: 'Add to quiz',
          primary: true,
          onclick: function () {
            const r = OA.parseQuestions(ta.value);
            if (!r.questions.length) {
              info.textContent = r.warnings[0] || 'No questions found. Number each question and start each option with A) B) C) D).';
              return false;
            }
            // Replace the single empty starter question instead of leaving it behind.
            if (draft.questions.length === 1 && !draft.questions[0].text.trim() && draft.questions[0].options.every(function (o) { return !o.trim(); })) draft.questions = [];
            r.questions.forEach(function (x) { draft.questions.push({ text: x.text, options: x.options, answer: x.answer, explanation: x.explanation || '' }); });
            markDirty();
            renderQs();
            const missing = r.questions.filter(function (x) { return x.answer < 0; }).length;
            ui.toast('Added ' + ui.plural(r.questions.length, 'question') + (missing ? '. ' + ui.plural(missing, 'needs', 'need') + ' a correct answer marked.' : '.'));
          },
        },
      ]);
    }

    // Returns { error, cardIndex } or { row }.
    function validate() {
      const title = draft.title.trim();
      const code = normCode(draft.course_code);
      if (!title) return { error: 'Add a title.', field: 'f-title' };
      if (!code) return { error: 'Choose the course this quiz belongs to.', field: 'f-code' };
      if (!draft.questions.length) return { error: 'Add at least one question.' };
      const questions = [];
      for (let i = 0; i < draft.questions.length; i++) {
        const qq = draft.questions[i];
        const text = qq.text.trim();
        if (!text) return { error: 'Question ' + (i + 1) + ' has no text.', card: i };
        const opts = [];
        let answer = -1;
        qq.options.forEach(function (o, j) {
          const t = o.trim();
          if (!t) return;
          if (j === qq.answer) answer = opts.length;
          opts.push(t);
        });
        if (opts.length < 2) return { error: 'Question ' + (i + 1) + ' needs at least two options.', card: i };
        if (answer < 0) return { error: 'Question ' + (i + 1) + ': select the correct option.', card: i };
        const item = { text: text, options: opts, answer: answer };
        const ex = qq.explanation.trim();
        if (ex) item.explanation = ex;
        questions.push(item);
      }
      return { row: { title: title, course_code: code, questions: questions, published: draft.published } };
    }

    async function save() {
      msg.textContent = '';
      Array.prototype.forEach.call(qList.children, function (c) { c.classList.remove('bad'); });
      const v = validate();
      if (v.error) {
        msg.textContent = v.error;
        if (v.card !== undefined) {
          const c = qList.children[v.card];
          c.classList.add('bad');
          c.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } else if (v.field) {
          const f = document.getElementById(v.field);
          if (f) f.focus();
        }
        return;
      }
      const btn = document.getElementById('save-btn');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      try {
        if (editingId) {
          await api.updateQuiz(editingId, v.row);
        } else {
          let id = slug(v.row.course_code + ' ' + v.row.title);
          let k = 2;
          const base = id;
          while (existingIds.indexOf(id) !== -1) id = base + '-' + k++;
          await api.createQuiz(Object.assign({ id: id, created_by: ctx.me.id }, v.row));
        }
        OA.data.reset();
        OA.dirty = false;
        ui.toast(editingId ? 'Changes saved.' : 'Quiz created.');
        location.hash = '#/quizzes';
      } catch (e) {
        msg.textContent = e.message;
        btn.disabled = false;
        btn.textContent = editingId ? 'Save changes' : 'Create quiz';
      }
    }

    async function cancel() {
      if (dirty) {
        const ok = await ui.confirm('Leave without saving?', 'Your changes to this quiz will be lost.', 'Leave', true);
        if (!ok) return;
      }
      leave();
    }

    init();
  };
})((window.OA = window.OA || {}));
