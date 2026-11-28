(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  const VERSION = /^[0-9]+(\.[0-9]+){0,3}$/;

  OA.views.updates = function (root, ctx) {
    const isOwner = ctx.me.role === 'owner';
    const out = h('div', { class: 'stack' });
    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'App updates'), h('p', null, 'Tell students when a new version of the app is ready. The app checks this each time it opens.')),
      ),
    );
    root.appendChild(out);
    out.appendChild(ui.spinner());

    async function load() {
      try {
        const r = await api.release();
        ui.clear(out);
        if (!r) {
          out.appendChild(ui.errorBox(new Error('The update settings are missing. Run sql/20261127100000_app_release.sql in Supabase, then reload.'), load));
          return;
        }
        out.appendChild(form(r));
        out.appendChild(steps());
      } catch (e) {
        ui.clear(out);
        out.appendChild(ui.errorBox(e, load));
      }
    }

    function field(id, label, control, hint) {
      return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('div', { class: 'hint' }, hint) : null);
    }

    function form(r) {
      const version = h('input', { id: 'rel-version', type: 'text', value: r.version, inputmode: 'decimal', autocomplete: 'off', placeholder: '1.0.1', disabled: !isOwner });
      const min = h('input', { id: 'rel-min', type: 'text', value: r.min_version === '0.0.0' ? '' : r.min_version, inputmode: 'decimal', autocomplete: 'off', placeholder: 'Leave empty if the update is optional', disabled: !isOwner });
      const url = h('input', { id: 'rel-url', type: 'url', value: r.download_url, autocomplete: 'off', placeholder: 'https://your-download-site.vercel.app', disabled: !isOwner });
      const notes = h('textarea', { id: 'rel-notes', rows: 4, maxlength: 2000, placeholder: 'What is new in this version, one short line each.', disabled: !isOwner });
      notes.value = r.notes;
      const err = h('div', { class: 'err', style: { display: 'none' } });
      const save = h('button', { type: 'submit', class: 'btn primary' }, 'Save');

      const f = h('form', { class: 'panel', novalidate: true },
        h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Newest version'), h('p', null, 'Students on an older version see an update message with a button to your download page.'))),
        h('div', { style: { display: 'grid', gap: '14px', maxWidth: '560px' } },
          field('rel-version', 'Newest version', version, 'The same number as "version" in your project\'s package.json, for example 1.0.1.'),
          field('rel-url', 'Download page', url, 'Where students get the APK. Must start with https://'),
          field('rel-notes', 'What is new', notes),
          field('rel-min', 'Oldest version still allowed', min, 'Optional. Students below this version cannot continue until they update. Use it only when an old version would break.'),
          err,
          isOwner ? h('div', null, save) : h('p', { class: 'hint' }, 'Only the owner can change this. You are signed in as a course rep.'),
        ),
      );
      f.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!isOwner) return;
        const v = version.value.trim();
        const m = min.value.trim() || '0.0.0';
        const u = url.value.trim();
        let msg = '';
        if (!VERSION.test(v)) msg = 'Newest version must be numbers separated by dots, like 1.0.1.';
        else if (!VERSION.test(m)) msg = 'Oldest allowed version must be numbers separated by dots, like 1.0.0, or empty.';
        else if (u && !/^https:\/\//i.test(u)) msg = 'The download page must start with https://';
        else if (!u) msg = 'Add the download page address, so the update button has somewhere to go.';
        if (msg) {
          err.textContent = msg;
          err.style.display = '';
          return;
        }
        err.style.display = 'none';
        save.disabled = true;
        try {
          await api.saveRelease({ version: v, min_version: m, download_url: u, notes: notes.value.trim() });
          ui.toast('Saved. Students will see it the next time they open the app.');
        } catch (ex) {
          err.textContent = ex.message;
          err.style.display = '';
        } finally {
          save.disabled = false;
        }
      });
      return f;
    }

    function steps() {
      return h('div', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'To release a new version'))),
        h('ol', { class: 'steps' },
          h('li', null, 'In your project, raise "version" in package.json, for example from 1.0.0 to 1.0.1.'),
          h('li', null, 'Push to GitHub, wait for the build, and put the new APK on your download site.'),
          h('li', null, 'Come back here, set Newest version to 1.0.1 and press Save.'),
        ),
        h('p', { class: 'hint' }, 'Do step 3 last, after the APK is on the download site, so students never get sent to an old file.'),
      );
    }

    load();
  };
})(window.OA);
