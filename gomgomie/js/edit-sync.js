/* Artifact only: copies the Site Editor's saved edits into the artifact's private storage so
   Claude can read them and apply them to the live site. Does nothing on the live website. */
(function () {
  if (!window.claude || typeof window.claude.use !== 'function') return;
  var last = {}; try { last = {}; } catch (e) {}
  function idbGet(id) {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('gg-editor', 1);
        r.onsuccess = function () { try { var t = r.result.transaction('imgs', 'readonly').objectStore('imgs').get(id); t.onsuccess = function () { res(t.result || null); }; t.onerror = function () { res(null); }; } catch (e) { res(null); } };
        r.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } }
  window.claude.use('db').then(function (db) {
    if (!db) return;
    function push() {
      var saved = read('gg-edits-v1'), draft = read('gg-edits-draft-v1');
      var pages = {};
      [saved, draft].forEach(function (d) { if (d && d.pages) Object.keys(d.pages).forEach(function (p) { pages[p] = d.pages[p]; }); });
      var jobs = [];
      Object.keys(pages).forEach(function (p) {
        var body = JSON.stringify(pages[p]);
        var id = 'page-' + p.replace(/[^a-z0-9]+/gi, '_');
        if (last[id] === body) return;
        last[id] = body;
        jobs.push(db.doc('edits/' + id).set({ page: p, edits: body, at: new Date().toISOString() }).catch(function () { delete last[id]; }));
        (body.match(/idb:[A-Za-z0-9_-]+/g) || []).forEach(function (ref) {
          var iid = 'img-' + ref.slice(4).replace(/[^a-z0-9_-]/gi, '_');
          if (last[iid]) return; last[iid] = 1;
          jobs.push(db.doc('edits/' + iid).get().then(function (snap) {
            var h = snap && snap.exists ? snap.data() : null;
            if (h && h.parts) return 'done';
            return idbGet(ref.slice(4));
          }).then(function (data) {
            if (data === 'done') return;
            if (!data || typeof data !== 'string') return;
            var CH = 150000, n = Math.ceil(data.length / CH), k = 0;
            function next() {
              if (k >= n) return db.doc('edits/' + iid).set({ ref: ref, parts: n, size: data.length });
              var i = k++; return db.doc('edits/' + iid + '-p' + i).set({ ref: ref, part: i, of: n, data: data.slice(i * CH, (i + 1) * CH) }).then(next);
            }
            return next();
          }).catch(function () { delete last[iid]; }));
        });
      });
      return Promise.all(jobs);
    }
    push(); setInterval(push, 8000);
    window.addEventListener('storage', push);
  }).catch(function () {});
})();
