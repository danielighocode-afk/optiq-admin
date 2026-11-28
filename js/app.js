(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  const app = document.getElementById('app');

  OA.state = { days: 30, users: null };
  OA.dirty = false; // set by the quiz editor while there are unsaved changes

  // Small cache so pages that need the quiz list do not refetch it every time.
  let quizCache = null;
  let courseCache = null;
  OA.data = {
    courses: async function (force) {
      if (!courseCache || force) courseCache = await api.listCourses();
      return courseCache;
    },
    quizzes: async function (force) {
      if (!quizCache || force) quizCache = await api.listQuizzes();
      return quizCache;
    },
    reset: function () { quizCache = null; courseCache = null; OA.courseList = null; },
  };

  // ---------- theme ----------
  function savedTheme() {
    try { return localStorage.getItem('optiq-admin-theme'); } catch (e) { return null; }
  }
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  }
  function isDark() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t) return t === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function toggleTheme() {
    const next = isDark() ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem('optiq-admin-theme', next); } catch (e) { /* storage may be blocked */ }
    const b = document.getElementById('theme-btn');
    if (b) { ui.clear(b); b.appendChild(ui.icon(isDark() ? 'sun' : 'moon')); b.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode'); }
  }

  // ---------- full-page screens ----------
  function setScreen(node) {
    ui.clear(app);
    app.appendChild(node);
  }
  function logoTile() {
    return h('div', { class: 'logo-tile' }, h('img', { src: 'assets/logo-eye.png', alt: 'OPTIQ' }));
  }

  function screenLoading() {
    setScreen(h('div', { class: 'center' }, ui.spinner()));
  }

  function screenSetup(reason) {
    setScreen(
      h('div', { class: 'center' },
        h('div', { class: 'login' },
          logoTile(),
          h('h1', null, 'One step left'),
          h('p', { class: 'muted' }, reason || 'This dashboard needs to know which Supabase project to use.'),
          h('div', { class: 'note' },
            h('p', null, 'Open ', h('span', { class: 'code' }, 'js/config.js'), ' and fill in:'),
            h('p', { style: { marginTop: '8px' } }, h('b', null, 'SUPABASE_URL'), ' like ', h('span', { class: 'code' }, 'https://yourproject.supabase.co')),
            h('p', { style: { marginTop: '4px' } }, h('b', null, 'SUPABASE_ANON_KEY'), ': the anon or publishable key from Supabase, Project Settings, API.'),
            h('p', { style: { marginTop: '8px' } }, 'Save the file, upload it again, and reload this page.'),
          ),
        ),
      ),
    );
  }

  // Shown when we are signed in but the database refused or failed. Shows the real message so it can be fixed.
  function screenError(e) {
    setScreen(
      h('div', { class: 'center' },
        h('div', { class: 'login' },
          logoTile(),
          h('h1', null, 'Could not open the dashboard'),
          h('p', { class: 'muted' }, e.message),
          h('div', { class: 'note' },
            h('p', null, h('b', null, 'Technical detail: '), h('span', { class: 'code' }, e.raw || e.message)),
            h('p', { style: { marginTop: '8px' } }, 'Check that you ran the admin SQL file in the same Supabase project as js/config.js, and that the key in js/config.js is the anon or publishable key (never the secret or service_role key).'),
          ),
          h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px' } },
            h('button', { class: 'btn primary', onclick: function () { location.reload(); } }, 'Try again'),
            h('button', { class: 'btn', onclick: function () { api.signOut(); } }, 'Sign out'),
          ),
        ),
      ),
    );
  }

  function screenLogin(notice) {
    const err = h('div', { class: 'err', role: 'alert', style: { display: notice ? '' : 'none' } }, notice || '');
    const email = h('input', { type: 'email', id: 'l-email', autocomplete: 'username', required: true });
    const pass = h('input', { type: 'password', id: 'l-pass', autocomplete: 'current-password', required: true });
    function showErr(m) {
      err.textContent = m;
      err.style.display = m ? '' : 'none';
    }
    const form = h('form', { novalidate: true },
      err,
      h('div', { class: 'field' }, h('label', { for: 'l-email' }, 'Email'), email),
      h('div', { class: 'field' }, h('label', { for: 'l-pass' }, 'Password'), pass),
      h('button', { type: 'submit', class: 'btn primary', id: 'l-submit' }, 'Sign in'),
      h('button', { type: 'button', class: 'btn ghost sm', style: { justifySelf: 'start' }, onclick: async function () {
        showErr('');
        if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) return showErr('Type your email above first, then click this again.');
        try {
          await api.resetPassword(email.value.trim());
          ui.toast('If that account exists, a reset link is on its way.');
        } catch (e) { showErr(e.message); }
      } }, 'Forgot password?'),
    );
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      showErr('');
      if (!email.value.trim() || !pass.value) return showErr('Enter your email and password.');
      const btn = document.getElementById('l-submit');
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      try {
        await api.signInPassword(email.value.trim(), pass.value);
        // onAuth picks it up from here
      } catch (ex) {
        showErr(ex.message);
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    });
    setScreen(
      h('div', { class: 'center' },
        h('div', { class: 'login panel', style: { padding: '28px' } },
          logoTile(),
          h('div', null, h('h1', null, 'OPTIQ Admin'), h('p', { class: 'muted', style: { marginTop: '4px' } }, 'Sign in to manage students and quizzes.')),
          h('button', { type: 'button', class: 'btn', onclick: async function () {
            showErr('');
            try { await api.signInGoogle(); } catch (ex) { showErr(ex.message); }
          } }, 'Continue with Google'),
          h('div', { class: 'sep' }, 'or use email'),
          form,
        ),
      ),
    );
  }

  function screenDenied(session) {
    setScreen(
      h('div', { class: 'center' },
        h('div', { class: 'login panel', style: { padding: '28px' } },
          logoTile(),
          h('h1', null, 'This account is not an admin'),
          h('p', { class: 'muted' }, 'You are signed in as ', h('b', null, session.user.email), '. Ask the OPTIQ owner to add this email under Admins, then sign in again.'),
          h('button', { type: 'button', class: 'btn', onclick: function () { api.signOut(); } }, 'Sign out'),
        ),
      ),
    );
  }

  // ---------- signed-in shell ----------
  const NAV = [
    { key: 'overview', label: 'Overview', icon: 'overview' },
    { key: 'students', label: 'Students', icon: 'students' },
    { key: 'courses', label: 'Courses', icon: 'courses' },
    { key: 'quizzes', label: 'Quizzes', icon: 'quizzes' },
    { key: 'scores', label: 'Scores', icon: 'scores' },
    { key: 'updates', label: 'App updates', icon: 'download' },
    { key: 'admins', label: 'Admins', icon: 'admins' },
  ];
  let me = null;
  let mainEl = null;
  let navEl = null;
  let currentHash = '';
  let ignoreHash = false;

  function screenShell() {
    mainEl = h('main', { class: 'main', id: 'main', tabindex: -1 });
    navEl = h('nav', { class: 'nav', 'aria-label': 'Main' }, NAV.map(function (n) {
      return h('a', { href: '#/' + n.key, 'data-key': n.key }, ui.icon(n.icon), n.label);
    }));
    const themeBtn = h('button', { type: 'button', class: 'btn sm icon ghost', id: 'theme-btn', 'aria-label': isDark() ? 'Switch to light mode' : 'Switch to dark mode', onclick: toggleTheme }, ui.icon(isDark() ? 'sun' : 'moon'));
    const outBtn = h('button', { type: 'button', class: 'btn sm ghost', onclick: signOut }, ui.icon('out', 16), 'Sign out');
    setScreen(
      h('div', { class: 'shell' },
        h('a', { class: 'sr', href: '#main' }, 'Skip to content'),
        h('aside', { class: 'side' },
          h('div', { class: 'brand' }, h('div', { class: 'brand-tile' }, h('img', { src: 'assets/logo-eye.png', alt: 'OPTIQ' })), h('div', { class: 'brand-line' }, h('div', { class: 'brand-name' }, 'OPTIQ'), h('div', { class: 'brand-sub' }, 'Admin dashboard'))),
          navEl,
          h('div', { class: 'side-foot' },
            h('div', { class: 'who' }, h('b', null, me.email), h('span', null, me.role === 'owner' ? 'Owner' : 'Course rep')),
            h('div', { class: 'side-actions' }, themeBtn, outBtn),
          ),
        ),
        mainEl,
      ),
    );
  }

  async function signOut() {
    if (OA.dirty) {
      const ok = await ui.confirm('Sign out without saving?', 'You have unsaved changes to a quiz.', 'Sign out', true);
      if (!ok) return;
      OA.dirty = false;
    }
    OA.data.reset();
    OA.state.users = null;
    await api.signOut();
  }

  // ---------- router ----------
  function parse(hash) {
    const parts = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
    const first = parts[0] || 'overview';
    if (first === 'quizzes' && parts[1] === 'new') return { key: 'quizzes', view: 'quizEditor', param: null, title: 'New quiz' };
    if (first === 'quizzes' && parts[1] === 'edit' && parts[2]) return { key: 'quizzes', view: 'quizEditor', param: parts.slice(2).join('/'), title: 'Edit quiz' };
    if (first === 'courses' && parts[1] && parts[2] === 'import') return { key: 'courses', view: 'pdfImport', param: parts[1], title: 'Import from PDF' };
    if (first === 'courses' && parts[1] && parts[2] === 'topics' && parts[3]) return { key: 'courses', view: 'topicEditor', param: { code: parts[1], id: parts[3] === 'new' ? null : parts[3] }, title: parts[3] === 'new' ? 'New topic' : 'Edit topic' };
    if (first === 'courses' && parts[1]) return { key: 'courses', view: 'courseDetail', param: parts[1], title: parts[1] };
    const known = NAV.find(function (n) { return n.key === first; });
    if (!known) return { key: 'overview', view: 'overview', title: 'Overview' };
    return { key: first, view: first, title: known.label };
  }

  function renderRoute() {
    const r = parse(location.hash);
    currentHash = location.hash;
    Array.prototype.forEach.call(navEl.children, function (a) {
      if (a.getAttribute('data-key') === r.key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    document.title = r.title + ' · OPTIQ Admin';
    ui.clear(mainEl);
    mainEl.classList.remove('page-in');
    void mainEl.offsetWidth; // restart the entrance animation
    mainEl.classList.add('page-in');
    OA.dirty = false;
    try {
      OA.views[r.view](mainEl, { me: me, param: r.param });
    } catch (e) {
      mainEl.appendChild(ui.errorBox(e));
    }
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', async function () {
    if (!mainEl || !me) return;
    if (ignoreHash) { ignoreHash = false; return; }
    if (OA.dirty) {
      const ok = await ui.confirm('Leave without saving?', 'Your changes to this quiz will be lost.', 'Leave', true);
      if (!ok) {
        ignoreHash = true;
        location.hash = currentHash;
        return;
      }
    }
    renderRoute();
  });
  window.addEventListener('beforeunload', function (e) {
    if (OA.dirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ---------- boot ----------
  let activeUser = null;
  async function start(session) {
    if (!session) {
      activeUser = null;
      me = null;
      return screenLogin();
    }
    if (activeUser === session.user.id && me) return; // token refresh, nothing to redo
    screenLoading();
    try {
      const profile = await api.me(session);
      if (!profile) {
        activeUser = null;
        me = null;
        return screenDenied(session);
      }
      activeUser = session.user.id;
      me = profile;
      screenShell();
      OA.data.courses().then(function (l) { OA.courseList = l; }).catch(function () {});
      if (!location.hash) history.replaceState(null, '', '#/overview');
      renderRoute();
    } catch (e) {
      screenError(e);
    }
  }

  async function boot() {
    applyTheme(savedTheme());
    if (!api.configured()) return screenSetup();
    if (!window.supabase) return screenSetup('The Supabase library could not load. Check your internet connection and reload.');
    api.init();
    screenLoading();
    api.onAuth(function (event, session) {
      if (event === 'SIGNED_OUT') {
        activeUser = null;
        me = null;
        OA.data.reset();
        screenLogin();
      } else if (event === 'SIGNED_IN' && (!me || (session && session.user.id !== activeUser))) {
        start(session);
      }
    });
    try {
      start(await api.getSession());
    } catch (e) {
      screenLogin(e.message);
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})((window.OA = window.OA || {}));
