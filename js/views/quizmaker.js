/* "Make quiz from notes": a settings window, then a draft quiz opens in the quiz editor to check and edit. */
(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const STORE = 'oa.quizmaker';
  const KINDS = [
    ['term', 'Which term is described?', 'Shows a description and asks for the term.'],
    ['define', 'What does this term mean?', 'Shows a term and asks for its meaning.'],
    ['blank', 'Fill in the blank', 'A sentence from the notes with a key term hidden.'],
    ['list', 'Lists', 'Which item belongs to a list, or which one does not.'],
    ['table', 'Tables', 'Questions about values in a comparison table.'],
  ];

  function saved() {
    try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; }
  }
  function remember(v) {
    try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* settings just are not remembered */ }
  }
  const clamp = function (v, lo, hi, d) {
    const n = parseInt(v, 10);
    return isNaN(n) ? d : Math.max(lo, Math.min(hi, n));
  };

  // topics: [{ id, title, body }]; preselect: topic id or null for all
  OA.openQuizMaker = function (course, topics, preselect) {
    const withNotes = topics.filter(function (t) { return t.body && t.body.trim().length > 40; });
    if (!withNotes.length) {
      ui.toast('Add some notes to a topic first. The quiz is made from the notes.', 'bad');
      return;
    }
    const s = saved();
    const picked = {};
    withNotes.forEach(function (t) { picked[t.id] = preselect ? t.id === preselect : true; });
    const kinds = {};
    KINDS.forEach(function (k) { kinds[k[0]] = !Array.isArray(s.kinds) || s.kinds.indexOf(k[0]) >= 0; });

    const count = h('input', { type: 'number', id: 'qm-count', min: 1, max: 50, value: clamp(s.count, 1, 50, 10), inputmode: 'numeric' });
    const opts = h('select', { id: 'qm-opts' }, [2, 3, 4, 5, 6].map(function (n) { return h('option', { value: n, selected: n === clamp(s.options, 2, 6, 4) }, n + (n === 4 ? ' (usual)' : '')); }));
    const title = h('input', { type: 'text', id: 'qm-title', maxlength: 120, value: preselect ? (withNotes.find(function (t) { return t.id === preselect; }) || {}).title + ' quiz' : course.code + ' practice quiz' });
    const msg = h('p', { class: 'hint', role: 'alert' });

    const topicBox = h('div', { class: 'qm-list', role: 'group', 'aria-label': 'Topics to use' }, withNotes.map(function (t) {
      return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: picked[t.id], onchange: function (e) { picked[t.id] = e.target.checked; } }), t.title);
    }));
    const kindBox = h('div', { class: 'qm-list', role: 'group', 'aria-label': 'Kinds of question' }, KINDS.map(function (k) {
      return h('label', { class: 'check qm-kind' }, h('input', { type: 'checkbox', checked: kinds[k[0]], onchange: function (e) { kinds[k[0]] = e.target.checked; } }), h('span', null, k[1], h('small', null, k[2])));
    }));

    const body = h('div', { class: 'stack' },
      h('p', { class: 'muted' }, 'The questions are made from the notes by simple rules, so they are a draft. You check and fix them before students see anything.'),
      h('div', { class: 'form-grid' },
        h('div', { class: 'field' }, h('label', { for: 'qm-count' }, 'How many questions'), count),
        h('div', { class: 'field' }, h('label', { for: 'qm-opts' }, 'Answers per question'), opts),
      ),
      h('div', { class: 'field' }, h('label', { for: 'qm-title' }, 'Quiz title'), title),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Use these topics'), topicBox),
      h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Kinds of question'), kindBox),
      msg,
    );

    ui.modal('Make a quiz from the notes', body, [
      { label: 'Cancel' },
      {
        label: 'Make questions',
        primary: true,
        onclick: function () {
          const n = clamp(count.value, 1, 50, 10);
          const o = clamp(opts.value, 2, 6, 4);
          const use = withNotes.filter(function (t) { return picked[t.id]; });
          const types = KINDS.map(function (k) { return k[0]; }).filter(function (k) { return kinds[k]; });
          if (!use.length) { msg.textContent = 'Tick at least one topic.'; return false; }
          if (!types.length) { msg.textContent = 'Tick at least one kind of question.'; return false; }
          remember({ count: n, options: o, kinds: types });
          const r = OA.quizgen.generate(use, { count: n, options: o, types: types });
          if (!r.questions.length) {
            msg.textContent = 'No questions could be made from these notes with these settings. Try more topics, other kinds, or fewer answers per question.' + (r.notes[0] ? ' ' + r.notes[0] : '');
            return false;
          }
          OA.pendingQuiz = {
            title: title.value.trim() || course.code + ' practice quiz',
            course_code: course.code,
            published: false,
            questions: r.questions,
            notice: 'Made automatically from your notes: ' + ui.plural(r.questions.length, 'question') + (r.questions.length < n ? ' (you asked for ' + n + ')' : '') + '. Read every question, check the right answer is marked, and fix or delete anything that is wrong. It stays a draft until you tick "Visible to students".' + (r.notes[0] ? ' ' + r.notes[0] : ''),
          };
          location.hash = '#/quizzes/new';
        },
      },
    ]);
  };
})((window.OA = window.OA || {}));
