/* Import a course's notes from a PDF: read it in the browser, show the chapters found, save the ones you keep as topics. */
(function (OA) {
  'use strict';
  const ui = OA.ui;
  const h = ui.h;
  const api = OA.api;
  OA.views = OA.views || {};

  const MAX_BYTES = 25 * 1024 * 1024;
  let pdfjsPromise = null;
  function loadPdfjs() {
    if (!pdfjsPromise) {
      const base = document.baseURI;
      pdfjsPromise = import(new URL('vendor/pdf.min.js', base).href).then(function (m) {
        m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', base).href;
        return m;
      });
      pdfjsPromise.catch(function () { pdfjsPromise = null; });
    }
    return pdfjsPromise;
  }

  OA.views.pdfImport = function (root, ctx) {
    const code = ctx.param;
    const back = '#/courses/' + encodeURIComponent(code);
    const out = h('div', { class: 'stack' });
    root.appendChild(h('a', { class: 'back-link', href: back }, ui.icon('up', 16), code));
    root.appendChild(h('div', { class: 'page-head' }, h('div', null, h('h1', null, 'Import notes from a PDF'), h('p', null, 'Your PDF is read on your own computer. Nothing is uploaded until you press Save.'))));
    root.appendChild(out);

    let existing = [];
    api.listTopics(code).then(function (l) { existing = l; }).catch(function () {});

    function pick() {
      ui.clear(out);
      const input = h('input', { type: 'file', accept: 'application/pdf,.pdf', id: 'pdf-file', class: 'sr' });
      const zone = h('label', { class: 'dropzone', for: 'pdf-file' },
        ui.icon('upload', 28),
        h('b', null, 'Choose a PDF'),
        h('span', null, 'or drop it here. Text PDFs only (not scans or photos of pages).'),
      );
      ['dragenter', 'dragover'].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('over'); }); });
      zone.addEventListener('drop', function (e) { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) read(f); });
      input.addEventListener('change', function () { if (input.files[0]) read(input.files[0]); });
      out.appendChild(h('section', { class: 'panel' }, input, zone,
        h('p', { class: 'hint' }, 'Works best with notes that have headings like "Chapter 1: Title" and sections like "1.1 Title". Each chapter becomes one topic page in the app. You review everything before it is saved.')));
    }

    async function read(file) {
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return fail('That is not a PDF file.');
      if (file.size > MAX_BYTES) return fail('That PDF is larger than 25 MB. Try a smaller file.');
      ui.clear(out);
      const status = h('p', null, 'Opening the PDF…');
      const bar = h('div', { class: 'meter' }, h('i'));
      out.appendChild(h('section', { class: 'panel' }, h('div', { class: 'panel-head' }, h('div', null, h('h2', null, file.name))), status, bar));
      try {
        const pdfjs = await loadPdfjs();
        const data = new Uint8Array(await file.arrayBuffer());
        const pages = await OA.pdfparse.extractPages(pdfjs, data, function (n, total) {
          status.textContent = 'Reading page ' + n + ' of ' + total + '…';
          bar.firstChild.style.width = Math.round((n / total) * 100) + '%';
        });
        let pics = {};
        if (pages.some(function (p) { return p.images && p.images.length; })) {
          status.textContent = 'Reading the pictures…';
          bar.firstChild.style.width = '0%';
          pics = await OA.pdfparse.renderImages(pages, function (n, total) {
            status.textContent = 'Reading pictures on page ' + n + ' of ' + total + ' pages that have them…';
            bar.firstChild.style.width = Math.round((n / total) * 100) + '%';
          });
        }
        const result = OA.pdfparse.parse(pages);
        review(file, pages.length, result, pics);
      } catch (e) {
        const pw = e && /password/i.test(String(e.name) + String(e.message));
        fail(pw ? 'This PDF is password protected. Remove the password and try again.' : 'Could not read this PDF. It may be damaged or scanned. You can still paste the notes into a topic.');
      }
    }

    function fail(message) {
      pick();
      out.insertBefore(h('div', { class: 'err' }, message), out.firstChild);
    }

    function review(file, pageCount, result, pics) {
      ui.clear(out);
      const chapters = result.chapters.map(function (c) {
        return { title: c.title, body: c.body, flags: c.flags.slice(), include: !c.skipByDefault, intro: !!c.intro, num: c.num, open: false, edit: false };
      });
      if (!chapters.length) {
        out.appendChild(h('div', { class: 'err' }, result.warnings[0] || 'No chapters were found in this PDF.'));
        out.appendChild(h('button', { type: 'button', class: 'btn', onclick: pick }, 'Choose another file'));
        return;
      }
      const mode = { replace: false, publish: true };
      // Pictures stay on this computer until Save. The preview shows them from temporary local addresses.
      const local = {};
      function preview(body) {
        return body.replace(/\]\(img:([\w-]+)\)/g, function (m, id) {
          if (!pics[id]) return '](x:missing)';
          if (!local[id]) local[id] = URL.createObjectURL(pics[id].blob);
          return '](' + local[id] + ')';
        });
      }
      const picCount = function (body) { return (body.match(/\]\(img:[\w-]+\)/g) || []).length; };
      const list = h('div', { class: 'imp-list' });
      const summary = h('p', { class: 'hint', 'aria-live': 'polite' });
      const saveBtn = h('button', { type: 'button', class: 'btn primary', id: 'imp-save' });
      const err = h('div', { class: 'err', style: { display: 'none' } });

      function count() { return chapters.filter(function (c) { return c.include && c.title.trim() && c.body.trim(); }).length; }
      function refresh() {
        const n = count();
        saveBtn.textContent = 'Save ' + n + (n === 1 ? ' topic' : ' topics');
        saveBtn.disabled = n === 0;
        summary.textContent = n + ' of ' + chapters.length + ' selected.';
      }

      function card(c, i) {
        const inc = h('input', { type: 'checkbox', checked: c.include, 'aria-label': 'Include ' + c.title, onchange: function (e) { c.include = e.target.checked; refresh(); } });
        const title = h('input', { type: 'text', value: c.title, 'aria-label': 'Topic title', maxlength: 200 });
        title.addEventListener('input', function () { c.title = title.value; refresh(); });
        const detail = h('div', { class: 'imp-detail', style: { display: 'none' } });
        const toggle = h('button', { type: 'button', class: 'btn sm' }, 'Preview');
        const editBtn = h('button', { type: 'button', class: 'btn sm' }, 'Edit text');

        function draw() {
          ui.clear(detail);
          detail.style.display = c.open ? '' : 'none';
          toggle.textContent = c.open && !c.edit ? 'Hide' : 'Preview';
          editBtn.textContent = c.open && c.edit ? 'Hide' : 'Edit text';
          if (!c.open) return;
          if (c.edit) {
            const ta = h('textarea', { rows: 16, class: 'mono', 'aria-label': 'Notes for ' + c.title });
            ta.value = c.body;
            ta.addEventListener('input', function () { c.body = ta.value; refresh(); });
            detail.appendChild(ta);
          } else {
            detail.appendChild(h('div', { class: 'preview' }, OA.md.render(preview(c.body))));
          }
        }
        toggle.addEventListener('click', function () { if (c.open && !c.edit) c.open = false; else { c.open = true; c.edit = false; } draw(); });
        editBtn.addEventListener('click', function () { if (c.open && c.edit) c.open = false; else { c.open = true; c.edit = true; } draw(); });

        return h('section', { class: 'panel imp-card' },
          h('div', { class: 'imp-head' },
            inc,
            h('span', { class: 'imp-num' }, c.intro ? 'Intro' : (c.num !== null && c.num !== undefined ? 'Ch ' + c.num : String(i + 1))),
            h('div', { class: 'imp-title' }, title),
            h('div', { class: 'actions' }, toggle, editBtn),
          ),
          h('div', { class: 'imp-meta' },
            h('span', null, ui.fmt.int(c.body.length) + ' characters'),
            picCount(c.body) ? h('span', { class: 'badge' }, picCount(c.body) + (picCount(c.body) === 1 ? ' picture' : ' pictures')) : null,
            c.intro ? h('span', { class: 'badge' }, 'Not selected by default') : null,
            c.flags.map(function (f) { return h('span', { class: 'badge warn' }, f); }),
          ),
          detail,
        );
      }
      chapters.forEach(function (c, i) { list.appendChild(card(c, i)); });

      const hasExisting = existing.length > 0;
      const optionsPanel = h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Found ' + result.chapters.length + ' ' + (result.chapters.length === 1 ? 'chapter' : 'chapters')), h('p', null, file.name + ' · ' + pageCount + ' pages. Untick any you do not want, fix the titles, and check the ones marked with a warning.'))),
        hasExisting
          ? h('div', { class: 'field' },
              h('label', { class: 'check' }, h('input', { type: 'radio', name: 'imp-mode', checked: true, onchange: function () { mode.replace = false; } }), 'Add after the ' + existing.length + ' topics already in ' + code),
              h('label', { class: 'check' }, h('input', { type: 'radio', name: 'imp-mode', onchange: function () { mode.replace = true; } }), 'Replace the ' + existing.length + ' topics already in ' + code),
            )
          : null,
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: function (e) { mode.publish = e.target.checked; } }), 'Show in the app right away (untick to save as hidden drafts)'),
        summary,
      );
      out.appendChild(optionsPanel);
      out.appendChild(list);
      out.appendChild(err);
      out.appendChild(h('div', { class: 'actions imp-actions' }, h('button', { type: 'button', class: 'btn', onclick: pick }, 'Choose another file'), saveBtn));
      refresh();

      saveBtn.addEventListener('click', async function () {
        const chosen = chapters.filter(function (c) { return c.include && c.title.trim() && c.body.trim(); });
        if (!chosen.length) return;
        if (mode.replace && !(await ui.confirm('Replace existing topics?', 'The ' + existing.length + ' topics already in ' + code + ' will be deleted and replaced by the ' + chosen.length + ' you selected.', 'Replace', true))) return;
        err.style.display = 'none';
        saveBtn.disabled = true;
        let done = 0;
        try {
          // 1. upload the pictures the chosen topics still use, 2. swap the temporary addresses for the real ones
          const ids = [];
          chosen.forEach(function (c) { (c.body.match(/\]\(img:[\w-]+\)/g) || []).forEach(function (m) { const id = m.slice(6, -1); if (ids.indexOf(id) < 0) ids.push(id); }); });
          const urls = {};
          const slug = code.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course';
          const salt = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(4)), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
          for (let k = 0; k < ids.length; k++) {
            if (!pics[ids[k]]) continue;
            saveBtn.textContent = 'Uploading picture ' + (k + 1) + ' of ' + ids.length + '…';
            urls[ids[k]] = await api.uploadImage(slug + '/' + salt + '-' + ids[k] + '.jpg', pics[ids[k]].blob);
          }
          const finalBody = function (body) {
            return body.replace(/!\[[^\]]*\]\(img:[\w-]+\)\s*/g, function (m) {
              const id = (m.match(/\(img:([\w-]+)\)/) || [])[1];
              return urls[id] ? m.replace('img:' + id, urls[id]) : '';
            });
          };
          const start = existing.reduce(function (m, x) { return Math.max(m, x.position); }, 0);
          for (let i = 0; i < chosen.length; i++) {
            saveBtn.textContent = 'Saving ' + (i + 1) + ' of ' + chosen.length + '…';
            await api.createTopic({ course_code: code, position: start + i + 1, title: chosen[i].title.trim(), body: finalBody(chosen[i].body).trim(), published: mode.publish });
            done++;
          }
          if (mode.replace) for (const old of existing) await api.deleteTopic(old.id);
          ui.toast(done + (done === 1 ? ' topic' : ' topics') + ' saved to ' + code + '.');
          location.hash = back;
        } catch (e) {
          err.textContent = (done ? done + ' saved before the problem. ' : '') + e.message;
          err.style.display = '';
          saveBtn.disabled = false;
          refresh();
        }
      });
    }

    pick();
  };
})(window.OA);
