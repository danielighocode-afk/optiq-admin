/* Test-only stand-in for supabase-js. Not shipped to the user. */
(function () {
  const iso = (d) => d.toISOString();
  const today = new Date();
  const dayStr = (back) => { const d = new Date(today); d.setUTCDate(d.getUTCDate() - back); return d.toISOString().slice(0, 10); };

  const db = {
    admins: [
      { user_id: 'u-owner', email: 'danielighocode@gmail.com', role: 'owner', created_at: '2026-11-24T12:00:00Z' },
      { user_id: 'u-rep', email: 'rep@gmail.com', role: 'rep', created_at: '2026-11-25T08:00:00Z' },
    ],
    quizzes: [
      { id: 'mth101-algebra-basics', course_code: 'MTH 101', title: 'Sample: Algebra basics', published: true, created_at: '2026-11-20T10:00:00Z', updated_at: '2026-11-20T10:00:00Z',
        questions: [{ text: 'Simplify 2³ × 2²', options: ['10', '32', '64', '25'], answer: 1, explanation: 'Add the powers.' }, { text: 'Solve 3x + 5 = 20', options: ['3', '5', '7', '15'], answer: 1 }] },
      { id: 'chm101-atoms-basics', course_code: 'CHM 101', title: 'Sample: Atoms and pH', published: true, created_at: '2026-11-21T10:00:00Z', updated_at: '2026-11-21T10:00:00Z',
        questions: [{ text: 'pH of water', options: ['0', '7', '14'], answer: 1 }] },
      { id: 'bio101-draft', course_code: 'BIO 101', title: 'Draft: The cell', published: false, created_at: '2026-11-22T10:00:00Z', updated_at: '2026-11-22T10:00:00Z',
        questions: [{ text: 'Powerhouse?', options: ['Nucleus', 'Mitochondrion'], answer: 1 }] },
    ],
  };
  db.app_release = [{ id: 1, version: '1.0.0', min_version: '0.0.0', download_url: 'https://optiq-download.vercel.app', notes: 'Notes and courses.', updated_at: '2026-11-27T09:00:00Z' }];
  db.courses = [
    { code: 'MTH 101', title: 'Elementary Mathematics I', grp: 'Mathematics', level: 100, semester: null, verified: false, published: true, created_at: '2026-11-20T10:00:00Z' },
    { code: 'PHY 101', title: 'General Physics I', grp: 'Physics', level: 100, semester: null, verified: false, published: true, created_at: '2026-11-20T10:00:00Z' },
    { code: 'PHY 104', title: 'Physics 104', grp: 'Physics', level: 100, semester: null, verified: false, published: true, created_at: '2026-11-20T10:00:00Z' },
  ];
  db.topics = [
    { id: 't1', course_code: 'PHY 101', position: 1, title: 'What is Physics?', published: true, updated_at: '2026-11-25T10:00:00Z', body: '## 1.1 Quantities\n\nA **physical quantity** has a *unit*.\n\n| Quantity | Unit |\n| --- | --- |\n| Force | N |\n| Mass | kg |\n\n> **Quick Check:** convert 40 cm to m\n\n1. one\n2. two\n\n<img src=x onerror="window.__xss2=1">' },
    { id: 't2', course_code: 'PHY 101', position: 2, title: 'Motion', published: true, updated_at: '2026-11-25T10:00:00Z', body: '## 2.1 Speed\n\nSpeed = distance / time.' },
    { id: 't3', course_code: 'PHY 101', position: 3, title: 'Forces (draft)', published: false, updated_at: '2026-11-25T10:00:00Z', body: '' },
  ];
  const users = [];
  const names = ['Ada Obi', 'Tunde Bello', 'Ngozi Eze', 'Ibrahim Musa', 'Chioma Nwosu', 'Emeka Okafor', 'Fatima Sani', 'Grace Alabi', 'Henry Udo', 'Ife Adeyemi'];
  for (let i = 0; i < 45; i++) {
    users.push({
      id: 'u' + i, email: 'student' + i + '@gmail.com', full_name: i === 3 ? '<img src=x onerror="window.__xss=1">Evil' : names[i % names.length] + ' ' + i,
      phone: i % 3 ? '0801234' + (1000 + i) : null, level: i % 7 === 6 ? null : 100 + (i % 5) * 100, opt_set: i % 7 === 6 ? null : 1 + (i % 3),
      provider: i % 4 ? 'google' : 'email', created_at: iso(new Date(today - i * 86400000 * 0.7)), last_sign_in_at: iso(new Date(today - i * 3600000 * 5)),
      quizzes_taken: i % 4, attempts: (i % 4) * 2, avg_pct: i % 4 ? 40 + (i * 7) % 55 : null, last_activity: i % 4 ? iso(new Date(today - i * 3600000 * 9)) : null, is_admin: i === 0,
    });
  }
  users[0].email = 'danielighocode@gmail.com';
  function overview(days) {
    const act = [], sign = [];
    for (let i = days - 1; i >= 0; i--) {
      const a = Math.round(8 + 6 * Math.sin(i / 3) + (i % 5)); act.push({ day: dayStr(i), attempts: a, students: Math.max(1, Math.round(a / 2.3)) });
      sign.push({ day: dayStr(i), n: i % 6 === 0 ? 0 : (i * 3) % 9 });
    }
    return {
      days, total_users: 1284, new_users_7d: 61, new_users_period: 120, active_users_today: 87, active_users_7d: 412, attempts_total: 5210, attempts_period: act.reduce((s, r) => s + r.attempts, 0), avg_score_pct: 67.4,
      published_quizzes: 2, finished_setup: 1190, signups_by_day: sign, activity_by_day: act,
      by_level: [{ label: '100 level', n: 520 }, { label: '200 level', n: 310 }, { label: '300 level', n: 240 }, { label: '400 level', n: 98 }, { label: '500 level', n: 22 }, { label: 'Not set yet', n: 94 }],
      by_set: [{ label: 'OPT 1', n: 600 }, { label: 'OPT 2', n: 410 }, { label: 'OPT 3', n: 180 }, { label: 'Not set yet', n: 94 }],
      by_provider: [{ label: 'Google', n: 1010 }, { label: 'Email and password', n: 274 }],
      top_quizzes: [{ quiz_id: 'mth101-algebra-basics', title: 'Sample: Algebra basics', attempts: 340, students: 210, avg_pct: 71.2 }, { quiz_id: 'chm101-atoms-basics', title: 'Sample: Atoms and pH', attempts: 120, students: 90, avg_pct: 58.9 }],
      newest_users: users.slice(0, 6).map((u) => ({ id: u.id, name: u.full_name, email: u.email, level: u.level, created_at: u.created_at })),
    };
  }
  window.__mock = { db, users, calls: [], failNext: null, empty: false };

  function rpc(name, args) {
    window.__mock.calls.push(['rpc', name, args]);
    if (window.__mock.failNext === name) { window.__mock.failNext = null; return { error: { message: 'Could not find the function public.' + name + ' in the schema cache' } }; }
    switch (name) {
      case 'is_admin': return { data: true };
      case 'admin_overview': return { data: overview(args.days) };
      case 'admin_users': return { data: window.__mock.empty ? [] : users };
      case 'admin_quiz_stats': return { data: window.__mock.empty ? [] : [{ quiz_id: 'mth101-algebra-basics', students: 210, attempts: 340, avg_pct: 71.2, perfect: 30 }, { quiz_id: 'chm101-atoms-basics', students: 90, attempts: 120, avg_pct: 58.9, perfect: 4 }, { quiz_id: 'gone-quiz', students: 3, attempts: 3, avg_pct: 50, perfect: 0 }] };
      case 'admin_quiz_leaders': return { data: users.slice(1, 8).map((u, i) => ({ user_id: u.id, full_name: u.full_name, email: u.email, level: u.level, best: 10 - i, total: 10, attempts: i + 1, updated_at: u.created_at })) };
      case 'admin_add': {
        const known = users.find((u) => u.email === args.p_email.toLowerCase()) || (args.p_email === 'rep@gmail.com' ? { id: 'u-rep' } : null);
        if (!known) return { error: { message: 'No account with that email yet. Ask them to sign in to the OPTIQ app once, then try again.' } };
        const ex = db.admins.find((a) => a.user_id === known.id);
        if (ex) ex.role = args.p_role; else db.admins.push({ user_id: known.id, email: args.p_email.toLowerCase(), role: args.p_role, created_at: new Date().toISOString() });
        return { data: null };
      }
      case 'admin_reorder_topics':
        args.p_ids.forEach((id, i) => { const t = db.topics.find((x) => x.id === id); if (t) t.position = i + 1; });
        return { data: null };
      case 'admin_remove': db.admins = db.admins.filter((a) => a.user_id !== args.p_user); return { data: null };
    }
    return { error: { message: 'unknown rpc ' + name } };
  }

  function from(table) {
    const q = { table, op: 'select', filters: [], patch: null, order: null, range: null };
    const api = {
      select() { return api; }, insert(row) { q.op = 'insert'; q.patch = row; return api; }, update(p) { q.op = 'update'; q.patch = p; return api; }, delete() { q.op = 'delete'; return api; },
      eq(c, v) { q.filters.push([c, v]); return api; }, order(c, o) { q.order = [c, o && o.ascending === false]; return api; }, limit() { return api; }, range(a, b) { q.range = [a, b]; return api; },
      then(res, rej) { try { res(exec()); } catch (e) { rej && rej(e); } },
    };
    function exec() {
      window.__mock.calls.push(['from', table, q.op, q.patch]);
      let rows = db[table] || [];
      const match = (r) => q.filters.every(([c, v]) => r[c] === v);
      if (q.op === 'insert') {
        if (table === 'topics' && !q.patch.id) q.patch = Object.assign({ id: 'tn' + Math.random().toString(36).slice(2, 8) }, q.patch);
        if (table === 'topics' && !q.patch.id) q.patch.id = 'tn' + (window.__mock.seq = (window.__mock.seq || 0) + 1);
        const key = table === 'courses' ? 'code' : 'id';
        if (rows.find((r) => r[key] === q.patch[key])) return { error: { message: 'duplicate key value violates unique constraint' } };
        rows.push(Object.assign({ created_at: new Date().toISOString(), updated_at: new Date().toISOString() }, q.patch));
        return { data: null };
      }
      if (q.op === 'update') { rows.filter(match).forEach((r) => Object.assign(r, q.patch, { updated_at: new Date().toISOString() })); return { data: null }; }
      if (q.op === 'delete') { db[table] = rows.filter((r) => !match(r)); return { data: null }; }
      let out = rows.filter(match).slice();
      if (q.order) out.sort((a, b) => (a[q.order[0]] > b[q.order[0]] ? 1 : -1) * (q.order[1] ? -1 : 1));
      return { data: JSON.parse(JSON.stringify(out)) };
    }
    return api;
  }

  let listener = null;
  const session = { user: { id: 'u-owner', email: 'danielighocode@gmail.com' } };
  window.supabase = {
    createClient() {
      return {
        auth: {
          getSession: async () => ({ data: { session: window.__mock.signedOut ? null : session } }),
          onAuthStateChange(cb) { listener = cb; },
          signInWithPassword: async () => { window.__mock.signedOut = false; listener && listener('SIGNED_IN', session); return { data: {}, error: null }; },
          signInWithOAuth: async () => ({ data: {}, error: null }),
          resetPasswordForEmail: async () => ({ data: {}, error: null }),
          signOut: async () => { window.__mock.signedOut = true; listener && listener('SIGNED_OUT', null); return { error: null }; },
        },
        rpc: async (n, a) => rpc(n, a || {}),
        storage: { from: (bucket) => ({
          upload: async (path, blob, opts) => {
            if (window.__mock.failUpload) return { error: { message: 'Bucket not found' } };
            (window.__mock.uploads = window.__mock.uploads || []).push({ bucket, path, size: blob.size, type: opts && opts.contentType });
            return { data: { path }, error: null };
          },
          getPublicUrl: (path) => ({ data: { publicUrl: 'https://abc.supabase.co/storage/v1/object/public/' + bucket + '/' + path } }),
        }) },
        from: (t) => from(t),
      };
    },
  };
})();
