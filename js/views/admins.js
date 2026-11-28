(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  OA.views.admins = function (root, ctx) {
    const isOwner = ctx.me.role === 'owner';
    const out = h('div', { class: 'stack' });
    root.appendChild(
      h('div', { class: 'page-head' },
        h('div', null, h('h1', null, 'Admins'), h('p', null, 'People who can open this dashboard. Course reps can view students and manage quizzes. Only owners can change this list.')),
      ),
    );
    root.appendChild(out);
    out.appendChild(ui.spinner());

    async function load() {
      try {
        const list = await api.admins();
        ui.clear(out);
        if (isOwner) out.appendChild(addForm());
        out.appendChild(
          h('div', { class: 'table-wrap' },
            h('table', null,
              h('thead', null, h('tr', null, h('th', null, 'Email'), h('th', null, 'Role'), h('th', null, 'Added'), h('th', null, h('span', { class: 'sr' }, 'Actions')))),
              h('tbody', null, list.map(function (a) {
                const me = a.user_id === ctx.me.id;
                return h('tr', null,
                  h('td', null, a.email, me ? h('span', { class: 'badge', style: { marginLeft: '8px' } }, 'You') : null),
                  h('td', null, h('span', { class: 'badge ' + (a.role === 'owner' ? 'ok' : '') }, a.role === 'owner' ? 'Owner' : 'Course rep')),
                  h('td', null, ui.fmt.date(a.created_at)),
                  h('td', null, isOwner && !me ? h('div', { class: 'actions' },
                    h('button', { type: 'button', class: 'btn sm', onclick: function () { changeRole(a); } }, a.role === 'owner' ? 'Make course rep' : 'Make owner'),
                    h('button', { type: 'button', class: 'btn sm danger', onclick: function () { remove(a); } }, 'Remove'),
                  ) : null),
                );
              })),
            ),
          ),
        );
        if (!isOwner) out.appendChild(h('p', { class: 'hint' }, 'You are signed in as a course rep, so you can see this list but not change it.'));
      } catch (e) {
        ui.clear(out);
        out.appendChild(ui.errorBox(e, load));
      }
    }

    function addForm() {
      const email = h('input', { type: 'email', id: 'adm-email', placeholder: 'rep@gmail.com', autocomplete: 'off', required: true });
      const role = h('select', { id: 'adm-role', 'aria-label': 'Role' }, h('option', { value: 'rep' }, 'Course rep'), h('option', { value: 'owner' }, 'Owner'));
      const err = h('div', { class: 'err', style: { display: 'none' } });
      const form = h('form', { class: 'panel', novalidate: true },
        h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Add an admin'), h('p', null, 'They must have signed in to the OPTIQ app once with this email, so their account exists.'))),
        h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'end' } },
          h('div', { class: 'field', style: { flex: '1 1 240px' } }, h('label', { for: 'adm-email' }, 'Email'), email),
          h('div', { class: 'field' }, h('label', { for: 'adm-role' }, 'Role'), role),
          h('button', { type: 'submit', class: 'btn primary' }, ui.icon('plus'), 'Add admin'),
        ),
        err,
      );
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        err.style.display = 'none';
        const v = email.value.trim();
        if (!/^\S+@\S+\.\S+$/.test(v)) {
          err.textContent = 'Enter a valid email address.';
          err.style.display = '';
          return;
        }
        try {
          await api.addAdmin(v, role.value);
          ui.toast(v + ' is now an admin.');
          load();
        } catch (ex) {
          err.textContent = ex.message;
          err.style.display = '';
        }
      });
      return form;
    }

    async function changeRole(a) {
      const next = a.role === 'owner' ? 'rep' : 'owner';
      const ok = await ui.confirm(next === 'owner' ? 'Make this person an owner?' : 'Change to course rep?', next === 'owner' ? a.email + ' will be able to add and remove admins.' : a.email + ' will no longer be able to manage admins.', 'Change role');
      if (!ok) return;
      try {
        await api.addAdmin(a.email, next);
        ui.toast('Role updated.');
        load();
      } catch (e) {
        ui.toast(e.message, 'bad');
      }
    }
    async function remove(a) {
      const ok = await ui.confirm('Remove this admin?', a.email + ' will lose access to the dashboard. Their student account is not affected.', 'Remove admin', true);
      if (!ok) return;
      try {
        await api.removeAdmin(a.user_id);
        ui.toast('Admin removed.');
        load();
      } catch (e) {
        ui.toast(e.message, 'bad');
      }
    }
    load();
  };
})((window.OA = window.OA || {}));
