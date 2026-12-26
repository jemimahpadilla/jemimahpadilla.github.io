/* =====================================================================
   GomGomie Site Editor
   - Open: add #edit to any page URL, or press Ctrl + Shift + E.
   - Edits save automatically in this browser (localStorage + IndexedDB).
   - Export -> edits.json, upload it next to index.html to publish the
     edits for every visitor.
   ===================================================================== */
(function () {
  'use strict';
  var LS_KEY = 'gg-edits-v1', LS_DRAFT = 'gg-edits-draft-v1', LS_HIST = 'gg-edits-history-v1', LS_ON = 'gg-editor-enabled';
  var PAGE = (location.pathname.split('/').pop() || 'index.html').split('#')[0] || 'index.html';
  if (!/\.html?$/.test(PAGE)) PAGE = 'index.html';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || document).querySelectorAll(s)); };
  var remPx = function () { return parseFloat(getComputedStyle(root).fontSize) || 10; };
  var bp = function () { var w = innerWidth; return w >= 1100 ? 'd' : w >= 641 ? 't' : 'm'; };
  var BP_NAME = { d: 'Desktop', t: 'Tablet', m: 'Mobile', all: 'All screen sizes' };
  var r2 = function (n) { return Math.round(n * 100) / 100; };

  /* ---------------- storage ---------------- */
  var store = {
    load: function (k) { try { return JSON.parse(localStorage.getItem(k || LS_KEY) || '{}'); } catch (e) { return {}; } },
    save: function (d, k) { try { localStorage.setItem(k || LS_KEY, JSON.stringify(d)); return true; } catch (e) { return false; } },
    has: function (k) { try { return localStorage.getItem(k) !== null; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var idb = (function () {
    var dbp = null;
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        try {
          var r = indexedDB.open('gg-editor', 1);
          r.onupgradeneeded = function () { r.result.createObjectStore('imgs'); };
          r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
        } catch (e) { rej(e); }
      });
      return dbp;
    }
    function tx(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction('imgs', mode); var q = fn(t.objectStore('imgs')); t.oncomplete = function () { res(q && q.result); }; t.onerror = function () { rej(t.error); }; }); }); }
    return {
      put: function (k, v) { return tx('readwrite', function (s) { return s.put(v, k); }); },
      get: function (k) { return tx('readonly', function (s) { return s.get(k); }); }
    };
  })();

  var global = {};          // from edits.json (published)
  /* one-time move: "Ready to start your glow?" edits used to be kept per page under a position-based key.
     They now live under one shared key; the Support page's version (bear size etc.) becomes the one for every page. */
  (function migratePcta() {
    var OLD = { 'support.html': 'main>section:5', 'products.html': 'main>section:4', 'testimonials.html': 'main>section:4' };
    [LS_KEY, LS_DRAFT].forEach(function (lk) {
      var d = store.load(lk); if (!d || !d.pages || d.migPcta) return;
      var moved = {}, changed = false;
      ['support.html', 'products.html', 'testimonials.html'].forEach(function (pg) {
        var b = d.pages[pg], pre = OLD[pg]; if (!b) return;
        Object.keys(b).forEach(function (k) {
          if (k !== pre && k.indexOf(pre + '>') !== 0) return;
          var nk = 'pcta' + k.slice(pre.length);
          if (pg === 'support.html') { d.pages['*'] = d.pages['*'] || {}; d.pages['*'][nk] = b[k]; moved[nk] = 1; }
          else if (!moved[nk]) { b[nk] = b[k]; }          // other pages keep only edits Support doesn't override
          delete b[k]; changed = true;
        });
      });
      d.migPcta = 1;
      if (changed || !d.migPcta) store.save(d, lk); else store.save(d, lk);
    });
  })();
  var local = store.load(); // saved edits in this browser (drafts load when the editor opens)
  local.pages = local.pages || {};
  function pageEdits(src) { src.pages = src.pages || {}; return src.pages[PAGE] = src.pages[PAGE] || {}; }

  /* ---------------- element keys ---------------- */
  var SKIP = '.ge-ui, .curtain, .modal, .toast, script, style, .ge-ph, .ge-sel';
  function keyOf(el) {
    var parts = [];
    while (el && el !== document.body) {
      if (el.matches && el.matches('.pcta')) { parts.unshift('pcta'); break; }   // "Ready to start your glow?" — same key on every page
      var p = el.parentElement; if (!p) break;
      var same = [].filter.call(p.children, function (c) { return c.tagName === el.tagName && !c.matches('.ge-ph,.ge-ui,.cart-count'); });
      parts.unshift(el.tagName.toLowerCase() + (same.length > 1 ? ':' + same.indexOf(el) : ''));
      el = p;
    }
    return parts.join('>');
  }
  var keyed = new Map();
  function indexAll() {
    $$('header, main, footer').forEach(function (top) {
      [top].concat($$('*', top)).forEach(function (el) {
        if (el.closest(SKIP) || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
        if (!el.dataset.ek) el.dataset.ek = keyOf(el);
        keyed.set(el.dataset.ek, el);
      });
    });
  }
  function byKey(k) { return keyed.get(k) || document.querySelector('[data-ek="' + CSS.escape(k) + '"]'); }

  /* ---------------- type helpers ---------------- */
  var TEXT_TAGS = /^(H[1-6]|P|SPAN|A|B|STRONG|EM|I|LI|LABEL|BUTTON|SMALL|Q|TD|TH|FIGCAPTION|BLOCKQUOTE|DIV)$/;
  function isImg(el) { return el.tagName === 'IMG'; }
  function isText(el) {
    if (!TEXT_TAGS.test(el.tagName) || el.matches('.step, .stars')) return false;
    var hasText = /\S/.test(el.textContent);
    var blocky = [].some.call(el.children, function (c) { var d = getComputedStyle(c).display; return !/inline|contents/.test(d) || c.tagName === 'IMG' || c.tagName === 'svg'; });
    return hasText && !blocky;
  }
  function label(el) {
    if (isImg(el)) return 'Image';
    if (/^H[1-6]$/.test(el.tagName)) return 'Heading';
    if (el.matches('.btn')) return 'Button';
    if (el.matches('.pill')) return 'Label pill';
    if (el.matches('.fan')) return 'Animated flavor pouches';
    if (el.matches('.hero-bags')) return 'Animated hero pouches';
    if (el.matches('.peek')) return 'Animated footer bear';
    if (el.tagName === 'SECTION') return 'Section';
    if (el.tagName === 'A') return 'Link';
    if (isText(el)) return 'Text';
    return 'Group';
  }
  function hasBuiltInMotion(el) {
    return el.matches('.rv,.rv-line,.rv-pop,.fan,.hero-bags,.peek,.float,.btn') || !!el.querySelector('.rv,.fan,.hero-bags,.peek,.float,.fl,.hf,.pk-arm') || /svg$/.test(el.getAttribute('src') || '') || getComputedStyle(el).animationName !== 'none';
  }

  /* ---------------- applying edits ---------------- */
  var blobUrls = {};
  function resolveSrc(src) {
    if (!src || src.indexOf('idb:') !== 0) return Promise.resolve(src);
    if (blobUrls[src]) return Promise.resolve(blobUrls[src]);
    return idb.get(src.slice(4)).then(function (v) { if (!v) return null; blobUrls[src] = v; return v; }).catch(function () { return null; });
  }
  var COMMON = ['bg', 'color', 'fo', 'hide'];
  function merged(e) {
    var out = {}, k;
    [e.all, e[bp()]].forEach(function (o) { if (o) for (k in o) out[k] = o[k]; });
    /* a free (absolute) placement set for "all screens" is measured on a desktop layout, so on
       tablets and phones it is left out and the element keeps its normal place */
    if (bp() !== 'd' && e.all && e.all.mode === 'abs' && !(e[bp()] && e[bp()].mode)) ['mode', 'x', 'y', 'w', 'h'].forEach(function (c) { if (!(e[bp()] && e[bp()][c] != null)) delete out[c]; });
    /* colours, outlines and hiding chosen on any screen size count on every screen size,
       unless that screen size has its own value; position and size stay per screen size */
    ['d', 't', 'm'].forEach(function (b) { var o = e[b]; if (!o || b === bp()) return; COMMON.forEach(function (c) { if (o[c] != null && out[c] == null) out[c] = o[c]; }); });
    return out;
  }
  function origInfo(el) {
    if (el._ge) return el._ge;
    var cs = getComputedStyle(el);
    el._ge = { style: el.getAttribute('style') || '', html: el.innerHTML, src: el.getAttribute('src'), href: el.getAttribute('href') };
    return el._ge;
  }
  function measureBase(el) {
    // computed values without our inline edits
    var keep = el.getAttribute('style');
    el.setAttribute('style', el._ge.style);
    var cs = getComputedStyle(el);
    var b = { pos: cs.position, left: parseFloat(cs.left) || 0, top: parseFloat(cs.top) || 0, ml: parseFloat(cs.marginLeft) || 0, mt: parseFloat(cs.marginTop) || 0, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height, display: cs.display, mr: cs.marginRight, mb: cs.marginBottom, mlS: cs.marginLeft, mtS: cs.marginTop };
    if (keep === null) el.removeAttribute('style'); else el.setAttribute('style', keep);
    return b;
  }
  var ANIMS = {
    none: 'None', fadeIn: 'Fade in', slideUp: 'Slide up', slideDown: 'Slide down', slideLeft: 'Slide in from right', slideRight: 'Slide in from left',
    zoomIn: 'Zoom in', pop: 'Pop', bounceIn: 'Bounce in', flipIn: 'Flip in', rotateIn: 'Rotate in',
    float: 'Float (loop)', pulse: 'Pulse (loop)', wiggle: 'Wiggle (loop)', swing: 'Swing (loop)', heartbeat: 'Heartbeat (loop)', shake: 'Shake (loop)', spin: 'Spin (loop)', wave: 'Wave hello (loop)'
  };
  var LOOPS = { float: 1, pulse: 1, wiggle: 1, swing: 1, heartbeat: 1, shake: 1, spin: 1, wave: 1 };

  function apply(el, e) {
    var o = origInfo(el);
    // reset
    el.setAttribute('style', o.style); if (!o.style) el.removeAttribute('style');
    el.classList.remove('ge-noanim', 'ge-hide', 'ge-anim-wait', 'ge-hover-anim');
    el.removeAttribute('data-ge-anim'); delete el.dataset.geSpeed; el.removeAttribute('data-fo');
    var ph = el.previousElementSibling; if (ph && ph.classList.contains('ge-ph')) ph.remove();
    if (e.text != null && isText(el) || e.text != null && el._ge.wasText) { el._ge.wasText = true; el.innerHTML = e.text; } else if (el._ge.wasText) el.innerHTML = o.html;
    if (e.href != null && el.tagName === 'A') el.setAttribute('href', e.href); else if (o.href != null) el.setAttribute('href', o.href);
    if (isImg(el)) {
      if (e.src) { el._ge.srcEdited = true; resolveSrc(e.src).then(function (u) { if (u) el.src = u; }); }
      /* only put the original picture back if an edit had replaced it — otherwise leave it alone,
         so pictures that animate by swapping frames (like the delivery bear) are not reset mid-animation */
      else if (el._ge.srcEdited && o.src) { el._ge.srcEdited = false; el.setAttribute('src', o.src); }
    }
    var m = merged(e), s = el.style, R = 'rem';
    if (m.fs != null) s.fontSize = m.fs + R;
    if (m.lh != null) s.lineHeight = m.lh;
    if (m.ls != null) s.letterSpacing = m.ls + 'em';
    if (m.fw) s.fontWeight = m.fw;
    if (m.ff) s.fontFamily = m.ff;
    if (m.ta) s.textAlign = m.ta;
    if (m.color) s.color = m.color;
    if (m.bg) s.background = m.bg;
    if (m.fo) { s.setProperty('--field-outline', m.fo); el.setAttribute('data-fo', ''); }
    if (m.radius != null) s.borderRadius = m.radius + R;
    if (m.w != null) { s.width = m.w + R; s.maxWidth = 'none'; if (isImg(el)) s.height = 'auto'; if (el.hasAttribute('data-ge-crop')) s.marginBottom = 'calc(' + m.w + R + ' * -.4727)'; }
    if (m.h != null) s.height = m.h + R;
    if (m.op != null) s.opacity = m.op;
    if (m.rot) { s.rotate = m.rot + 'deg'; s.setProperty('--ge-rot', m.rot + 'deg'); }
    if (m.crop && !el.classList.contains('ge-cropping')) s.clipPath = 'inset(' + m.crop.map(function (v) { return v + '%'; }).join(' ') + ')';
    if (m.z != null) { s.zIndex = m.z; if (getComputedStyle(el).position === 'static') s.position = 'relative'; }
    if (m.hide) el.classList.add('ge-hide');
    // position
    if (m.mode === 'abs') {
      var b = measureBase(el);
      if (!/absolute|fixed/.test(b.pos)) {
        var p = document.createElement(/inline/.test(b.display) ? 'span' : 'div');
        p.className = 'ge-ph'; p.setAttribute('aria-hidden', 'true');
        p.style.cssText = 'display:' + (b.display === 'inline' ? 'inline-block' : b.display) + ';width:' + b.w + 'px;height:' + b.h + 'px;margin:' + b.mtS + ' ' + b.mr + ' ' + b.mb + ' ' + b.mlS + ';visibility:hidden;flex:none';
        el.parentNode.insertBefore(p, el);
        if (m.w == null) s.width = (b.w / remPx()) + R;
        s.margin = '0';
      }
      s.position = 'absolute';
      s.left = (m.x || 0) + R; s.top = (m.y || 0) + R; s.right = 'auto'; s.bottom = 'auto';
      if (m.z == null) s.zIndex = 5;
    } else if (m.x || m.y) {
      var b2 = measureBase(el), rp = remPx();
      if (/absolute|fixed/.test(b2.pos)) {
        s.marginLeft = (b2.ml / rp + (m.x || 0)) + R; s.marginTop = (b2.mt / rp + (m.y || 0)) + R;
      } else {
        if (b2.pos === 'static') s.position = 'relative';
        s.left = (b2.left / rp + (m.x || 0)) + R; s.top = (b2.top / rp + (m.y || 0)) + R;
      }
    }
    // animation
    if (m.noanim) el.classList.add('ge-noanim');
    if (m.speed && m.speed !== 1) { el.dataset.geSpeed = m.speed; setSpeed(el); }
    var a = m.anim;
    if (a && a.type && a.type !== 'none') {
      el.setAttribute('data-ge-anim', a.type);
      var loop = a.loop || LOOPS[a.type];
      s.animation = 'ge-' + a.type + ' ' + (a.dur || 0.8) + 's ' + (a.ease || 'ease-out') + ' ' + (a.delay || 0) + 's ' + (loop ? 'infinite' : '1') + ' both';
      if (a.trigger === 'hover') { el.classList.add('ge-hover-anim'); }
      else if (a.trigger !== 'load' && !LOOPS[a.type]) { el.classList.add('ge-anim-wait'); animIO.observe(el); }
    }
  }
  var animIO = new IntersectionObserver(function (es) {
    es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.remove('ge-anim-wait'); animIO.unobserve(en.target); } });
  }, { threshold: 0.2 });

  /* replay an element's own (built-in) entrance animation so speed changes can be seen */
  function replayBuiltIn(el) {
    var nodes = [el].concat([].slice.call(el.querySelectorAll('*')));
    var hit = nodes.filter(function (n) { return n.classList && (n.classList.contains('in') || n.classList.contains('go')); });
    var kids = [];
    hit.forEach(function (n) { kids.push(n); [].push.apply(kids, n.querySelectorAll('*')); });
    var saved = kids.map(function (n) { return n.style.transition; });
    kids.forEach(function (n) { n.style.transition = 'none'; });
    hit.forEach(function (n) { n.classList.remove('in', 'go'); });
    el.offsetWidth;
    kids.forEach(function (n, i) { n.style.transition = saved[i]; });
    requestAnimationFrame(function () { requestAnimationFrame(function () { hit.forEach(function (n) { n.classList.add(n.matches('.fan,.peek,.hero-bags,.bd-swipe') ? 'go' : 'in'); }); }); });
    try { el.getAnimations({ subtree: true }).forEach(function (an) { if (an.animationName && !/^ge-/.test(an.animationName)) { an.currentTime = 0; } }); } catch (e) {}
    /* transitions only exist once the class is re-added, so keep applying the speed for a moment */
    var t0 = performance.now();
    (function tick() { setSpeed(el); if (performance.now() - t0 < 400) requestAnimationFrame(tick); })();
    return hit.length;
  }
  /* speed of an element's own (built-in) animations */
  function setSpeed(el) {
    var f = +el.dataset.geSpeed || 1;
    try { el.getAnimations({ subtree: true }).forEach(function (an) { if (!/^ge-/.test(an.animationName || '')) an.updatePlaybackRate ? an.updatePlaybackRate(f) : (an.playbackRate = f); }); } catch (e) {}
  }
  ['transitionrun', 'animationstart'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var host = e.target.closest && e.target.closest('[data-ge-speed]'); if (!host) return;
      setSpeed(host);
    }, true);
  });

  function allEdits() {
    // shared ('*' = header & footer edits for every page) first, then this page's own edits
    var gp = global.pages || {}, lp = local.pages || {}, out = {}, k;
    [gp['*'], gp[PAGE], lp['*'], lp[PAGE]].forEach(function (b) { if (b) for (k in b) out[k] = JSON.parse(JSON.stringify(b[k])); });
    return out;
  }
  function applyAll() {
    var E = allEdits();
    Object.keys(E).forEach(function (k) { var el = byKey(k); if (el) apply(el, E[k]); });
  }
  var lastBp = bp();
  window.addEventListener('resize', function () { if (bp() !== lastBp) { lastBp = bp(); applyAll(); if (ui) { refreshPanel(); } } });

  /* ---------------- boot ---------------- */
  indexAll();
  applyAll();
  fetch('edits.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (j && j.pages) { global = j; applyAll(); }
  }).catch(function () {});

  /* ======================================================================
     EDITOR UI
     ====================================================================== */
  var ui = null, sel = null, hoverBox, selBox, scope = 'bp', history = [], future = [], editing = null;
  /* shift+click builds a group: sel is the main item, multi holds the others */
  var multi = [], multiBoxes = [], justDragged = false;
  function group() { if (!sel) return []; multi = multi.filter(function (m) { return m !== sel && document.contains(m); }); return [sel].concat(multi); }
  function targetsOf(el) { return el && el === sel && multi.length ? group() : [el]; }
  function isSharedZone(el) { return !!(el && el.closest && el.closest('footer, header#nav, .pcta')); }
  function pageOnly(el) { return !!(local.pageOnly && local.pageOnly[PAGE] && local.pageOnly[PAGE][el.dataset.ek]); }
  function bucketOf(el) { return isSharedZone(el) && !pageOnly(el) ? '*' : PAGE; }
  function cur(el) { var b = el ? bucketOf(el) : PAGE; local.pages = local.pages || {}; return local.pages[b] = local.pages[b] || {}; }
  function entry(el, create) {
    var b = bucketOf(el), p = cur(el), k = el.dataset.ek;
    if (!p[k] && create) {
      var gp = global.pages || {}, src = (gp[b] && gp[b][k]) || (b === PAGE && local.pages['*'] && local.pages['*'][k]) || (b === PAGE && gp['*'] && gp['*'][k]);
      p[k] = src ? JSON.parse(JSON.stringify(src)) : {};
    }
    if (!p[k] && b === PAGE && isSharedZone(el)) return (local.pages['*'] && local.pages['*'][k]) || (global.pages && global.pages['*'] && global.pages['*'][k]);
    return p[k];
  }
  function scopeObj(el) { var e = entry(el, true), sk = scope === 'all' ? 'all' : bp(); e[sk] = e[sk] || {}; return e[sk]; }
  var dirty = false;
  function draftSave() { var ok = store.save(local, LS_DRAFT); dirty = JSON.stringify(local) !== JSON.stringify(store.load(LS_KEY)); if (!dirty) store.del(LS_DRAFT); markDirty(); return ok; }
  function markDirty() { if (!ui) return; var s = $('.ge-saved', ui), b = $('.ge-save', ui); if (s) { s.textContent = dirty ? '● Unsaved changes' : 'All changes saved'; s.classList.toggle('ge-dirty', dirty); } if (b) b.classList.toggle('ge-pulse', dirty); }
  function persistHist() { try { sessionStorage.setItem(LS_HIST, JSON.stringify({ h: history.slice(-60), f: future.slice(-60) })); } catch (e) {} }
  function snapshot() { history.push(JSON.stringify(local)); if (history.length > 80) history.shift(); future = []; persistHist(); }
  function commit(el) {
    if (!draftSave()) toast('Storage is full — export your edits and remove large images.', true);
    if (el) apply(el, entry(el, true));
    flashSaved(); updateBoxes();
  }
  function set(el, key, val, inScope) {
    snapshot();
    targetsOf(el).forEach(function (t) {
      if (inScope === false) { var e = entry(t, true); if (val === null) delete e[key]; else e[key] = val; }
      else { var o = scopeObj(t); if (val === null || val === undefined || val === '') delete o[key]; else o[key] = val; }
      commit(t);
    });
  }
  function getV(el, key, inScope) {
    var e = el && entry(el, false); var gb = el && bucketOf(el); var g = el && global.pages && global.pages[gb] && global.pages[gb][el.dataset.ek];
    var src = e || g || {};
    if (inScope === false) return src[key];
    var m = {}; ['all', scope === 'all' ? 'all' : bp()].forEach(function (s) { if (src[s]) for (var k in src[s]) m[k] = src[s][k]; });
    if (m[key] == null && COMMON.indexOf(key) >= 0) ['d', 't', 'm'].forEach(function (b) { if (m[key] == null && src[b] && src[b][key] != null) m[key] = src[b][key]; });
    return m[key];
  }

  function openEditor() {
    if (ui) return;
    try { localStorage.setItem(LS_ON, '1'); } catch (e) {}
    root.classList.add('ge-on');
    if (store.has(LS_DRAFT)) { var dft = store.load(LS_DRAFT); if (dft && dft.pages) { local = dft; dirty = JSON.stringify(local) !== JSON.stringify(store.load(LS_KEY)); restoreAll(); } }
    try { var hs = JSON.parse(sessionStorage.getItem(LS_HIST) || 'null'); if (hs) { history = hs.h || []; future = hs.f || []; } } catch (e) {}
    var launcher = $('.ge-launch'); if (launcher) launcher.remove();
    ui = document.createElement('div'); ui.className = 'ge-ui';
    ui.innerHTML =
      '<div class="ge-bar">' +
        '<span class="ge-logo">✎ Site Editor</span>' +
        '<button data-a="select" class="ge-on-btn" title="Click elements on the page to select them">Select: On</button>' +
        '<button data-a="pauseall" title="Pause or play every looping animation on the page">⏸ Pause animations</button>' +
        '<button data-a="undo" title="Undo (Ctrl+Z)">↶</button><button data-a="redo" title="Redo (Ctrl+Y)">↷</button>' +
        '<span class="ge-dev" title="Edits apply to this screen size unless you choose All screen sizes"></span>' +
        '<button data-a="save" class="ge-save" title="Save your changes (Ctrl+S)">💾 Save</button>' +
        '<button data-a="data" title="Export edits.json to publish, or import edits">Export / Import</button>' +
        '<button data-a="panel">Hide panel</button>' +
        '<button data-a="exit" class="ge-exit">Exit</button>' +
      '</div>' +
      '<aside class="ge-panel"><div class="ge-ph-head"><div><b class="ge-title">Nothing selected</b><small class="ge-sub">Click any text, image or block on the page.</small></div><div class="ge-nav"><button data-a="parent" title="Select the group around this element">↑ Parent</button><button data-a="child" title="Select the first element inside">↓ Child</button></div></div>' +
        '<div class="ge-scope"><span>Apply to:</span><button data-scope="bp"></button><button data-scope="all">All screen sizes</button></div>' +
        '<nav class="ge-tabs"><button data-t="content" class="on">Content</button><button data-t="style">Size & Style</button><button data-t="pos">Position</button><button data-t="layer">Layers</button><button data-t="anim">Animation</button></nav>' +
        '<div class="ge-body"></div>' +
        '<div class="ge-foot"><button data-a="reset-el">Reset element</button><span class="ge-saved">All changes saved</span></div>' +
      '</aside>' +
      '<div class="ge-hover"></div><div class="ge-selbox"><b data-r="nw" title="Drag to rotate"></b><b data-r="ne" title="Drag to rotate"></b><b data-r="sw" title="Drag to rotate"></b><b data-r="se" title="Drag to rotate"></b><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i><span class="ge-tag"></span></div>' +
      '<div class="ge-toast"></div>';
    document.body.appendChild(ui);
    hoverBox = $('.ge-hover', ui); selBox = $('.ge-selbox', ui);
    setupPanelMove($('.ge-panel', ui));
    ui.addEventListener('click', onUiClick);
    ui.addEventListener('input', onUiInput);
    ui.addEventListener('change', onUiInput);
    document.addEventListener('mouseover', onHover, true);
    document.addEventListener('click', onPageClick, true);
    document.addEventListener('dblclick', onDbl, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', updateBoxes, { passive: true });
    window.addEventListener('resize', updateBoxes);
    selectMode = true;
    refreshPanel(); tab = 'content'; markDirty();
    toast('Editor on. Click anything to edit it. Double-click text to type.');
  }
  function closeEditor(disable) {
    if (!ui) return;
    stopTextEdit(); endCrop(true);
    ui.remove(); ui = null; sel = null; root.classList.remove('ge-on', 'ge-pauseall'); $$('.ge-paused').forEach(function (n) { n.classList.remove('ge-paused'); });
    document.removeEventListener('mouseover', onHover, true);
    document.removeEventListener('click', onPageClick, true);
    document.removeEventListener('dblclick', onDbl, true);
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKey, true);
    if (disable) { try { localStorage.removeItem(LS_ON); } catch (e) {} }
    else addLauncher();
    if (disable && PREVIEW) addLauncher();
    if (location.hash === '#edit') window.history.replaceState(null, '', location.pathname + location.search);
  }
  function addLauncher() {
    if ($('.ge-launch')) return;
    var b = document.createElement('button'); b.className = 'ge-launch ge-ui'; b.textContent = '✎ Edit page'; b.title = 'Open the site editor (Ctrl+Shift+E)';
    b.onclick = openEditor; document.body.appendChild(b);
  }

  /* ---------------- selection & overlays ---------------- */
  var selectMode = true, tab = 'content';
  function selectable(t) {
    if (!t || !t.closest || t.closest('.ge-ui')) return null;
    var el = t.closest('[data-ek]');
    if (!el) return null;
    return el;
  }
  function onHover(e) {
    if (!ui || !selectMode) return;
    var el = selectable(e.target);
    if (!el || el === sel || multi.indexOf(el) >= 0) { hoverBox.style.display = 'none'; return; }
    place(hoverBox, el); hoverBox.style.display = 'block';
  }
  function onPageClick(e) {
    if (!ui || e.target.closest('.ge-ui')) return;
    if (cropEl) { e.preventDefault(); e.stopPropagation(); endCrop(true); return; }   // clicking away finishes the crop
    if (editing && editing.contains(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    if (!selectMode) return;
    var el = selectable(e.target);
    if (justDragged) { justDragged = false; return; }   // the click that ends a group drag keeps the group
    if (el && e.shiftKey && sel) { toggleMulti(el); return; }
    if (el) select(el);
  }
  function toggleMulti(el) {
    stopTextEdit();
    if (el === sel) { var g = group(); g.shift(); sel = g.shift() || null; multi = g; }
    else if (multi.indexOf(el) >= 0) multi.splice(multi.indexOf(el), 1);
    else if (sel.contains(el) || el.contains(sel) || multi.some(function (m) { return m.contains(el) || el.contains(m); })) { toast('That one is inside (or around) something already selected.'); return; }
    else multi.push(el);
    hoverBox.style.display = 'none'; refreshPanel(); updateBoxes();
  }
  function select(el) {
    stopTextEdit();
    multi = [];
    sel = el; hoverBox.style.display = 'none';
    var lbl = label(el);
    if (tab === 'content' && !isText(el) && !isImg(el) && el.tagName !== 'A') tab = 'style';
    refreshPanel(); updateBoxes();
  }
  function rotOf(el) { var r = getComputedStyle(el).rotate; var m = /^(-?[\d.]+)deg$/.exec(r || ''); return m ? +m[1] : 0; }
  function place(box, el) {
    var r = el.getBoundingClientRect(), a = box === selBox ? rotOf(el) : 0;
    if (a && el.offsetWidth) {
      /* rotated element: draw the box at its real size, turned by the same angle (like Photoshop) */
      var w = el.offsetWidth, h = el.offsetHeight, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      box.style.left = (cx - w / 2) + 'px'; box.style.top = (cy - h / 2) + 'px'; box.style.width = w + 'px'; box.style.height = h + 'px';
      box.style.transform = 'rotate(' + a + 'deg)';
    } else {
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
      box.style.transform = '';
    }
  }
  function updateBoxes() {
    if (!ui) return;
    if (cropEl) drawCrop();
    if (sel && document.contains(sel)) { place(selBox, sel); selBox.style.display = 'block'; $('.ge-tag', selBox).textContent = label(sel) + ' · ' + Math.round(sel.getBoundingClientRect().width) + '×' + Math.round(sel.getBoundingClientRect().height); }
    else selBox.style.display = 'none';
    var g = group().slice(1);
    while (multiBoxes.length < g.length) { var mb = document.createElement('div'); mb.className = 'ge-multibox'; ui.appendChild(mb); multiBoxes.push(mb); }
    multiBoxes.forEach(function (mb, i) { if (i < g.length) { place(mb, g[i]); mb.style.display = 'block'; } else mb.style.display = 'none'; });
  }
  setInterval(function () { if (ui && sel) updateBoxes(); }, 250);

  /* drag to move, corner handles to resize */
  function onPointerDown(e) {
    if (ui && e.shiftKey && e.button === 0 && !editing && !e.target.closest('.ge-ui')) { e.preventDefault(); try { getSelection().removeAllRanges(); } catch (x) {} }   // shift+click selects items, not page text
    if (!ui || !sel || e.button !== 0) return;
    var rz = e.target.closest('.ge-selbox b[data-r]');
    if (rz) { e.preventDefault(); e.stopPropagation(); return startRotate(e); }
    var h = e.target.closest('.ge-selbox i');
    var grpAll = group();
    var onSel = !h && !editing && grpAll.some(function (g) { return g.contains(e.target); });
    if (!h && !onSel) return;
    e.preventDefault(); e.stopPropagation();
    if (onSel && grpAll.length > 1 && !e.shiftKey) return dragGroup(e, grpAll);
    if (onSel && e.shiftKey && grpAll.length > 1) return;   // shift+click on a member toggles it (handled on click)
    var rp = remPx(), sx = e.clientX, sy = e.clientY, el = sel;
    var startX = getV(el, 'x') || 0, startY = getV(el, 'y') || 0;
    var r0 = el.getBoundingClientRect(), text = isText(el) && !isImg(el);
    var fs0 = parseFloat(getComputedStyle(el).fontSize) / rp, w0 = r0.width / rp;
    var moved = false; snapshot();
    var o = scopeObj(el);
    function mv(ev) {
      var dx = (ev.clientX - sx) / rp, dy = (ev.clientY - sy) / rp;
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) moved = true;
      if (!moved) return;
      if (!h) {
        if (o.mode === 'abs') { if (o.x == null) { var pr = absStart(el); o.x = pr.x; o.y = pr.y; startX = o.x; startY = o.y; } }
        o.x = r2(startX + dx); o.y = r2(startY + dy);
        if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) o.y = startY; else o.x = startX; }
      } else {
        var dir = h.dataset.h, sgn = /w/.test(dir) ? -1 : 1;
        var nw = Math.max(1, w0 + sgn * dx);
        if (text && !ev.altKey) o.fs = r2(Math.max(0.6, fs0 * nw / w0));
        else o.w = r2(nw);
      }
      apply(el, entry(el, true)); updateBoxes();
    }
    function up() {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      if (moved) { commit(el); refreshPanel(); } else history.pop();
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function dragGroup(e, grp) {
    var rp = remPx(), sx = e.clientX, sy = e.clientY, moved = false; snapshot();
    var st = grp.map(function (el) {
      var o = scopeObj(el);
      if (o.mode === 'abs' && o.x == null) { var pr = absStart(el); o.x = pr.x; o.y = pr.y; }
      return { el: el, o: o, x: o.x || 0, y: o.y || 0 };
    });
    function mv(ev) {
      var dx = (ev.clientX - sx) / rp, dy = (ev.clientY - sy) / rp;
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) moved = true;
      if (!moved) return;
      st.forEach(function (s) { s.o.x = r2(s.x + dx); s.o.y = r2(s.y + dy); apply(s.el, entry(s.el, true)); });
      updateBoxes();
    }
    function up() {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      if (moved) { justDragged = true; setTimeout(function () { justDragged = false; }, 400); st.forEach(function (s) { commit(s.el); }); refreshPanel(); } else history.pop();
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  /* rotate: drag just outside a corner of the selection, like Photoshop. Shift snaps to 15 degree steps. */
  function startRotate(e) {
    var el = sel, r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var a0 = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI, start = getV(el, 'rot') || 0, moved = false;
    snapshot(); var o = scopeObj(el); root.classList.add('ge-rotating');
    function mv(ev) {
      var a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI, v = start + (a - a0);
      v = ((v + 540) % 360) - 180;
      if (ev.shiftKey) v = Math.round(v / 15) * 15;
      v = Math.round(v * 10) / 10; moved = true;
      if (!v) delete o.rot; else o.rot = v;
      apply(el, entry(el, true)); updateBoxes();
      $('.ge-tag', selBox).textContent = '⟳ ' + (o.rot || 0) + '°';
    }
    function up() {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); root.classList.remove('ge-rotating');
      if (moved) { commit(el); refreshPanel(); } else history.pop();
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  /* the panel can be dragged by its header, resized from its bottom-right corner, and collapsed */
  var LS_PANEL = 'gg-editor-panel-v1';
  function setupPanelMove(pn) {
    var head = $('.ge-ph-head', pn);
    var grip = document.createElement('div'); grip.className = 'ge-grip';
    grip.innerHTML = '<span title="Drag to move the panel">⠿ Move</span><button data-a="panel-min" title="Shrink or expand the panel">▾ Shrink</button><button data-a="panel-home" title="Put the panel back on the right">⇥ Dock</button>';
    pn.insertBefore(grip, head);
    var rs = document.createElement('i'); rs.className = 'ge-rs'; rs.title = 'Drag to resize'; pn.appendChild(rs);
    function clamp() {
      var r = pn.getBoundingClientRect(), W = innerWidth, H = innerHeight;
      var l = Math.min(Math.max(0, r.left), W - 120), t = Math.min(Math.max(0, r.top), H - 44);
      pn.style.left = l + 'px'; pn.style.top = t + 'px';
      /* keep the whole panel (and its resize corner) on screen */
      if (!pn.classList.contains('ge-min') && pn.classList.contains('ge-free')) {
        var maxH = H - t - 8; if (r.height > maxH) pn.style.height = Math.max(160, maxH) + 'px';
        if (r.width > W - l - 8) pn.style.width = Math.max(280, W - l - 8) + 'px';
      }
    }
    function save() { try { localStorage.setItem(LS_PANEL, JSON.stringify({ l: pn.style.left, t: pn.style.top, w: pn.style.width, h: pn.style.height, min: pn.classList.contains('ge-min') })); } catch (e) {} }
    function freeze() { var r = pn.getBoundingClientRect(); pn.classList.add('ge-free'); pn.style.left = r.left + 'px'; pn.style.top = r.top + 'px'; pn.style.width = r.width + 'px'; if (!pn.classList.contains('ge-min')) pn.style.height = r.height + 'px'; }
    try { var st = JSON.parse(localStorage.getItem(LS_PANEL) || 'null'); if (st && st.l) { pn.classList.add('ge-free'); pn.style.left = st.l; pn.style.top = st.t; pn.style.width = st.w; pn.style.height = st.h; if (st.min) pn.classList.add('ge-min'); requestAnimationFrame(clamp); } } catch (e) {}
    function drag(e, fn) {
      if (e.button !== 0) return; e.preventDefault(); freeze();
      var sx = e.clientX, sy = e.clientY, r = pn.getBoundingClientRect();
      function mv(ev) { fn(ev.clientX - sx, ev.clientY - sy, r); }
      function up() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); clamp(); save(); }
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    }
    function onMoveDown(e) {
      if (e.target.closest('button, input, select, textarea, a')) return;
      drag(e, function (dx, dy, r) { pn.style.left = (r.left + dx) + 'px'; pn.style.top = (r.top + dy) + 'px'; });
    }
    grip.addEventListener('pointerdown', onMoveDown); head.addEventListener('pointerdown', onMoveDown);
    rs.addEventListener('pointerdown', function (e) {
      drag(e, function (dx, dy, r) { pn.classList.remove('ge-min'); pn.style.width = Math.max(280, r.width + dx) + 'px'; pn.style.height = Math.max(160, Math.min(innerHeight - r.top - 6, r.height + dy)) + 'px'; });
    });
    pn._min = function () { var m = pn.classList.toggle('ge-min'); if (!m && pn.classList.contains('ge-free') && !pn.style.height) pn.style.height = '60vh'; $('[data-a="panel-min"]', pn).textContent = m ? '▴ Expand' : '▾ Shrink'; save(); };
    pn._home = function () { pn.classList.remove('ge-free', 'ge-min'); pn.removeAttribute('style'); $('[data-a="panel-min"]', pn).textContent = '▾ Shrink'; try { localStorage.removeItem(LS_PANEL); } catch (e) {} };
    if (pn.classList.contains('ge-min')) $('[data-a="panel-min"]', pn).textContent = '▴ Expand';
    window.addEventListener('resize', function () { if (pn.classList.contains('ge-free')) clamp(); });
  }
  function absStart(el) {
    // current location expressed as absolute left/top inside the positioned parent
    var r = el.getBoundingClientRect(), op = el.offsetParent || document.body, pr = op.getBoundingClientRect(), rp = remPx();
    return { x: r2((r.left - pr.left - op.clientLeft) / rp), y: r2((r.top - pr.top - op.clientTop) / rp) };
  }

  /* inline text editing */
  function loopingNode(t) {
    for (var n = t, i = 0; n && n !== document.body && i < 5; n = n.parentElement, i++) {
      var cs = getComputedStyle(n);
      if (cs.animationName !== 'none' && /infinite/.test(cs.animationIterationCount)) return n;
    }
    return null;
  }
  function croppable(el) { return !!el && !isText(el) && (isImg(el) || el.tagName === 'svg' || !!el.querySelector('img, svg, video, picture')); }
  function onDbl(e) {
    if (!ui || e.target.closest('.ge-ui')) return;
    if (cropEl) return;
    var ce = selectable(e.target);
    if (croppable(ce)) { e.preventDefault(); e.stopPropagation(); select(ce); startCrop(ce); return; }
    var ln = loopingNode(e.target);
    if (ln) {
      e.preventDefault();
      var p = ln.classList.toggle('ge-paused');
      toast(p ? '⏸ Animation paused so you can adjust it. Double-click it again to play.' : '▶ Animation playing again.');
      if (!isText(selectable(e.target) || ln)) return;
    }
    var el = selectable(e.target); if (!el || !isText(el)) return;
    e.preventDefault(); select(el); startTextEdit(el);
  }
  /* ---------- crop mode (double-click a picture or animated vector) ---------- */
  var cropEl = null, cropBox = null, cropVals = null, cropBefore = null;
  function cropGeom(el) {
    var r = el.getBoundingClientRect(), a = rotOf(el), w = el.offsetWidth || r.width, h = el.offsetHeight || r.height;
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: w, h: h, a: a };
  }
  function drawCrop() {
    if (!cropEl || !cropBox) return;
    var g = cropGeom(cropEl), c = cropVals;
    cropBox.style.left = (g.cx - g.w / 2) + 'px'; cropBox.style.top = (g.cy - g.h / 2) + 'px';
    cropBox.style.width = g.w + 'px'; cropBox.style.height = g.h + 'px';
    cropBox.style.transform = g.a ? 'rotate(' + g.a + 'deg)' : '';
    var win = cropBox.querySelector('.ge-cropwin');
    win.style.top = c[0] + '%'; win.style.right = c[1] + '%'; win.style.bottom = c[2] + '%'; win.style.left = c[3] + '%';
    cropBox._bar.querySelector('.ge-cropinfo').textContent = '✂ ' + Math.round(100 - c[1] - c[3]) + '% × ' + Math.round(100 - c[0] - c[2]) + '% visible';
    /* keep the Done bar clear of the crop handles: above the picture, else below it, else at the bottom of the screen */
    var rb = cropBox.querySelector('.ge-cropwin').getBoundingClientRect(), bar = cropBox._bar, H = innerHeight;
    bar.style.top = bar.style.bottom = '';
    if (rb.top - 56 >= 54) bar.style.top = (rb.top - 56) + 'px';
    else if (rb.bottom + 54 <= H - 8) bar.style.top = (rb.bottom + 16) + 'px';
    else { bar.style.top = 'auto'; bar.style.bottom = '70px'; }
  }
  /* a picture can come with a built-in crop (data-ge-crop="top,right,bottom,left" in %): the crop starts from it, and the hidden part can be dragged back into view */
  function defCrop(el) { var d = el.getAttribute('data-ge-crop'); return d ? d.split(',').map(Number) : [0, 0, 0, 0]; }
  function startCrop(el) {
    stopTextEdit(); endCrop(false);
    cropEl = el; cropBefore = getV(el, 'crop') || null;
    cropVals = (cropBefore || defCrop(el)).slice();
    el.classList.add('ge-cropping', 'ge-paused');           // show the whole picture and hold its animation still while cropping
    el.style.clipPath = '';
    cropBox = document.createElement('div'); cropBox.className = 'ge-cropbox';
    cropBox.innerHTML = '<div class="ge-cropwin">' + ['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se'].map(function (h) { return '<i data-c="' + h + '"></i>'; }).join('') + '</div>' +
      '';
    var bar = document.createElement('div'); bar.className = 'ge-cropbar';
    bar.innerHTML = '<span class="ge-cropinfo"></span><button data-cb="reset">Reset</button><button data-cb="cancel">Cancel</button><button data-cb="done" class="ge-primary">✓ Done</button>';
    cropBox._bar = bar; ui.appendChild(cropBox); ui.appendChild(bar); root.classList.add('ge-cropmode');
    drawCrop();
    cropBox.addEventListener('pointerdown', cropDown);
    cropBox.addEventListener('dblclick', function (e) { if (!e.target.closest('.ge-cropbar')) { e.preventDefault(); endCrop(true); } });
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cb === 'reset') { cropVals = defCrop(cropEl); drawCrop(); }
      else endCrop(b.dataset.cb === 'done');
    });
    toast('✂ Crop: drag the edges or corners. Drag inside to move the crop. Enter or double-click to finish, Esc to cancel.');
  }
  function cropDown(e) {
    if (e.target.closest('.ge-cropbar')) return;
    var hnd = e.target.closest('[data-c]'), inWin = e.target.closest('.ge-cropwin');
    if (!hnd && !inWin) return;
    e.preventDefault(); e.stopPropagation();
    var g = cropGeom(cropEl), sx = e.clientX, sy = e.clientY, st = cropVals.slice(), h = hnd ? hnd.dataset.c : 'move';
    var rad = -g.a * Math.PI / 180, MIN = 5;
    function mv(ev) {
      var dx = ev.clientX - sx, dy = ev.clientY - sy;
      var lx = dx * Math.cos(rad) - dy * Math.sin(rad), ly = dx * Math.sin(rad) + dy * Math.cos(rad);   // into the element's own axes
      var px = lx / g.w * 100, py = ly / g.h * 100, c = st.slice();
      if (h === 'move') {
        px = Math.max(-st[3], Math.min(st[1], px)); py = Math.max(-st[0], Math.min(st[2], py));
        c = [st[0] + py, st[1] - px, st[2] - py, st[3] + px];
      } else {
        if (h.indexOf('n') > -1) c[0] = Math.max(0, Math.min(100 - c[2] - MIN, st[0] + py));
        if (h.indexOf('s') > -1) c[2] = Math.max(0, Math.min(100 - c[0] - MIN, st[2] - py));
        if (h.indexOf('w') > -1) c[3] = Math.max(0, Math.min(100 - c[1] - MIN, st[3] + px));
        if (h.indexOf('e') > -1) c[1] = Math.max(0, Math.min(100 - c[3] - MIN, st[1] - px));
      }
      cropVals = c.map(function (v) { return Math.round(v * 10) / 10; }); drawCrop();
    }
    function up() { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function endCrop(save) {
    if (!cropEl) return;
    var el = cropEl; cropEl = null;
    el.classList.remove('ge-cropping', 'ge-paused');
    if (cropBox) { cropBox._bar.remove(); cropBox.remove(); cropBox = null; } root.classList.remove('ge-cropmode');
    var dc = defCrop(el), none = cropVals.every(function (v, i) { return Math.abs(v - dc[i]) < 0.05; });
    var changed = JSON.stringify(none ? null : cropVals) !== JSON.stringify(cropBefore);
    if (save && changed) {
      snapshot(); var o = scopeObj(el);
      if (none) delete o.crop; else o.crop = cropVals.slice();
      commit(el); toast(none ? 'Crop removed.' : '✂ Cropped.');
    }
    apply(el, entry(el, true)); updateBoxes(); refreshPanel();
  }
  function startTextEdit(el) {
    stopTextEdit(); origInfo(el).wasText = true; editing = el; snapshot();
    el.setAttribute('contenteditable', 'true'); el.classList.add('ge-editing'); el.focus();
    var rg = document.createRange(); rg.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(rg);
    el.addEventListener('input', textInput);
  }
  function textInput() { if (!editing) return; if (!editing._burst) snapshot(); clearTimeout(editing._burst); var ed = editing; editing._burst = setTimeout(function () { ed._burst = null; }, 900); entry(editing, true).text = editing.innerHTML; draftSave(); flashSaved(); var ta = $('.ge-text', ui); if (ta) ta.value = editing.innerHTML; }
  function stopTextEdit() {
    if (!editing) return;
    editing.removeAttribute('contenteditable'); editing.classList.remove('ge-editing'); editing.removeEventListener('input', textInput);
    editing = null;
  }

  function onKey(e) {
    if (!ui) return;
    var inField = e.target.closest && e.target.closest('.ge-ui input[type=text], .ge-ui input[type=number], .ge-ui textarea');
    if (!inField && e.target.isContentEditable && !((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key))) inField = true;
    if (cropEl && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation(); endCrop(e.key === 'Enter'); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); askSave(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); undo(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z')) && !inField) { e.preventDefault(); redo(); return; }
    if (e.key === 'Escape') { if (editing) stopTextEdit(); else { sel = null; multi = []; updateBoxes(); refreshPanel(); } return; }
    if (inField || !sel) return;
    var st = e.shiftKey ? 1 : 0.1, d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
    if (d) {
      e.preventDefault(); snapshot();
      group().forEach(function (g) { var o = scopeObj(g);
        if (o.mode === 'abs' && o.x == null) { var p = absStart(g); o.x = p.x; o.y = p.y; }
        o.x = r2((o.x || 0) + d[0]); o.y = r2((o.y || 0) + d[1]); commit(g); });
      refreshPanel();
    }
    if (e.key === 'Delete') { e.preventDefault(); set(sel, 'hide', true); refreshPanel(); toast('Hidden on ' + scopeName() + '. Turn it back on in the Layers tab.'); }
  }
  function undo() { stopTextEdit(); if (!history.length) return toast('Nothing to undo — you are back at the start'); future.push(JSON.stringify(local)); local = JSON.parse(history.pop()); draftSave(); persistHist(); restoreAll(); toast('Undone (Ctrl+Y to redo)'); }
  function redo() { if (!future.length) return toast('Nothing to redo'); history.push(JSON.stringify(local)); local = JSON.parse(future.pop()); draftSave(); persistHist(); restoreAll(); toast('Redone'); }
  function restoreAll() {
    keyed.forEach(function (el) { if (el._ge) apply(el, {}); });
    applyAll(); refreshPanel(); updateBoxes(); flashSaved();
  }

  /* ---------------- panel ---------------- */
  function scopeName() { return scope === 'all' ? 'all screen sizes' : BP_NAME[bp()]; }
  function field(lbl, inner, hint) { return '<label class="ge-f"><span>' + lbl + '</span>' + inner + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; }
  function slider(key, min, max, step, val, unit, ph) {
    return '<div class="ge-sl"><input type="range" data-k="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (val != null ? val : ph) + '"><input type="number" data-k="' + key + '" step="' + step + '" value="' + (val != null ? val : '') + '" placeholder="' + r2(ph) + '"><em>' + unit + '</em><button class="ge-x" data-clear="' + key + '" title="Back to original">×</button></div>';
  }
  function refreshPanel() {
    if (!ui) return;
    $('.ge-dev', ui).textContent = 'Screen: ' + BP_NAME[bp()];
    $('[data-scope="bp"]', ui).textContent = 'Only ' + BP_NAME[bp()];
    $$('[data-scope]', ui).forEach(function (b) { b.classList.toggle('on', b.dataset.scope === scope); });
    $$('.ge-tabs button', ui).forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); });
    $('[data-a="select"]', ui).textContent = 'Select: ' + (selectMode ? 'On' : 'Off');
    $('[data-a="select"]', ui).classList.toggle('ge-on-btn', selectMode);
    var body = $('.ge-body', ui), el = sel;
    $('.ge-panel', ui).classList.toggle('ge-empty', !el);
    ui.classList.toggle('ge-nosel', !el);
    if (!el) {
      $('.ge-title', ui).textContent = 'Nothing selected';
      $('.ge-sub', ui).textContent = 'Click any text, image or block on the page.';
      body.innerHTML = '<div class="ge-help"><h4>Quick start</h4><ol><li><b>Click</b> anything on the page to select it.</li><li><b>Double-click</b> text to type straight into it.</li><li><b>Drag</b> the selected item to move it. Others stay put.</li><li><b>Rotate:</b> move the mouse just outside a corner of the selection until the curved arrow shows, then drag. Hold Shift to snap to 15°.</li><li><b>Move the panel</b> by dragging its top bar, resize it from the bottom-right corner, or press <b>Shrink</b> to fold it up.</li><li>Drag a <b>corner</b> to resize (text grows its font; hold Alt to change the box width).</li><li>Arrow keys nudge (Shift = bigger steps). Delete hides it.</li><li><b>Shift+click</b> more items to select several at once, then drag, nudge or change settings for all of them together.</li><li>Use <b>↑ Parent</b> to grab a whole group, like the flavor pouches or the footer bear, and move it with its animation intact.</li></ol><p>Changes save automatically in this browser. Use <b>Save / Export</b> to publish them for everyone.</p></div>';
      return;
    }
    $('.ge-title', ui).textContent = label(el);
    var cls = (el.className && typeof el.className === 'string') ? '.' + el.className.trim().split(/\s+/).filter(function (c) { return !/^ge-/.test(c); }).slice(0, 2).join('.') : '';
    $('.ge-sub', ui).textContent = el.tagName.toLowerCase() + (cls.length > 1 ? cls : '') + (isText(el) ? ' — double-click to type' : '');
    if (group().length > 1) {
      $('.ge-title', ui).textContent = group().length + ' items selected';
      $('.ge-sub', ui).textContent = 'Drag, nudge or change a setting and it applies to all of them. Shift+click to add or remove. The panel shows ' + label(el) + '.';
    }
    var cs = getComputedStyle(el), rp = remPx(), h = '';
    if (isSharedZone(el)) {
      var po = pageOnly(el), zone = el.closest('footer') ? 'Footer' : el.closest('.pcta') ? '“Ready to start your glow?”' : 'Menu bar';
      h += '<div class="ge-shared"><b>' + zone + ' changes apply to</b><div class="ge-seg" data-seg="__shared"><button data-v="all" class="' + (po ? '' : 'on') + '">Every page</button><button data-v="page" class="' + (po ? 'on' : '') + '">This page only</button></div></div>';
    }
    if (tab === 'content') {
      if (isText(el)) {
        h += field('Text', '<textarea class="ge-text" rows="5">' + esc(el.innerHTML) + '</textarea>', 'You can also double-click the text on the page. Use &lt;br&gt; for a line break.');
      }
      if (el.tagName === 'A' || el.closest('a') === el) h += field('Link goes to', '<input class="ge-href" type="text" value="' + esc(el.getAttribute('href') || '') + '" placeholder="page.html or https://…">');
      if (isImg(el)) {
        h += '<div class="ge-imgprev"><img src="' + esc(el.currentSrc || el.src) + '" alt=""></div>' +
          '<div class="ge-row"><label class="ge-btn ge-primary">Upload new image<input type="file" accept="image/*" class="ge-file" hidden></label><button class="ge-btn" data-a="img-orig">Restore original</button></div>' +
          field('…or image path / URL', '<input class="ge-src" type="text" placeholder="img/my-photo.png" value="' + esc((entry(el, false) || {}).src && (entry(el, false).src.indexOf('idb:') ? entry(el, false).src : '') || '') + '">', 'Tip: for the live site, put the file in the img folder and type its path here.') +
          field('Alt text (for accessibility)', '<input class="ge-alt" type="text" value="' + esc(el.getAttribute('alt') || '') + '">');
        if (el.closest('.fan, .peek, .hero-bags, .gummies, .bear-delivery, .bd-swipe') || /svg$/.test(el.getAttribute('src') || '')) h += '<p class="ge-note">This picture is part of an animation. Replacing it keeps the animation running — the new image just takes its place.</p>';
      }
      if (!isText(el) && !isImg(el) && el.tagName !== 'A') h += '<p class="ge-note">This is a group of elements. Use <b>↓ Child</b> or click inside it to edit its text or pictures, or use the other tabs to resize, move or animate the whole group.</p>';
    }
    if (tab === 'content' && el.matches('.spark')) {
      h += '<p class="ge-note">A twinkling sparkle. Change its colour and size in <b>Size &amp; Style</b>, drag it to move it.</p><div class="ge-row"><button class="ge-btn ge-danger" data-a="spark-del">Delete this sparkle</button></div>';
    }
    if (tab === 'style') {
      var fsv = getV(el, 'fs'), wv = getV(el, 'w');
      if (isText(el) || el.querySelector && /\S/.test(el.textContent)) {
        h += field('Font size', slider('fs', 0.8, 40, 0.1, fsv, 'rem', parseFloat(cs.fontSize) / rp));
        h += field('Line height', slider('lh', 0.8, 2.5, 0.05, getV(el, 'lh'), '×', r2(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)) || 1.2));
        h += field('Letter spacing', slider('ls', -0.1, 0.4, 0.005, getV(el, 'ls'), 'em', 0));
        h += '<div class="ge-row2">' + field('Weight', '<select data-k="fw"><option value="">Original</option><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option></select>') +
          field('Font', '<select data-k="ff"><option value="">Original</option><option value="Fredoka, sans-serif">Fredoka (headings)</option><option value="\'Nata Sans\', sans-serif">Nata Sans (body)</option></select>') + '</div>';
        h += field('Alignment', '<div class="ge-seg" data-seg="ta">' + ['left', 'center', 'right', 'justify'].map(function (a) { return '<button data-v="' + a + '" class="' + (getV(el, 'ta') === a ? 'on' : '') + '">' + a[0].toUpperCase() + a.slice(1) + '</button>'; }).join('') + '</div>');
        h += '<div class="ge-row2">' + field('Text colour', colorIn('color', getV(el, 'color'), cs.color)) + field('Background', colorIn('bg', getV(el, 'bg'), cs.backgroundColor)) + '</div>';
      }
      if (el.matches('.spark')) h += field('Sparkle colour', colorIn('color', getV(el, 'color'), cs.color));
      h += field(isImg(el) ? 'Image width (height follows)' : el.matches('.spark') ? 'Sparkle size' : 'Width', slider('w', 2, 192, 0.5, wv, 'rem', r2(el.getBoundingClientRect().width / rp)), 'Or drag a corner of the selection on the page.');
      if (!isImg(el) && !el.matches('.spark')) h += field('Height', slider('h', 2, 200, 0.5, getV(el, 'h'), 'rem', r2(el.getBoundingClientRect().height / rp)), 'Leave empty to fit the content.');
      h += field('Rounded corners', slider('radius', 0, 10, 0.1, getV(el, 'radius'), 'rem', parseFloat(cs.borderTopLeftRadius) / rp || 0));
      h += field('Opacity', slider('op', 0, 1, 0.05, getV(el, 'op'), '', +cs.opacity));
      if (!isText(el) && !isImg(el)) h += field('Background colour', colorIn('bg', getV(el, 'bg'), cs.backgroundColor));
      var fld = el.matches('input,select,textarea') ? el : el.querySelector && el.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select,textarea');
      if (fld) h += field('Text field outline colour', colorIn('fo', getV(el, 'fo'), getComputedStyle(fld).borderTopColor), 'Changes the border of the text boxes' + (fld === el ? '' : ' inside this form') + '.');
    }
    if (tab === 'pos') {
      var mode = getV(el, 'mode') || 'flow';
      h += '<div class="ge-modes"><button data-mode="flow" class="' + (mode === 'flow' ? 'on' : '') + '"><b>Nudge</b><small>Stays in its place in the layout and shifts by an offset. Nothing else moves.</small></button>' +
        '<button data-mode="abs" class="' + (mode === 'abs' ? 'on' : '') + '"><b>Free move (absolute)</b><small>Lifts it off the layout so you can place it anywhere. Its space is kept, so other elements don\'t shift.</small></button></div>';
      h += '<div class="ge-row2">' + field(mode === 'abs' ? 'Left (X)' : 'Offset X', '<input type="number" step="0.1" data-k="x" value="' + (getV(el, 'x') != null ? getV(el, 'x') : '') + '" placeholder="0"><em class="ge-u">rem</em>') +
        field(mode === 'abs' ? 'Top (Y)' : 'Offset Y', '<input type="number" step="0.1" data-k="y" value="' + (getV(el, 'y') != null ? getV(el, 'y') : '') + '" placeholder="0"><em class="ge-u">rem</em>') + '</div>';
      h += '<div class="ge-pad">' + '<button data-nudge="0,-1">↑</button><button data-nudge="-1,0">←</button><button data-nudge="1,0">→</button><button data-nudge="0,1">↓</button>' + '</div>';
      h += '<div class="ge-row"><button class="ge-btn" data-a="center-x">Center horizontally</button><button class="ge-btn" data-a="pos-reset">Back to original spot</button></div>';
      h += field('Rotation', slider('rot', -180, 180, 1, getV(el, 'rot'), '°', 0), 'Or drag just outside any corner of the selection on the page. Hold Shift to snap to 15°.');
      if (croppable(el)) h += field('Crop', '<div class="ge-row"><button class="ge-btn" data-a="crop">✂ Crop</button>' + (getV(el, 'crop') ? '<button class="ge-btn" data-a="crop-reset">Remove crop</button>' : '') + '</div>', 'Or double-click the picture on the page. Its animation keeps playing inside the crop.');
      h += '<p class="ge-note">Tip: drag the element on the page. Hold Shift while dragging to move in a straight line. 1 rem ≈ ' + r2(rp) + ' px on this screen.</p>';
    }
    if (tab === 'layer') {
      var z = getV(el, 'z');
      h += '<p class="ge-note">Arrange which elements sit in front of or behind others.</p>';
      h += '<div class="ge-grid2"><button class="ge-btn" data-z="front">⤒ Bring to front</button><button class="ge-btn" data-z="up">↑ Bring forward</button><button class="ge-btn" data-z="down">↓ Send backward</button><button class="ge-btn" data-z="back">⤓ Send to back</button></div>';
      h += field('Layer number', '<input type="number" step="1" data-k="z" value="' + (z != null ? z : '') + '" placeholder="' + (cs.zIndex === 'auto' ? 'auto' : cs.zIndex) + '">', 'Higher numbers sit in front. Works between elements in the same area.');
      h += field('Visibility', '<label class="ge-chk"><input type="checkbox" data-k="hide" ' + (getV(el, 'hide') ? 'checked' : '') + '> Hide on ' + scopeName() + '</label>');
    }
    if (tab === 'anim') {
      var a = getV(el, 'anim') || {}, sp = getV(el, 'speed') || 1, built = hasBuiltInMotion(el), no = !!getV(el, 'noanim');
      h += '<h4 class="ge-h">Built-in animation</h4>';
      h += '<div class="ge-seg" data-seg="noanim"><button data-v="" class="' + (!no ? 'on' : '') + '">Keep</button><button data-v="1" class="' + (no ? 'on' : '') + '">Remove</button></div>' +
        (built ? '' : '<small class="ge-dim">This element has no built-in animation of its own.</small>');
      h += field('Built-in speed', '<div class="ge-seg" data-seg="speed">' + [[0.5, 'Slower'], [0.75, 'Slow'], [1, 'Normal'], [1.5, 'Fast'], [2, 'Faster']].map(function (x) { return '<button data-v="' + x[0] + '" class="' + (sp == x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>', 'Speeds up or slows down the animation this element already has (including the parts inside it).') + '<div class="ge-row"><button class="ge-btn ge-primary" data-a="replay-built">▶ Replay built-in animation</button></div>';
      h += '<h4 class="ge-h">Add an animation</h4><div class="ge-anims">' + Object.keys(ANIMS).map(function (k) { return '<button data-anim="' + k + '" class="' + ((a.type || 'none') === k ? 'on' : '') + '">' + ANIMS[k] + '</button>'; }).join('') + '</div>';
      if (a.type && a.type !== 'none') {
        h += field('Speed (duration)', slider('anim.dur', 0.1, 6, 0.1, a.dur, 's', a.dur || 0.8) + '<div class="ge-seg ge-mini" data-seg="anim.dur">' + [[2, 'Slow'], [1.2, 'Relaxed'], [0.8, 'Normal'], [0.5, 'Fast'], [0.3, 'Snappy']].map(function (x) { return '<button data-v="' + x[0] + '" class="' + ((a.dur || 0.8) == x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>');
        h += field('Delay', slider('anim.delay', 0, 5, 0.05, a.delay, 's', 0));
        h += '<div class="ge-row2">' + field('Easing', '<select data-k="anim.ease">' + [['ease-out', 'Smooth'], ['ease-in-out', 'Gentle'], ['linear', 'Linear'], ['cubic-bezier(.34,1.56,.64,1)', 'Springy'], ['ease-in', 'Accelerate']].map(function (x) { return '<option value="' + x[0] + '"' + ((a.ease || 'ease-out') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>') +
          field('Starts', '<select data-k="anim.trigger">' + [['scroll', 'When scrolled into view'], ['load', 'When the page opens'], ['hover', 'On mouse hover']].map(function (x) { return '<option value="' + x[0] + '"' + ((a.trigger || 'scroll') === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>') + '</div>';
        if (!LOOPS[a.type]) h += field('Repeat', '<label class="ge-chk"><input type="checkbox" data-k="anim.loop" ' + (a.loop ? 'checked' : '') + '> Loop forever</label>');
        h += '<div class="ge-row"><button class="ge-btn ge-primary" data-a="preview">▶ Preview</button></div>';
      }
      h += '<p class="ge-note">Added animations move the element as a whole and never interfere with its built-in animation or its position.</p>';
    }
    body.innerHTML = h;
    var fw = $('[data-k="fw"]', body); if (fw) fw.value = getV(el, 'fw') || '';
    var ff = $('[data-k="ff"]', body); if (ff) ff.value = getV(el, 'ff') || '';
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toHex(c) { var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c || ''); if (!m || m[4] === '0') return ''; return '#' + [m[1], m[2], m[3]].map(function (x) { return (+x).toString(16).padStart(2, '0'); }).join(''); }
  function colorIn(k, v, comp) { var hx = v || toHex(comp) || '#ffffff'; return '<div class="ge-col"><input type="color" data-k="' + k + '" value="' + hx + '"><input type="text" data-k="' + k + '" value="' + (v || '') + '" placeholder="' + (toHex(comp) || 'none') + '"><button class="ge-x" data-clear="' + k + '" title="Back to original">×</button></div>'; }

  function setAnim(el, key, val) {
    snapshot();
    targetsOf(el).forEach(function (t) {
      var o = scopeObj(t); o.anim = o.anim || {};
      if (val === null || val === '') delete o.anim[key]; else o.anim[key] = val;
      commit(t); replay(t);
    });
  }
  function replay(el) {
    var a = el.style.animation; if (!a) return;
    el.classList.remove('ge-anim-wait'); el.style.animation = 'none'; el.offsetWidth; el.style.animation = a;
  }

  function onUiInput(e) {
    var t = e.target, el = sel;
    if (t.classList.contains('ge-text') && el) { if (e.type !== 'input') return; origInfo(el).wasText = true; if (!t._burst) snapshot(); clearTimeout(t._burst); t._burst = setTimeout(function () { t._burst = null; }, 900); entry(el, true).text = t.value; el.innerHTML = t.value; draftSave(); flashSaved(); updateBoxes(); return; }
    if (t.classList.contains('ge-href') && el) { entry(el, true).href = t.value || null; if (!t.value) delete entry(el, true).href; commit(el); return; }
    if (t.classList.contains('ge-alt') && el) { el.setAttribute('alt', t.value); return; }
    if (t.classList.contains('ge-src') && el && e.type === 'change') { snapshot(); var en = entry(el, true); if (t.value) en.src = t.value; else delete en.src; commit(el); refreshPanel(); return; }
    if (t.classList.contains('ge-file') && el && t.files[0]) { uploadImg(el, t.files[0]); return; }
    var k = t.dataset.k; if (!k || !el) return;
    if (e.type === 'input' && t.type === 'range') { var num = t.parentNode.querySelector('input[type=number]'); if (num) num.value = t.value; }
    if (e.type === 'input' && t.type === 'number' && t.parentNode.querySelector('input[type=range]')) t.parentNode.querySelector('input[type=range]').value = t.value;
    if (t.type === 'color') { var tx = t.parentNode.querySelector('input[type=text]'); if (tx) tx.value = t.value; }
    var v = t.type === 'checkbox' ? (t.checked || null) : t.value;
    if (t.type === 'range' || t.type === 'number') v = v === '' ? null : +v;
    if (k.indexOf('anim.') === 0) { if (e.type === 'change' || t.type === 'range') setAnim(el, k.slice(5), v); return; }
    if (t.type === 'range' && e.type === 'input') { var grp = targetsOf(el); grp.forEach(function (g) { var o = scopeObj(g); if (v === null) delete o[k]; else o[k] = v; apply(g, entry(g, true)); }); updateBoxes(); clearTimeout(t._s); t._s = setTimeout(function () { snapshot(); grp.forEach(function (g) { commit(g); }); }, 300); return; }
    if (e.type === 'change' || t.type === 'color' || t.type === 'checkbox') { set(el, k, v); if (k === 'hide') toast(v ? 'Hidden on ' + scopeName() : 'Visible again'); }
  }
  function uploadImg(el, file) {
    if (file.size > 6 * 1024 * 1024) return toast('That image is over 6 MB. Please use a smaller file.', true);
    var rd = new FileReader();
    rd.onload = function () {
      var id = 'img-' + Date.now().toString(36);
      idb.put(id, rd.result).then(function () {
        snapshot(); entry(el, true).src = 'idb:' + id; blobUrls['idb:' + id] = rd.result; commit(el); refreshPanel();
        toast('Image replaced.');
      }).catch(function () {
        snapshot(); entry(el, true).src = rd.result; commit(el); refreshPanel(); toast('Image replaced (saved in page storage).');
      });
    };
    rd.readAsDataURL(file);
  }

  function zOrder(el, how) {
    var sibs = [].filter.call((el.offsetParent || el.parentNode).querySelectorAll('[data-ek]'), function (s) { return s !== el && s.offsetParent === el.offsetParent; });
    var zs = sibs.map(function (s) { var z = parseInt(getComputedStyle(s).zIndex, 10); return isNaN(z) ? 0 : z; });
    var mine = parseInt(getComputedStyle(el).zIndex, 10); if (isNaN(mine)) mine = 0;
    var maxZ = Math.max.apply(null, zs.concat([0])), minZ = Math.min.apply(null, zs.concat([0]));
    var nz = how === 'front' ? maxZ + 1 : how === 'back' ? minZ - 1 : how === 'up' ? mine + 1 : mine - 1;
    set(el, 'z', nz); toast('Layer set to ' + nz + (nz < 0 ? ' (behind)' : ''));
  }

  function onUiClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    var a = b.dataset.a, el = sel;
    if (b.dataset.t) { tab = b.dataset.t; refreshPanel(); return; }
    if (b.dataset.scope) { scope = b.dataset.scope; refreshPanel(); return; }
    if (b.dataset.clear && el) { var k = b.dataset.clear; if (k.indexOf('anim.') === 0) setAnim(el, k.slice(5), null); else set(el, k, null); refreshPanel(); return; }
    if (b.dataset.mode && el) {
      snapshot(); var o = scopeObj(el);
      if (b.dataset.mode === 'abs') { var p = absStart(el); o.mode = 'abs'; o.x = p.x; o.y = p.y; }
      else { delete o.mode; delete o.x; delete o.y; }
      commit(el); refreshPanel(); toast(b.dataset.mode === 'abs' ? 'Free move on: drag it anywhere.' : 'Back in the layout.'); return;
    }
    if (b.dataset.nudge && el) { snapshot(); var oo = scopeObj(el), d = b.dataset.nudge.split(','); if (oo.mode === 'abs' && oo.x == null) { var pp = absStart(el); oo.x = pp.x; oo.y = pp.y; } oo.x = r2((oo.x || 0) + +d[0]); oo.y = r2((oo.y || 0) + +d[1]); commit(el); refreshPanel(); return; }
    if (b.dataset.z && el) { zOrder(el, b.dataset.z); refreshPanel(); return; }
    if (b.dataset.anim && el) { snapshot(); var so = scopeObj(el); if (b.dataset.anim === 'none') delete so.anim; else { so.anim = so.anim || {}; so.anim.type = b.dataset.anim; } commit(el); replay(el); refreshPanel(); return; }
    if (b.parentNode.dataset && b.parentNode.dataset.seg && el) {
      var sk = b.parentNode.dataset.seg, v = b.dataset.v;
      if (sk.indexOf('anim.') === 0) { setAnim(el, sk.slice(5), +v); refreshPanel(); return; }
      if (sk === '__shared') {
        snapshot(); local.pageOnly = local.pageOnly || {}; local.pageOnly[PAGE] = local.pageOnly[PAGE] || {};
        var key = el.dataset.ek;
        if (v === 'page') {
          var shared = (local.pages['*'] && local.pages['*'][key]) || (global.pages && global.pages['*'] && global.pages['*'][key]);
          local.pageOnly[PAGE][key] = true; local.pages[PAGE] = local.pages[PAGE] || {};
          if (shared && !local.pages[PAGE][key]) local.pages[PAGE][key] = JSON.parse(JSON.stringify(shared));
          toast('Changes to this item now stay on this page only.');
        } else {
          delete local.pageOnly[PAGE][key];
          if (local.pages[PAGE] && local.pages[PAGE][key]) { local.pages['*'] = local.pages['*'] || {}; local.pages['*'][key] = local.pages[PAGE][key]; delete local.pages[PAGE][key]; }
          toast('Changes to this item now show on every page.');
        }
        draftSave(); restoreAll(); return;
      }
      if (sk === 'speed') { set(el, 'speed', +v === 1 ? null : +v); if (+v === 1) { try { el.getAnimations({ subtree: true }).forEach(function (an) { an.updatePlaybackRate ? an.updatePlaybackRate(1) : (an.playbackRate = 1); }); } catch (er) {} } replayBuiltIn(el); refreshPanel(); return; }
      if (sk === 'noanim') { set(el, 'noanim', v ? true : null); refreshPanel(); return; }
      set(el, sk, getV(el, sk) === v ? null : v); refreshPanel(); return;
    }
    switch (a) {
      case 'select': selectMode = !selectMode; refreshPanel(); toast(selectMode ? 'Click to select elements.' : 'Selecting paused — you can use the page normally.'); break;
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'crop': if (el) startCrop(el); break;
      case 'crop-reset': if (el) { snapshot(); delete scopeObj(el).crop; commit(el); apply(el, entry(el, true)); updateBoxes(); refreshPanel(); } break;
      case 'panel-min': $('.ge-panel', ui)._min(); break;
      case 'panel-home': $('.ge-panel', ui)._home(); break;
      case 'panel': var pn = $('.ge-panel', ui); pn.classList.toggle('ge-hidden'); b.textContent = pn.classList.contains('ge-hidden') ? 'Show panel' : 'Hide panel'; break;
      case 'exit': askExit(); break;
      case 'parent': if (el) { var pe = el.parentElement && el.parentElement.closest('[data-ek]'); if (pe && !/^(MAIN|BODY|HEADER|FOOTER)$/.test(pe.tagName) || pe && pe.tagName === 'FOOTER') select(pe); } break;
      case 'child': if (el) { var ch = el.querySelector('[data-ek]'); if (ch) select(ch); else toast('Nothing inside this one.'); } break;
      case 'reset-el': if (el) { snapshot(); targetsOf(el).forEach(function (el) { var en = entry(el, false); if (en) { if (scope === 'all') { delete cur(el)[el.dataset.ek]; } else { delete en[bp()]; delete en.all; delete en.text; delete en.src; delete en.href; } } apply(el, entry(el, false) || {}); if (el._ge && el._ge.wasText && !(entry(el, false) || {}).text) el.innerHTML = el._ge.html; }); commit(); refreshPanel(); updateBoxes(); toast(multi.length ? 'Selected items reset.' : 'Element reset.'); } break;
      case 'img-orig': if (el) { snapshot(); var ei = entry(el, true); delete ei.src; commit(el); refreshPanel(); } break;
      case 'spark-del': if (el) { set(el, 'hide', true); refreshPanel(); toast('Sparkle deleted on ' + scopeName() + '. Bring it back from the Layers tab.'); } break;
      case 'center-x': if (el) { snapshot(); var oc = scopeObj(el), op = el.offsetParent || document.body, w = el.getBoundingClientRect().width; if (oc.mode !== 'abs') { var p0 = absStart(el); oc.mode = 'abs'; oc.y = p0.y; } oc.x = r2((op.clientWidth - w) / 2 / remPx()); commit(el); refreshPanel(); } break;
      case 'pos-reset': if (el) { snapshot(); var orr = scopeObj(el); delete orr.mode; delete orr.x; delete orr.y; commit(el); refreshPanel(); } break;
      case 'preview': if (el) replay(el); break;
      case 'replay-built': if (el) { var nh = replayBuiltIn(el); if (!nh) { replay(el); } toast('Replaying at ' + (getV(el, 'speed') || 1) + '× speed'); } break;
      case 'data': openData(); break;
      case 'save': askSave(); break;
      case 'pauseall': var on = root.classList.toggle('ge-pauseall'); b.textContent = on ? '▶ Play animations' : '⏸ Pause animations'; if (!on) $$('.ge-paused').forEach(function (n) { n.classList.remove('ge-paused'); }); toast(on ? 'All animations paused while you edit.' : 'Animations playing.'); break;
    }
  }

  /* ---------------- export / import ---------------- */
  function openData() {
    var m = document.createElement('div'); m.className = 'ge-modal';
    m.innerHTML = '<div class="ge-dlg"><h3>Save &amp; publish your edits</h3>' +
      '<p>Your edits are already saved in <b>this browser</b>. To make them live for every visitor, export them as <code>edits.json</code> and upload that file next to <code>index.html</code> in your GitHub repo. Render picks it up on the next deploy.</p>' +
      '<div class="ge-row"><button class="ge-btn ge-primary" data-d="download">⬇ Download edits.json</button><button class="ge-btn" data-d="copy">Copy edits</button></div>' +
      '<h4>Import edits</h4><p>Paste the contents of an <code>edits.json</code> file, or choose the file.</p>' +
      '<textarea class="ge-json" rows="6" placeholder="{ &quot;pages&quot;: … }"></textarea>' +
      '<div class="ge-row"><label class="ge-btn">Choose file<input type="file" accept=".json,application/json" hidden class="ge-jf"></label><button class="ge-btn ge-primary" data-d="import">Import</button></div>' +
      '<h4>Start over</h4><div class="ge-row"><button class="ge-btn ge-danger" data-d="reset-page">Reset this page</button><button class="ge-btn ge-danger" data-d="reset-all">Reset every page</button><button class="ge-btn" data-d="hide-launch">Hide the Edit button</button></div>' +
      '<button class="ge-close" data-d="close">×</button></div>';
    ui.appendChild(m);
    m.addEventListener('click', function (e) {
      var d = e.target.closest('[data-d]'); if (!d && e.target === m) d = { dataset: { d: 'close' } }; if (!d) return;
      var act = d.dataset.d;
      if (act === 'close') m.remove();
      if (act === 'download' || act === 'copy') buildExport().then(function (txt) {
        if (act === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast('Copied. Paste it into a file called edits.json.'); }, function () { $('.ge-json', m).value = txt; $('.ge-json', m).select(); toast('Copy the text in the box (Ctrl+C).'); }); }
        else { try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = 'edits.json'; document.body.appendChild(a); a.click(); a.remove(); toast('Downloaded edits.json'); } catch (er) { $('.ge-json', m).value = txt; toast('Download blocked here — copy the text from the box instead.', true); } }
      });
      if (act === 'import') { try { var j = JSON.parse($('.ge-json', m).value); importJson(j); m.remove(); } catch (er) { toast('That isn\'t valid edits JSON.', true); } }
      if (act === 'reset-page') { if (confirmIn(m, e.target, 'Remove all edits on this page?')) { snapshot(); delete local.pages[PAGE]; store.save(local, LS_KEY); store.del(LS_DRAFT); location.reload(); } }
      if (act === 'reset-all') { if (confirmIn(m, e.target, 'Remove all edits on every page?')) { snapshot(); local = { pages: {} }; store.save(local, LS_KEY); store.del(LS_DRAFT); location.reload(); } }
      if (act === 'hide-launch') { try { localStorage.removeItem(LS_ON); } catch (er) {} toast('The Edit button is hidden. Add #edit to the address or press Ctrl+Shift+E to open the editor again.'); }
    });
    $('.ge-jf', m).addEventListener('change', function () { var f = this.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { $('.ge-json', m).value = r.result; }; r.readAsText(f); });
  }
  function confirmIn(m, t, q) { var b = m.querySelector('.ge-danger.ge-arm'); if (b && b.dataset.q === q) return true; $$('.ge-danger', m).forEach(function (x) { x.classList.remove('ge-arm'); }); if (t) { t.classList.add('ge-arm'); t.dataset.q = q; t.textContent = 'Click again to confirm'; } return false; }
  function buildExport() {
    var out = JSON.parse(JSON.stringify(global.pages ? global : { pages: {} }));
    out.pages = out.pages || {};
    Object.keys(local.pages).forEach(function (pg) { out.pages[pg] = out.pages[pg] || {}; var L = local.pages[pg]; Object.keys(L).forEach(function (k) { out.pages[pg][k] = L[k]; }); });
    var jobs = [];
    Object.keys(out.pages).forEach(function (pg) { Object.keys(out.pages[pg]).forEach(function (k) { var e = out.pages[pg][k]; if (e.src && e.src.indexOf('idb:') === 0) jobs.push(resolveSrc(e.src).then(function (u) { e.src = u || null; })); }); });
    out.v = 1; out.exported = new Date().toISOString();
    return Promise.all(jobs).then(function () { return JSON.stringify(out, null, 1); });
  }
  function importJson(j) {
    if (!j || !j.pages) throw new Error('bad');
    snapshot();
    var jobs = [];
    Object.keys(j.pages).forEach(function (pg) {
      local.pages[pg] = local.pages[pg] || {};
      Object.keys(j.pages[pg]).forEach(function (k) {
        var e = j.pages[pg][k];
        if (e.src && e.src.indexOf('data:') === 0) { var id = 'img-' + Math.random().toString(36).slice(2, 9), data = e.src; e.src = 'idb:' + id; blobUrls[e.src] = data; jobs.push(idb.put(id, data).catch(function () { e.src = data; })); }
        local.pages[pg][k] = e;
      });
    });
    Promise.all(jobs).then(function () { draftSave(); restoreAll(); toast('Edits imported.'); });
  }

  function askSave() {
    stopTextEdit();
    confirmBox('Confirm save', dirty ? 'Do you want to save your changes? They will be saved in this browser. You can still undo afterwards, and export to publish whenever you are ready.' : 'Everything is already saved. Save again anyway?', [['yes', 'Yes, save', 'ge-primary'], ['no', 'No, not yet', '']]).then(function (r) { if (r === 'yes') saveNow(); else toast('Not saved. Your changes are still here until you save or discard them.'); });
  }
  function askExit() {
    stopTextEdit();
    if (!dirty) return closeEditor(false);
    confirmBox('Save your changes before closing?', 'You have edits that are not saved yet.', [['yes', 'Yes, save', 'ge-primary'], ['no', 'No, discard them', 'ge-danger'], ['cancel', 'Keep editing', '']]).then(function (r) {
      if (r === 'yes') { saveNow(); closeEditor(false); }
      else if (r === 'no') { local = store.load(LS_KEY); local.pages = local.pages || {}; store.del(LS_DRAFT); dirty = false; history = []; future = []; persistHist(); restoreAll(); closeEditor(false); toast('Changes discarded.'); }
    });
  }
  function confirmBox(title, msg, btns) {
    return new Promise(function (res) {
      var m = document.createElement('div'); m.className = 'ge-modal';
      m.innerHTML = '<div class="ge-dlg ge-confirm"><h3>' + title + '</h3><p>' + msg + '</p><div class="ge-row ge-end">' + btns.map(function (b) { return '<button class="ge-btn ' + b[2] + '" data-r="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div></div>';
      (ui || document.body).appendChild(m);
      var first = m.querySelector('[data-r]'); if (first) first.focus();
      function done(r) { m.remove(); document.removeEventListener('keydown', kd, true); res(r); }
      function kd(e) { if (e.key === 'Escape') { e.stopPropagation(); done(btns.length > 2 ? 'cancel' : 'no'); } if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(btns[0][0]); } }
      document.addEventListener('keydown', kd, true);
      m.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b) done(b.dataset.r); else if (e.target === m) done(btns.length > 2 ? 'cancel' : 'no'); });
    });
  }
  function saveNow() {
    stopTextEdit();
    if (store.save(local, LS_KEY)) { store.del(LS_DRAFT); dirty = false; markDirty(); try { localStorage.setItem('gg-edits-saved-at', new Date().toISOString()); } catch (e) {} toast('Saved ✓  Your edits are stored in this browser. Export whenever you are ready to publish.'); }
    else toast('Could not save — browser storage is full. Remove large uploaded images or export your edits.', true);
  }
  /* ---------------- toasts ---------------- */
  function toast(msg, warn) {
    if (!ui) return; var t = $('.ge-toast', ui); t.textContent = msg; t.classList.toggle('warn', !!warn); t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }
  function flashSaved() { markDirty(); }

  /* ---------------- entry points ---------------- */
  document.addEventListener('keydown', function (e) { if (((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') || (e.altKey && e.shiftKey && e.code === 'KeyE')) { e.preventDefault(); ui ? closeEditor(false) : openEditor(); } });
  function checkHash() { if (location.hash === '#edit') openEditor(); }
  window.addEventListener('hashchange', checkHash);
  checkHash();
  // Show the Edit button automatically in previews (Claude artifact view, local files, localhost);
  // on the live site it only appears after you've opened the editor once in your browser.
  var inFrame = false; try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
  var PREVIEW = inFrame || /claude|localhost|127\.0\.0\.1/.test(location.hostname) || location.protocol === 'file:' || /claude\.ai/.test(document.referrer);
  if (!ui) { try { if (PREVIEW || localStorage.getItem(LS_ON) === '1') addLauncher(); } catch (e) { if (PREVIEW) addLauncher(); } }
  window.GGEditor = { open: openEditor, close: closeEditor };
})();
