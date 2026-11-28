/* All talking to Supabase happens here. Every call goes through the signed-in admin's own
   session, and the database rules (not this page) decide what they may see or change. */
(function (OA) {
  'use strict';
  const api = (OA.api = {});
  let sb = null;

  api.configured = function () {
    const c = window.OPTIQ_CONFIG || {};
    return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(c.SUPABASE_URL || '').trim()) && String(c.SUPABASE_ANON_KEY || '').length > 30 && !/PASTE/i.test(c.SUPABASE_ANON_KEY);
  };
  api.init = function () {
    if (!api.configured() || !window.supabase) return false;
    const c = window.OPTIQ_CONFIG;
    sb = window.supabase.createClient(c.SUPABASE_URL.trim(), c.SUPABASE_ANON_KEY.trim(), {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    });
    return true;
  };

  function friendly(err) {
    const e = friendlier(err);
    e.raw = String((err && (err.message || err.code)) || err || '');
    return e;
  }
  function friendlier(err) {
    const msg = String((err && err.message) || err || 'Something went wrong.');
    const m = msg.toLowerCase();
    if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed')) return new Error('No connection to Supabase. Check your internet and try again.');
    if (m.includes('could not find the function') || m.includes('does not exist') || m.includes('schema cache')) return new Error('The admin database setup is missing. Run the admin SQL file in Supabase (SQL Editor), then reload this page.');
    if (m.includes('jwt') && m.includes('expired')) return new Error('Your session expired. Please sign in again.');
    if (m.includes('permission denied') || m.includes('not allowed') || (err && err.code === '42501')) return new Error('You do not have permission to do that.');
    if (m.includes('duplicate key')) return new Error('A quiz with that name already exists. Try a different title.');
    if (m.includes('invalid login credentials')) return new Error('Wrong email or password.');
    if (m.includes('rate limit') || m.includes('too many')) return new Error('Too many attempts. Please wait a few minutes and try again.');
    return new Error(msg);
  }
  async function run(promise) {
    let res;
    try {
      res = await promise;
    } catch (e) {
      throw friendly(e);
    }
    if (res && res.error) throw friendly(res.error);
    return res ? res.data : null;
  }

  // ---------- auth ----------
  api.getSession = async function () {
    const r = await sb.auth.getSession();
    return r.data ? r.data.session : null;
  };
  api.onAuth = function (cb) {
    sb.auth.onAuthStateChange(cb);
  };
  api.signInPassword = function (email, password) {
    return run(sb.auth.signInWithPassword({ email: email, password: password }));
  };
  api.signInGoogle = function () {
    return run(sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }));
  };
  api.resetPassword = function (email) {
    return run(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
  };
  api.signOut = function () {
    return sb.auth.signOut();
  };
  // Who am I, and am I an admin? Returns null when this account is not an admin.
  api.me = async function (session) {
    const ok = await run(sb.rpc('is_admin'));
    if (!ok) return null;
    const rows = await run(sb.from('admins').select('role').eq('user_id', session.user.id).limit(1));
    return { id: session.user.id, email: session.user.email, role: rows && rows[0] ? rows[0].role : 'rep' };
  };

  // ---------- dashboard numbers ----------
  api.overview = function (days) { return run(sb.rpc('admin_overview', { days: days })); };
  api.users = async function () { return (await run(sb.rpc('admin_users'))) || []; };
  api.quizStats = async function () { return (await run(sb.rpc('admin_quiz_stats'))) || []; };
  api.quizLeaders = async function (id) { return (await run(sb.rpc('admin_quiz_leaders', { p_quiz: id }))) || []; };
  api.userResults = async function (uid) {
    return (await run(sb.from('results').select('quiz_id,best,last,total,attempts,updated_at').eq('user_id', uid).order('updated_at', { ascending: false }))) || [];
  };
  // Every score row, fetched in pages of 1000.
  api.allResults = async function () {
    let from = 0;
    const out = [];
    for (;;) {
      const rows = await run(sb.from('results').select('user_id,quiz_id,best,last,total,attempts,updated_at').order('user_id').order('quiz_id').range(from, from + 999));
      out.push.apply(out, rows || []);
      if (!rows || rows.length < 1000) return out;
      from += 1000;
    }
  };

  // ---------- quizzes ----------
  api.listQuizzes = async function () {
    return (await run(sb.from('quizzes').select('id,course_code,title,questions,published,created_at,updated_at').order('updated_at', { ascending: false }))) || [];
  };
  api.createQuiz = function (row) { return run(sb.from('quizzes').insert(row)); };
  api.updateQuiz = function (id, patch) { return run(sb.from('quizzes').update(patch).eq('id', id)); };
  api.deleteQuiz = function (id) { return run(sb.from('quizzes').delete().eq('id', id)); };

  // ---------- courses and topics ----------
  api.listCourses = async function () {
    return (await run(sb.from('courses').select('code,title,grp,level,semester,verified,published,created_at').order('code'))) || [];
  };
  api.createCourse = function (row) { return run(sb.from('courses').insert(row)); };
  api.updateCourse = function (code, patch) { return run(sb.from('courses').update(patch).eq('code', code)); };
  api.deleteCourse = function (code) { return run(sb.from('courses').delete().eq('code', code)); };
  api.topicCounts = async function () { return (await run(sb.from('topics').select('course_code,published').limit(5000))) || []; };
  api.listTopics = async function (code) {
    return (await run(sb.from('topics').select('id,course_code,position,title,body,published,updated_at').eq('course_code', code).order('position', { ascending: true }))) || [];
  };
  api.createTopic = function (row) { return run(sb.from('topics').insert(row)); };
  // Pictures in notes live in the public "topic-images" bucket. Returns the public address of the uploaded file.
  api.uploadImage = async function (path, blob) {
    const bucket = sb.storage.from('topic-images');
    const up = await bucket.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (up.error) {
      const m = String(up.error.message || '').toLowerCase();
      if (m.includes('bucket not found')) throw new Error('The picture storage is not set up yet. Run sql/20261128100000_topic_images.sql in Supabase (SQL Editor), then try again.');
      throw friendly(up.error);
    }
    return bucket.getPublicUrl(path).data.publicUrl;
  };
  api.updateTopic = function (id, patch) { return run(sb.from('topics').update(patch).eq('id', id)); };
  api.deleteTopic = function (id) { return run(sb.from('topics').delete().eq('id', id)); };
  api.reorderTopics = function (code, ids) { return run(sb.rpc('admin_reorder_topics', { p_course: code, p_ids: ids })); };

  // ---------- app updates ----------
  api.release = async function () {
    const rows = await run(sb.from('app_release').select('version,min_version,download_url,notes,updated_at').eq('id', 1));
    return (rows && rows[0]) || null;
  };
  api.saveRelease = function (patch) { return run(sb.from('app_release').update(patch).eq('id', 1)); };

  // ---------- admins ----------
  api.admins = async function () { return (await run(sb.from('admins').select('user_id,email,role,created_at').order('created_at'))) || []; };
  api.addAdmin = function (email, role) { return run(sb.rpc('admin_add', { p_email: email, p_role: role })); };
  api.removeAdmin = function (uid) { return run(sb.rpc('admin_remove', { p_user: uid })); };
})((window.OA = window.OA || {}));
